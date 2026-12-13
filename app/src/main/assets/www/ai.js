/* Local "small AI" - all on the device, no model download, no network.
 *  1. Coach.evaluate   checks a child's on-screen strokes against the step (size, place, coverage, closed shape)
 *  2. ShapeAI          tiny k-nearest-neighbour classifier, trained at start-up on generated shapes
 *  3. PhotoAI          classic computer vision on the paper photo: quality check, ink finding,
 *                      alignment to the lesson, per-step coverage -> a GUESS for the grown-up / child
 * The AI never grades the child. It picks ONE kind, pre-written sentence.
 */

/* ---------------- shared geometry ---------------- */
var Geo = {
  dist: function (a, b) { var dx = a[0] - b[0], dy = a[1] - b[1]; return Math.sqrt(dx * dx + dy * dy); },
  pathLen: function (p) { var s = 0; for (var i = 1; i < p.length; i++) s += Geo.dist(p[i - 1], p[i]); return s; },
  bbox: function (pts) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < pts.length; i++) { var q = pts[i]; if (q[0] < x0) x0 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[0] > x1) x1 = q[0]; if (q[1] > y1) y1 = q[1]; }
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  },
  resample: function (p, n) {
    if (p.length < 2) return p.slice();
    var L = Geo.pathLen(p), I = L / (n - 1), D = 0, out = [p[0].slice()], pts = p.map(function (q) { return q.slice(); });
    if (L === 0) { while (out.length < n) out.push(p[0].slice()); return out; }
    for (var i = 1; i < pts.length; i++) {
      var d = Geo.dist(pts[i - 1], pts[i]);
      if (D + d >= I && d > 0) {
        var t = (I - D) / d, q = [pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1])];
        out.push(q); pts.splice(i, 0, q); D = 0;
      } else D += d;
    }
    while (out.length < n) out.push(pts[pts.length - 1].slice());
    return out.slice(0, n);
  },
  /* spacing-based resample so long strokes count more than short ones */
  even: function (p, step) { var n = Math.max(2, Math.round(Geo.pathLen(p) / step) + 1); return Geo.resample(p, n); },
  /* fast nearest-distance via a coarse grid */
  grid: function (pts, cell) {
    var g = {}; cell = cell || 6;
    pts.forEach(function (q) { var k = Math.floor(q[0] / cell) + "," + Math.floor(q[1] / cell); (g[k] || (g[k] = [])).push(q); });
    return {
      near: function (q, r) {
        var cx = Math.floor(q[0] / cell), cy = Math.floor(q[1] / cell), R = Math.ceil(r / cell), best = 1e9;
        for (var i = -R; i <= R; i++) for (var j = -R; j <= R; j++) {
          var b = g[(cx + i) + "," + (cy + j)]; if (!b) continue;
          for (var k = 0; k < b.length; k++) { var d = Geo.dist(q, b[k]); if (d < best) best = d; }
        }
        return best;
      }
    };
  },
  rdp: function (p, eps) {
    if (p.length < 3) return p.slice();
    var a = p[0], b = p[p.length - 1], idx = 0, md = 0;
    for (var i = 1; i < p.length - 1; i++) {
      var d = Geo.segDist(p[i], a, b); if (d > md) { md = d; idx = i; }
    }
    if (md <= eps) return [a, b];
    var l = Geo.rdp(p.slice(0, idx + 1), eps), r = Geo.rdp(p.slice(idx), eps);
    return l.slice(0, -1).concat(r);
  },
  segDist: function (q, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    if (!L2) return Geo.dist(q, a);
    var t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2));
    return Geo.dist(q, [a[0] + t * dx, a[1] + t * dy]);
  }
};

