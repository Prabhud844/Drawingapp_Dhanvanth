/* Shape grammar -> SVG path data. One compiler for screen, animation, checking and worksheets. */
var Shapes = (function () {
  var VB = 200;
  var CLOSED = { C: 1, E: 1, G: 1, R: 1, S: 1, K: 1 };

  function f(v) { return Math.round(v * 100) / 100; }
  function pt(x, y) { return f(x) + " " + f(y); }

  function parse(code) {
    var s = String(code).trim();
    var head = s.split(/\s+/)[0] || "";
    var k = head.charAt(0).toUpperCase();
    var filled = head.indexOf("*") > 0;
    if (k === "D") {
      var raw = s.replace(/^D\*?\s*/, "");
      return { k: "D", fill: filled, raw: raw, closed: /z\s*$/i.test(raw), n: [] };
    }
    var n = s.split(/\s+/).slice(1).map(Number).filter(function (v) { return isFinite(v); });
    return { k: k, fill: filled, n: n, closed: !!CLOSED[k] };
  }

  function rot(x, y, cx, cy, deg) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    var dx = x - cx, dy = y - cy;
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  }

  function arcD(cx, cy, r, a0, a1) {
    var r0 = a0 * Math.PI / 180, r1 = a1 * Math.PI / 180;
    var x0 = cx + r * Math.cos(r0), y0 = cy + r * Math.sin(r0);
    var x1 = cx + r * Math.cos(r1), y1 = cy + r * Math.sin(r1);
    var span = Math.abs(a1 - a0);
    if (span >= 359.9) { // full circle needs two halves
      return "M " + pt(cx + r, cy) + " A " + r + " " + r + " 0 1 1 " + pt(cx - r, cy) + " A " + r + " " + r + " 0 1 1 " + pt(cx + r, cy);
    }
    return "M " + pt(x0, y0) + " A " + r + " " + r + " 0 " + (span > 180 ? 1 : 0) + " " + (a1 > a0 ? 1 : 0) + " " + pt(x1, y1);
  }

  function d(code) {
    var p = typeof code === "string" ? parse(code) : code, n = p.n, i, out;
    switch (p.k) {
      case "C": return arcD(n[0], n[1], n[2], 0, 360) + " Z";
      case "E": {
        var cx = n[0], cy = n[1], rx = n[2], ry = n[3], r = n[4] || 0;
        var a = rot(cx + rx, cy, cx, cy, r), b = rot(cx - rx, cy, cx, cy, r);
        return "M " + pt(a[0], a[1]) + " A " + rx + " " + ry + " " + r + " 1 1 " + pt(b[0], b[1]) +
          " A " + rx + " " + ry + " " + r + " 1 1 " + pt(a[0], a[1]) + " Z";
      }
      case "L": return "M " + pt(n[0], n[1]) + " L " + pt(n[2], n[3]);
      case "P": case "G": case "T":
        out = "M " + pt(n[0], n[1]);
        for (i = 2; i + 1 < n.length; i += 2) out += " L " + pt(n[i], n[i + 1]);
        return p.k === "P" ? out : out + " Z";
      case "R": {
        var x = n[0], y = n[1], w = n[2], h = n[3], q = Math.min(n[4] || 0, w / 2, h / 2);
        if (!q) return "M " + pt(x, y) + " L " + pt(x + w, y) + " L " + pt(x + w, y + h) + " L " + pt(x, y + h) + " Z";
        return "M " + pt(x + q, y) + " L " + pt(x + w - q, y) + " A " + q + " " + q + " 0 0 1 " + pt(x + w, y + q) +
          " L " + pt(x + w, y + h - q) + " A " + q + " " + q + " 0 0 1 " + pt(x + w - q, y + h) +
          " L " + pt(x + q, y + h) + " A " + q + " " + q + " 0 0 1 " + pt(x, y + h - q) +
          " L " + pt(x, y + q) + " A " + q + " " + q + " 0 0 1 " + pt(x + q, y) + " Z";
      }
      case "Q": return "M " + pt(n[0], n[1]) + " Q " + pt(n[2], n[3]) + " " + pt(n[4], n[5]);
      case "B": return "M " + pt(n[0], n[1]) + " C " + pt(n[2], n[3]) + " " + pt(n[4], n[5]) + " " + pt(n[6], n[7]);
      case "A": return arcD(n[0], n[1], n[2], n[3], n[4]);
      case "S": {
        var sc = n[5] === undefined ? -90 : n[5], k = n[4] || 5;
        out = "";
        for (i = 0; i < k * 2; i++) {
          var ang = (sc + i * 180 / k) * Math.PI / 180, rr = i % 2 ? n[3] : n[2];
          out += (i ? " L " : "M ") + pt(n[0] + rr * Math.cos(ang), n[1] + rr * Math.sin(ang));
        }
        return out + " Z";
      }
      case "K": { // fluffy cloud: bumps between points on an oval
        var bx = n[0], by = n[1], brx = n[2], bry = n[3], m = n[4] || 8, pts = [];
        for (i = 0; i < m; i++) {
          var t = (-90 + i * 360 / m) * Math.PI / 180;
          pts.push([bx + brx * Math.cos(t), by + bry * Math.sin(t)]);
        }
        out = "M " + pt(pts[0][0], pts[0][1]);
        for (i = 0; i < m; i++) {
          var A1 = pts[i], B1 = pts[(i + 1) % m];
          var ch = Math.sqrt((B1[0] - A1[0]) * (B1[0] - A1[0]) + (B1[1] - A1[1]) * (B1[1] - A1[1]));
          out += " A " + f(ch * 0.6) + " " + f(ch * 0.6) + " 0 0 1 " + pt(B1[0], B1[1]);
        }
        return out + " Z";
      }
      case "D": return p.raw;
    }
    return "";
  }

  /* hidden SVG used to measure paths (length, points) - works for every code type */
  var meas = null;
  function measurer() {
    if (meas) return meas;
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "0"); svg.setAttribute("height", "0");
    svg.style.position = "absolute"; svg.style.left = "-9999px";
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.appendChild(path); document.body.appendChild(svg);
    meas = path; return meas;
  }
  var cache = {};
  /* sample points along one code: [[x,y],...] every `step` units */
  function sample(code, step) {
    step = step || 3;
    var key = code + "|" + step;
    if (cache[key]) return cache[key];
    var p = parse(code), out = [];
    if (p.fill && p.k === "C" && p.n[2] <= 7) { // dots: just the centre ring
      out = [[p.n[0], p.n[1]]];
      for (var j = 0; j < 8; j++) out.push([p.n[0] + p.n[2] * Math.cos(j * Math.PI / 4), p.n[1] + p.n[2] * Math.sin(j * Math.PI / 4)]);
      return (cache[key] = out);
    }
    try {
      var el = measurer(); el.setAttribute("d", d(p));
      var len = el.getTotalLength();
      for (var s = 0; s <= len; s += step) { var q = el.getPointAtLength(s); out.push([q.x, q.y]); }
      if (!out.length && len === 0) { var q0 = el.getPointAtLength(0); out.push([q0.x, q0.y]); }
    } catch (e) { out = []; }
    return (cache[key] = out);
  }
  function length(code) {
    try { var el = measurer(); el.setAttribute("d", d(code)); return el.getTotalLength(); } catch (e) { return 0; }
  }
  /* start point + direction for the green START dot and arrow */
  function start(code) {
    try {
      var el = measurer(); el.setAttribute("d", d(code));
      var len = el.getTotalLength(), a = el.getPointAtLength(0), b = el.getPointAtLength(Math.min(len, 14));
      return { x: a.x, y: a.y, dx: b.x - a.x, dy: b.y - a.y };
    } catch (e) { return null; }
  }
  function bbox(codes) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    codes.forEach(function (c) {
      sample(c, 4).forEach(function (q) {
        if (q[0] < x0) x0 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[0] > x1) x1 = q[0]; if (q[1] > y1) y1 = q[1];
      });
    });
    if (x0 > x1) return { x0: 0, y0: 0, x1: VB, y1: VB, w: VB, h: VB };
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0 };
  }
  /* SVG markup for a list of codes */
  function svgPaths(codes, cls, extra) {
    return codes.map(function (c) {
      var p = parse(c);
      return '<path class="' + (cls || "") + (p.fill ? " fill" : "") + '" d="' + d(p) + '"' + (extra || "") + '/>';
    }).join("");
  }
  function check(code) { // validation used by the self-test and the lesson audit
    var p = parse(code), need = { C: 3, E: 4, L: 4, P: 4, G: 6, T: 6, R: 4, Q: 6, B: 8, A: 5, S: 4, K: 4 };
    if (p.k === "D") return p.raw.length > 3 && length(code) > 0;
    if (!need[p.k] || p.n.length < need[p.k]) return false;
    if ((p.k === "P" || p.k === "G") && p.n.length % 2) return false;
    var b = bbox([code]);
    return length(code) > 0 && b.x0 >= -5 && b.y0 >= -5 && b.x1 <= 205 && b.y1 <= 205;
  }
  return { VB: VB, parse: parse, d: d, sample: sample, length: length, start: start, bbox: bbox, svgPaths: svgPaths, check: check };
})();