/* ---------------- 2. ShapeAI: tiny trained classifier ---------------- */
var ShapeAI = (function () {
  var train = [], accuracy = 0, ready = false;
  var NAMES = { round: "circle", line: "line", curve: "curve", triangle: "triangle", box: "box", star: "star", zigzag: "zigzag" };
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function gauss() { return (rnd() + rnd() + rnd() - 1.5) * 0.8; }

  function proto(kind) {
    var p = [], i, n;
    switch (kind) {
      case "round": { var rx = 1, ry = 0.55 + rnd() * 0.45, a0 = rnd() * 6.28, span = 6.28 * (0.92 + rnd() * 0.14);
        for (i = 0; i <= 40; i++) { var t = a0 + span * i / 40; p.push([rx * Math.cos(t), ry * Math.sin(t)]); } break; }
      case "line": p = [[0, 0], [1, 0.02 * gauss()]]; break;
      case "curve": { var sp = 1.2 + rnd() * 1.6; for (i = 0; i <= 30; i++) { var u = -sp / 2 + sp * i / 30; p.push([Math.sin(u), -Math.cos(u)]); } break; }
      case "triangle": { var A = [0, -1], B = [0.9 + 0.2 * rnd(), 0.6], C = [-0.9 - 0.2 * rnd(), 0.6]; p = [A, B, C, A]; break; }
      case "box": { var w = 0.6 + rnd() * 0.8; p = [[-w, -0.6], [w, -0.6], [w, 0.6], [-w, 0.6], [-w, -0.6]]; break; }
      case "star": { for (i = 0; i <= 10; i++) { var ang = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1; p.push([r * Math.cos(ang), r * Math.sin(ang)]); } break; }
      case "zigzag": { n = 4 + Math.floor(rnd() * 4); for (i = 0; i <= n; i++) p.push([i / n, i % 2 ? 0.25 : 0]); break; }
    }
    // random rotation, scale, wobble, direction
    var rot = rnd() * 6.28, s = 40 + rnd() * 50, c = Math.cos(rot), si = Math.sin(rot);
    var dense = Geo.resample(p.map(function (q) { return [q[0] * s, q[1] * s]; }), 60);
    var out = dense.map(function (q) { return [100 + q[0] * c - q[1] * si + gauss() * s * 0.03, 100 + q[0] * si + q[1] * c + gauss() * s * 0.03]; });
    if (rnd() < 0.5) out.reverse();
    return out;
  }

  function features(pts) {
    if (pts.length < 2) return null;
    var p = Geo.resample(pts.length < 4 ? Geo.resample(pts, 12) : pts, 48), L = Geo.pathLen(p);
    if (L < 1e-6) return null;
    var cx = 0, cy = 0; p.forEach(function (q) { cx += q[0]; cy += q[1]; }); cx /= p.length; cy /= p.length;
    var gap = Geo.dist(p[0], p[p.length - 1]);
    // PCA aspect
    var sxx = 0, syy = 0, sxy = 0;
    p.forEach(function (q) { var dx = q[0] - cx, dy = q[1] - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
    var tr = sxx + syy, det = sxx * syy - sxy * sxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    var l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc), aspect = l1 > 0 ? Math.sqrt(l2 / l1) : 0;
    // circularity of the closed polygon
    var A = 0; for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; A += a[0] * b[1] - b[0] * a[1]; }
    A = Math.abs(A) / 2; var P = L + gap, circ = P > 0 ? Math.min(1, 4 * Math.PI * A / (P * P)) : 0;
    // turning: corners and total
    var turn = 0, corners = 0, W = 3;
    for (var j = W; j < p.length - W; j++) {
      var v1 = [p[j][0] - p[j - W][0], p[j][1] - p[j - W][1]], v2 = [p[j + W][0] - p[j][0], p[j + W][1] - p[j][1]];
      var ang = Math.abs(Math.atan2(v1[0] * v2[1] - v1[1] * v2[0], v1[0] * v2[0] + v1[1] * v2[1]));
      turn += ang / W;
      if (ang > 1.0) { corners++; j += W; }
    }
    // radial spread
    var rs = p.map(function (q) { return Math.sqrt((q[0] - cx) * (q[0] - cx) + (q[1] - cy) * (q[1] - cy)); });
    var rm = rs.reduce(function (s, v) { return s + v; }, 0) / rs.length;
    var rsd = Math.sqrt(rs.reduce(function (s, v) { return s + (v - rm) * (v - rm); }, 0) / rs.length) / (rm || 1);
    return [gap / L * 2, Geo.dist(p[0], p[p.length - 1]) / L, circ * 1.5, aspect, Math.min(corners, 10) / 4, Math.min(turn / 6.28, 3) / 1.5, Math.min(rsd, 1) * 2];
  }

  function fit() {
    var kinds = Object.keys(NAMES), test = [], i;
    seed = 7; train = [];
    kinds.forEach(function (k) { for (i = 0; i < 30; i++) { var f = features(proto(k)); if (f) train.push({ k: k, f: f }); } });
    kinds.forEach(function (k) { for (i = 0; i < 12; i++) { var f = features(proto(k)); if (f) test.push({ k: k, f: f }); } });
    var ok = 0; test.forEach(function (t) { if (knn(t.f).k === t.k) ok++; });
    accuracy = test.length ? ok / test.length : 0; ready = true;
  }
  function knn(f) {
    var d = train.map(function (t) { var s = 0; for (var i = 0; i < f.length; i++) { var e = f[i] - t.f[i]; s += e * e; } return { k: t.k, d: Math.sqrt(s) }; });
    d.sort(function (a, b) { return a.d - b.d; });
    var votes = {}, K = 7;
    for (var i = 0; i < K && i < d.length; i++) votes[d[i].k] = (votes[d[i].k] || 0) + 1 / (0.05 + d[i].d);
    var best = null, tot = 0; for (var k in votes) { tot += votes[k]; if (!best || votes[k] > votes[best]) best = k; }
    return { k: best, conf: best ? votes[best] / tot : 0 };
  }
  function classify(pts) { if (!ready) fit(); var f = features(pts); return f ? knn(f) : { k: null, conf: 0 }; }

  /* which class a lesson code expects (null = do not use the classifier) */
  function expected(code) {
    var p = Shapes.parse(code);
    if (p.fill) return null;
    if (p.k === "C") return "round";
    if (p.k === "E") return p.n[3] / p.n[2] > 0.45 && p.n[2] / p.n[3] > 0.45 ? "round" : null;
    if (p.k === "L") return "line";
    if (p.k === "G" && p.n.length === 6) return "triangle";
    if (p.k === "R" || (p.k === "G" && p.n.length === 8)) return "box";
    if (p.k === "S") return "star";
    return null;
  }
  var OK = { round: ["round"], line: ["line", "curve"], triangle: ["triangle"], box: ["box"], star: ["star"] };
  var ASK = { round: "Make it round, like a ball!", line: "Make it straight, like a stick!", triangle: "Make three pointy corners!", box: "Make four corners, like a box!", star: "Make five pointy points!" };
  return {
    fit: fit, classify: classify, expected: expected, features: features,
    compatible: function (want, got) { return !OK[want] || OK[want].indexOf(got) >= 0; },
    ask: function (want) { return ASK[want]; }, name: function (k) { return NAMES[k] || k; },
    accuracy: function () { if (!ready) fit(); return accuracy; }
  };
})();

/* ---------------- 1. Coach: check one step ---------------- */
var Coach = (function () {
  /* strokes: [[ [x,y], ... ], ...] in 200-units. codes: the step's shape codes.
     level: 1 = age 4-5 (kind), 2 = age 6-8 (normal). gentle: after 2 tries. */
  function evaluate(strokes, codes, o) {
    o = o || {};
    var slack = (o.level === 1 ? 1.25 : 1) * (o.gentle ? 1.3 : 1);
    var live = strokes.filter(function (s) { return s.length > 1 || (s.length === 1); });
    var ink = [];
    live.forEach(function (s) { if (s.length === 1) ink.push(s[0]); else Geo.even(s, 2).forEach(function (q) { ink.push(q); }); });
    var inkLen = live.reduce(function (t, s) { return t + Geo.pathLen(s); }, 0);
    var dotsOnly = codes.every(function (c) { var p = Shapes.parse(c); return p.fill && Shapes.bbox([c]).w < 16; });
    if (!ink.length || (inkLen < 8 && !dotsOnly)) return { v: "EMPTY", n: {} };

    var tgtByCode = codes.map(function (c) { return Shapes.sample(c, 3); });
    var tgt = [].concat.apply([], tgtByCode);
    var tb = Geo.bbox(tgt), mb = Geo.bbox(ink);
    var size = Math.max(tb.w, tb.h, 18), msize = Math.max(mb.w, mb.h, 4);
    var tol = Math.max(8, size * 0.15) * slack;
    var gi = Geo.grid(ink, 6), gt = Geo.grid(tgt, 6);
    var near = 0; ink.forEach(function (q) { if (gt.near(q, tol) <= tol) near++; });
    var precision = near / ink.length;
    var perCode = tgtByCode.map(function (pts) { var h = 0; pts.forEach(function (q) { if (gi.near(q, tol) <= tol) h++; }); return pts.length ? h / pts.length : 1; });
    var hitAll = 0; tgt.forEach(function (q) { if (gi.near(q, tol) <= tol) hitAll++; });
    var recall = hitAll / tgt.length;
    var ratio = msize / size;
    var dx = mb.cx - tb.cx, dy = mb.cy - tb.cy, off = Math.sqrt(dx * dx + dy * dy) / size;
    var n = { precision: r2(precision), recall: r2(recall), ratio: r2(ratio), off: r2(off), dx: r2(dx), dy: r2(dy), tol: r2(tol), strokes: live.length };

    var single = codes.length === 1 && !dotsOnly;
    if (single && live.length === 1) {
      var want = ShapeAI.expected(codes[0]);
      if (want) {
        var got = ShapeAI.classify(live[0]);
        n.ai = got.k; n.aiConf = r2(got.conf);
        if (got.k && got.conf > 0.6 && !ShapeAI.compatible(want, got.k) && recall < 0.8 && !(want === "round" && got.k === "curve")) { n.want = want; return { v: "SHAPE", n: n }; }
      }
    }
    if (single && Shapes.parse(codes[0]).closed) {
      var longest = live.slice().sort(function (a, b) { return Geo.pathLen(b) - Geo.pathLen(a); })[0];
      var gap = Geo.dist(longest[0], longest[longest.length - 1]), lenL = Geo.pathLen(longest);
      if (live.length === 1 && gap > size * 0.3 * slack && recall < 0.85 && lenL > size) return { v: "OPEN", n: n };
    }
    var passR = 0.62 / Math.min(slack, 1.25), passP = 0.55 / Math.min(slack, 1.25);
    if (recall >= passR && precision >= passP) return { v: "PASS", n: n };

    if (codes.length === 1 && !dotsOnly) {
      var size1 = tb.w * tb.h;
      if (ratio < 0.58 / slack && size1 > 200) return { v: "SMALL", n: n };
      if (ratio > 1.75 * slack) return { v: "BIG", n: n };
    } else if (!dotsOnly) {
      if (ratio < 0.5 / slack) return { v: "SMALL", n: n };
      if (ratio > 1.9 * slack) return { v: "BIG", n: n };
    }
    if (off > 0.32 * slack && precision < 0.5) return { v: "MOVE", n: n };

    if (codes.length > 1) {
      var low = 0, worst = 0; perCode.forEach(function (h, i) { if (h < 0.35) low++; if (h < perCode[worst]) worst = i; });
      if (low > 0 && precision >= 0.45) { n.missing = low; n.worst = worst; return { v: "MORE", n: n }; }
    }
    return { v: "PATH", n: n };
  }
  function r2(v) { return Math.round(v * 100) / 100; }

  /* praise -> ONE fix -> invite. Never two fixes. Additive words only. */
  var PRAISE = ["Great try!", "Nice lines!", "I see it!", "Good work!", "Ooh, look at that!"];
  function message(ev, stepSay, gentle) {
    var praise = PRAISE[Math.floor(Math.random() * PRAISE.length)], fix, n = ev.n;
    switch (ev.v) {
      case "PASS": return { praise: "YES!", fix: "That looks just like the picture!", invite: "You got a star!" };
      case "EMPTY": return { praise: "Ready?", fix: "Put your finger on the green dot. Now draw!", invite: "" };
      case "SMALL": fix = "Now make it BIGGER. Go to the dotted line!"; break;
      case "BIG": fix = "Now make it a little smaller."; break;
      case "MOVE": fix = "Move it " + side(n) + ". Draw on the dotted line!"; break;
      case "OPEN": fix = "Close the shape. Join the two ends!"; break;
      case "SHAPE": praise = "I see a " + ShapeAI.name(n.ai) + "!"; fix = ShapeAI.ask(n.want); break;
      case "MORE": fix = n.missing > 1 ? "Add the missing parts. Look at the dotted lines!" : "Add one more part. Look at the dotted line!"; break;
      default: fix = "Slide your lines onto the dotted lines.";
    }
    return { praise: praise, fix: fix, invite: gentle ? "Let's do it TOGETHER. Go slowly!" : "Try again!" };
  }
  function side(n) {
    if (Math.abs(n.dx) > Math.abs(n.dy)) return n.dx > 0 ? "to the left" : "to the right";
    return n.dy > 0 ? "up" : "down";
  }
  return { evaluate: evaluate, message: message };
})();

/* ---------------- Maker: strokes -> shape codes ---------------- */
var Maker = {
  toCode: function (stroke) {
    var R = function (v) { return Math.round(v); };
    if (stroke.length < 2) return "C* " + R(stroke[0][0]) + " " + R(stroke[0][1]) + " 3";
    var L = Geo.pathLen(stroke), b = Geo.bbox(stroke);
    if (L < 6) return "C* " + R(b.cx) + " " + R(b.cy) + " 3";
    var c = ShapeAI.classify(stroke), gap = Geo.dist(stroke[0], stroke[stroke.length - 1]);
    if (c.k === "round" && c.conf > 0.55 && gap < Math.max(b.w, b.h) * 0.35) {
      var rx = b.w / 2, ry = b.h / 2;
      if (Math.abs(rx - ry) < Math.max(rx, ry) * 0.15) return "C " + R(b.cx) + " " + R(b.cy) + " " + R((rx + ry) / 2);
      return "E " + R(b.cx) + " " + R(b.cy) + " " + R(rx) + " " + R(ry);
    }
    if (c.k === "line" && c.conf > 0.55) { var a = stroke[0], z = stroke[stroke.length - 1]; return "L " + R(a[0]) + " " + R(a[1]) + " " + R(z[0]) + " " + R(z[1]); }
    var simp = Geo.rdp(stroke, 2.5), closed = gap < 10 && simp.length > 3;
    if (closed) simp = simp.slice(0, -1);
    return (closed ? "G " : "P ") + simp.map(function (q) { return R(q[0]) + " " + R(q[1]); }).join(" ");
  }
};

/* ---------------- 3. PhotoAI: classic vision on the paper photo ---------------- */
var PhotoAI = (function () {
  function analyze(srcCanvas, lesson) {
    var W0 = srcCanvas.width, H0 = srcCanvas.height, k = Math.min(1, 480 / Math.max(W0, H0));
    var W = Math.max(8, Math.round(W0 * k)), H = Math.max(8, Math.round(H0 * k));
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d"); g.drawImage(srcCanvas, 0, 0, W, H);
    var px = g.getImageData(0, 0, W, H).data, N = W * H, gray = new Float32Array(N), i, x, y;
    var sum = 0, sum2 = 0;
    for (i = 0; i < N; i++) { var v = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114; gray[i] = v; sum += v; sum2 += v * v; }
    var mean = sum / N, sd = Math.sqrt(Math.max(0, sum2 / N - mean * mean));
    // sharpness: mean absolute Laplacian
    var lap = 0;
    for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) { i = y * W + x; lap += Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - W] - gray[i + W]); }
    lap /= (W - 2) * (H - 2);
    var q = { mean: Math.round(mean), contrast: Math.round(sd), sharp: Math.round(lap * 10) / 10 };
    if (mean < 55) return fail("dark", q);
    if (mean > 248 && sd < 6) return fail("bright", q);
    if (lap < 1.2) return fail("blurry", q);

    // local paper brightness (big box blur via integral image) -> shadow-proof ink mask
    var R = Math.max(6, Math.round(Math.max(W, H) / 14)), integ = new Float64Array((W + 1) * (H + 1));
    for (y = 0; y < H; y++) { var row = 0; for (x = 0; x < W; x++) { row += gray[y * W + x]; integ[(y + 1) * (W + 1) + x + 1] = integ[y * (W + 1) + x + 1] + row; } }
    function boxMean(x, y) {
      var xa = Math.max(0, x - R), xb = Math.min(W, x + R + 1), ya = Math.max(0, y - R), yb = Math.min(H, y + R + 1);
      var s = integ[yb * (W + 1) + xb] - integ[ya * (W + 1) + xb] - integ[yb * (W + 1) + xa] + integ[ya * (W + 1) + xa];
      return s / ((xb - xa) * (yb - ya));
    }
    // paper region: bright pixels (Otsu) - ignore the table around the paper
    var th = otsu(gray), paper = paperBox(gray, W, H, th);
    var ink = new Uint8Array(N), inkN = 0;
    var mg = Math.round(Math.min(W, H) * 0.03);
    for (y = paper.y0 + mg; y < paper.y1 - mg; y++) for (x = paper.x0 + mg; x < paper.x1 - mg; x++) {
      i = y * W + x; var bg = boxMean(x, y);
      if (gray[i] < bg * 0.8 && bg - gray[i] > 16) { ink[i] = 1; }
    }
    // remove lonely specks
    var clean = new Uint8Array(N);
    for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) {
      i = y * W + x; if (!ink[i]) continue;
      var nb = ink[i - 1] + ink[i + 1] + ink[i - W] + ink[i + W] + ink[i - W - 1] + ink[i - W + 1] + ink[i + W - 1] + ink[i + W + 1];
      if (nb >= 2) { clean[i] = 1; inkN++; }
    }
    var area = (paper.x1 - paper.x0) * (paper.y1 - paper.y0), frac = inkN / Math.max(1, area);
    q.ink = Math.round(frac * 1000) / 10;
    if (frac < 0.002) return fail("blank", q);
    if (frac > 0.3) return fail("shadow", q);

    // robust ink box (2%..98%)
    var xs = [], ys = [];
    for (i = 0; i < N; i++) if (clean[i]) { xs.push(i % W); ys.push((i / W) | 0); }
    xs.sort(function (a, b) { return a - b; }); ys.sort(function (a, b) { return a - b; });
    var pc = function (a, p) { return a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))]; };
    var ib = { x0: pc(xs, 0.02), x1: pc(xs, 0.98), y0: pc(ys, 0.02), y1: pc(ys, 0.98) };
    ib.w = Math.max(4, ib.x1 - ib.x0); ib.h = Math.max(4, ib.y1 - ib.y0); ib.cx = (ib.x0 + ib.x1) / 2; ib.cy = (ib.y0 + ib.y1) / 2;

    // distance transform (chamfer) of the ink in photo pixels
    var dt = chamfer(clean, W, H);

    // reference
    var allCodes = [].concat.apply([], lesson.s.map(function (s) { return s[1]; }));
    var rb = Shapes.bbox(allCodes);
    var stepPts = lesson.s.map(function (s) { return [].concat.apply([], s[1].map(function (cd) { return Shapes.sample(cd, 3); })); });
    var allPts = [].concat.apply([], stepPts);
    // per step, only judge the points that do not sit on top of another step's lines
    var distinct = stepPts.map(function (pts, si) {
      var others = [].concat.apply([], stepPts.filter(function (_, j) { return j !== si; }));
      var go = Geo.grid(others, 6);
      var own = pts.filter(function (q) { return go.near(q, 9) > 9; });
      return own.length >= pts.length * 0.3 ? own : pts;
    });
    var s0 = Math.min(ib.w / Math.max(rb.w, 1), ib.h / Math.max(rb.h, 1)); // photo px per ref unit
    if (Math.max(ib.w / rb.w, ib.h / rb.h) / s0 > 1.6) s0 = Math.sqrt((ib.w / rb.w) * (ib.h / rb.h));
    var rcx = (rb.x0 + rb.x1) / 2, rcy = (rb.y0 + rb.y1) / 2;
    var tolRef = 8;
    function score(sx, sy, ox, oy, pts) {
      var hit = 0;
      for (var j = 0; j < pts.length; j++) {
        var X = Math.round(ib.cx + ox + (pts[j][0] - rcx) * sx), Y = Math.round(ib.cy + oy + (pts[j][1] - rcy) * sy);
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        if (dt[Y * W + X] / ((sx + sy) / 2) <= tolRef) hit++;
      }
      return pts.length ? hit / pts.length : 0;
    }
    // small search over scale and shift to line the photo up with the lesson
    var best = { v: -1 }, sub = allPts.filter(function (_, j) { return j % 3 === 0; });
    function trySet(scales, ars, shifts, base) {
      scales.forEach(function (ks) {
        ars.forEach(function (ar) {
          shifts.forEach(function (ox) {
            shifts.forEach(function (oy) {
              var sx = base.sx * ks * ar, sy = base.sy * ks / ar, v = score(sx, sy, base.ox + ox, base.oy + oy, sub);
              if (v > best.v) best = { v: v, sx: sx, sy: sy, ox: base.ox + ox, oy: base.oy + oy };
            });
          });
        });
      });
    }
    var step = Math.max(2, Math.round(Math.min(ib.w, ib.h) / 14));
    var sh = []; for (var t = -3; t <= 3; t++) sh.push(t * step);
    trySet([0.8, 0.9, 1, 1.1, 1.2, 1.32], [0.9, 1, 1.1], sh, { sx: s0, sy: s0, ox: 0, oy: 0 });
    var fine = []; for (var u = -2; u <= 2; u++) fine.push(u * Math.max(1, step / 3));
    trySet([0.96, 1, 1.04], [0.97, 1, 1.03], fine, { sx: best.sx, sy: best.sy, ox: best.ox, oy: best.oy });
    var steps = distinct.map(function (pts) { return Math.round(score(best.sx, best.sy, best.ox, best.oy, pts) * 100) / 100; });
    var total = Math.round(score(best.sx, best.sy, best.ox, best.oy, allPts) * 100) / 100;
    // map back to the ORIGINAL photo size for the overlay
    var K = 1 / k;
    return {
      ok: true, why: "good", q: q, steps: steps, total: total, paper: paper,
      map: { sx: best.sx * K, sy: best.sy * K, tx: (ib.cx + best.ox) * K - rcx * best.sx * K, ty: (ib.cy + best.oy) * K - rcy * best.sy * K }
    };
  }
  function fail(why, q) { return { ok: false, why: why, q: q, steps: [], total: 0 }; }
  function otsu(gray) {
    var hist = new Float64Array(256), N = gray.length, i;
    for (i = 0; i < N; i++) hist[Math.max(0, Math.min(255, gray[i] | 0))]++;
    var sum = 0; for (i = 0; i < 256; i++) sum += i * hist[i];
    var sB = 0, wB = 0, best = 0, th = 127;
    for (i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue; var wF = N - wB; if (!wF) break;
      sB += i * hist[i]; var mB = sB / wB, mF = (sum - sB) / wF, between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; th = i; }
    }
    return th;
  }
  /* largest bright connected region = the paper. Falls back to the whole photo. */
  function paperBox(gray, W, H, th) {
    var seen = new Uint8Array(W * H), bestN = 0, best = null, stack = new Int32Array(W * H);
    for (var s = 0; s < W * H; s += 7) {
      if (seen[s] || gray[s] <= th) continue;
      var top = 0, n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0; stack[top++] = s; seen[s] = 1;
      while (top) {
        var p = stack[--top], x = p % W, y = (p / W) | 0; n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        var nb = [p - 1, p + 1, p - W, p + W];
        for (var j = 0; j < 4; j++) {
          var t = nb[j]; if (t < 0 || t >= W * H || seen[t]) continue;
          if ((j === 0 && x === 0) || (j === 1 && x === W - 1)) continue;
          if (gray[t] > th) { seen[t] = 1; stack[top++] = t; }
        }
      }
      if (n > bestN) { bestN = n; best = { x0: x0, y0: y0, x1: x1 + 1, y1: y1 + 1 }; }
    }
    if (!best || (best.x1 - best.x0) * (best.y1 - best.y0) < W * H * 0.25) return { x0: 0, y0: 0, x1: W, y1: H };
    return best;
  }
  function chamfer(mask, W, H) {
    var INF = 1e6, d = new Float32Array(W * H), x, y, i;
    for (i = 0; i < W * H; i++) d[i] = mask[i] ? 0 : INF;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x; var v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) { v = Math.min(v, d[i - W] + 1); if (x > 0) v = Math.min(v, d[i - W - 1] + 1.414); if (x < W - 1) v = Math.min(v, d[i - W + 1] + 1.414); }
      d[i] = v;
    }
    for (y = H - 1; y >= 0; y--) for (x = W - 1; x >= 0; x--) {
      i = y * W + x; var u = d[i];
      if (x < W - 1) u = Math.min(u, d[i + 1] + 1);
      if (y < H - 1) { u = Math.min(u, d[i + W] + 1); if (x < W - 1) u = Math.min(u, d[i + W + 1] + 1.414); if (x > 0) u = Math.min(u, d[i + W - 1] + 1.414); }
      d[i] = u;
    }
    return d;
  }
  var RESHOOT = {
    dark: "It is too dark. Go near a window!", bright: "Too much light. Try a different spot!",
    blurry: "The photo is blurry. Hold the phone still!", blank: "I can't see lines. Press harder with the pencil!",
    shadow: "I see a big shadow. Move the phone a little!"
  };
  return { analyze: analyze, reshoot: function (why) { return RESHOOT[why] || "Let's take the photo again!"; } };
})();
