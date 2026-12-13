/* DoodleCoach - screens and lesson flow. Works in the Android WebView (window.DC bridge)
 * and in any browser (for testing). No network use at all. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var view = $("#view");
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]; }); }
  function native() { return !!(window.DC && window.DC.ttsStatus); }
  function vib(ms) { try { if (window.DC && DC.vibrate) DC.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  /* ------------------------------------------------------------------ state */
  var DEF = { rate: 0.9, pitch: 1.1, twice: false, voice: true, sfx: true, big: false, left: false, level: 1, paper: false, reduced: false, lastBackup: 0, cap: true };
  var S = { settings: {}, progress: {}, customs: [], ink: {} };
  var stack = [], gateUntil = 0;

  function allLessons() { return LESSONS.concat(S.customs); }
  function lessonById(id) { var a = allLessons(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function prog(id) { return S.progress[id] || (S.progress[id] = { done: 0, stars: 0, tries: 0, completed: 0 }); }
  function saveProgress() { Store.put("progress", S.progress); }
  function saveSettings() { Store.put("settings", S.settings); applySettings(); }
  function applySettings() {
    var s = S.settings, b = document.body;
    b.classList.toggle("big", !!s.big); b.classList.toggle("left", !!s.left); b.classList.toggle("reduced", !!s.reduced);
    Voice.set({ rate: s.rate, pitch: s.pitch, twice: s.twice, on: s.voice });
  }

  /* ------------------------------------------------------------------ ui helpers */
  function toast(msg, ms) {
    var t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }
  function modal(html) { var m = $("#modal"); m.innerHTML = "<div>" + html + "</div>"; m.hidden = false; }
  function closeModal() { var m = $("#modal"); m.hidden = true; m.innerHTML = ""; }
  $("#modal").addEventListener("click", function (e) { if (e.target.id === "modal") closeModal(); });

  var actx = null;
  function chime() {
    if (!S.settings.sfx) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      [523.25, 659.25, 783.99].forEach(function (f, i) {
        var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.09;
        o.frequency.value = f; o.type = "sine"; g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.4);
      });
    } catch (e) { }
  }
  function starPop() { var d = document.createElement("div"); d.className = "star-pop"; d.textContent = "⭐"; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 1000); }

  /* speak + highlight the subtitle word by word */
  function speak(text, o, done) {
    var box = $("#say");
    if (box) {
      box.innerHTML = String(text).split(/\s+/).map(function (w) { return '<span class="w">' + esc(w) + "</span>"; }).join(" ");
      var ws = box.querySelectorAll(".w"), per = Voice.estMs(text, (o && o.slow ? 0.62 : 1) * S.settings.rate) / Math.max(1, ws.length), k = 0;
      clearInterval(speak.hl);
      speak.hl = setInterval(function () {
        if (k > 0 && ws[k - 1]) ws[k - 1].classList.remove("on");
        if (k >= ws.length) return clearInterval(speak.hl);
        ws[k].classList.add("on"); k++;
      }, per);
    }
    Voice.say(text, o, function () { clearInterval(speak.hl); if (box) box.querySelectorAll(".w.on").forEach(function (w) { w.classList.remove("on"); }); if (done) done(); });
  }

  function svgOf(codes, cls, size) {
    return '<svg viewBox="0 0 200 200"' + (size ? ' width="' + size + '" height="' + size + '"' : "") + ">" + Shapes.svgPaths(codes, cls || "ref") + "</svg>";
  }
  function codesOf(lesson, upto) { var out = []; lesson.s.forEach(function (s, i) { if (upto === undefined || i <= upto) out = out.concat(s[1]); }); return out; }

  /* ------------------------------------------------------------------ router */
  var SCREENS = {};
  function nav(name, args, replace) {
    stopLessonActivity();
    if (replace && stack.length) stack.pop();
    stack.push({ name: name, args: args || {} });
    render();
  }
  function render() {
    var top = stack[stack.length - 1];
    document.body.classList.toggle("lesson", ["lesson", "photo", "finish", "maker", "intro", "demo", "photoIntro", "camera"].indexOf(top.name) >= 0);
    document.querySelectorAll("#tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === (top.name === "gate" ? "grown" : top.name)); });
    try { localStorage.setItem("dc_last", JSON.stringify({ name: top.name, args: top.args, at: Date.now() })); } catch (e) { }
    view.scrollTop = 0;
    try { SCREENS[top.name](top.args); } catch (e) { console.error(e); view.innerHTML = '<div class="center"><h1>Oops!</h1><p>Something went wrong here.</p><button class="primary" data-act="home">🏠 Go home</button></div>'; }
  }
  function back() {
    if (!$("#modal").hidden) { closeModal(); return true; }
    if (L && L.story) { stopStory(); return true; }
    if (stack.length > 1) { stopLessonActivity(); stack.pop(); render(); return true; }
    return false;
  }
  document.querySelectorAll("#tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      var t = b.dataset.tab; stack = [];
      if (t === "grown" && Date.now() > gateUntil) nav("gate"); else nav(t);
    });
  });

  /* ------------------------------------------------------------------ actions (event delegation) */
  var ACT = {};
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-act]") : null;
    if (!el || el.disabled) return;
    var f = ACT[el.dataset.act];
    if (f) { try { f(el.dataset, el, e); } catch (err) { console.error(err); toast("Oops! Try again."); } }
  });
  ACT.home = function () { stack = []; nav("home"); };
  ACT.back = function () { back(); };
  ACT.close = closeModal;

  /* ------------------------------------------------------------------ HOME */
  var homeF = { cat: "All", lvl: 0, q: "" };
  SCREENS.home = function () {
    var cats = ["All"].concat(CATEGORIES); if (S.customs.length) cats.push("Mine");
    var list = allLessons().filter(function (l) {
      return (homeF.cat === "All" || l.c === homeF.cat) && (!homeF.lvl || l.l === homeF.lvl) &&
        (!homeF.q || (l.n + " " + l.c).toLowerCase().indexOf(homeF.q.toLowerCase()) >= 0);
    });
    var doneN = allLessons().filter(function (l) { return prog(l.id).completed; }).length;
    view.innerHTML =
      '<h1>🖍️ DoodleCoach</h1>' +
      '<input type="search" id="q" placeholder="🔍 Find a picture" value="' + esc(homeF.q) + '">' +
      '<div class="chips">' + cats.map(function (c) { return '<button data-act="cat" data-c="' + esc(c) + '" class="' + (homeF.cat === c ? "on" : "") + '">' + (CAT_EMOJI[c] || "✨") + " " + esc(c) + "</button>"; }).join("") + "</div>" +
      '<div class="chips">' + [0, 1, 2, 3].map(function (v) { return '<button data-act="lvl" data-v="' + v + '" class="' + (homeF.lvl === v ? "on" : "") + '">' + (v ? "⭐".repeat(v) : "All levels") + "</button>"; }).join("") + "</div>" +
      '<div class="grid">' + list.map(card).join("") + "</div>" +
      (list.length ? "" : '<p class="center muted">No pictures found.</p>') +
      '<p class="center muted">📚 ' + doneN + " of " + allLessons().length + " done</p>";
    var q = $("#q");
    q.addEventListener("input", function () { homeF.q = q.value; clearTimeout(q.t); q.t = setTimeout(function () { var pos = q.selectionStart; SCREENS.home(); var n = $("#q"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } }, 250); });
  };
  function card(l) {
    var p = prog(l.id), st = "";
    for (var i = 0; i < 3; i++) st += i < p.stars ? "⭐" : "☆";
    return '<button class="card" data-act="open" data-id="' + esc(l.id) + '">' + svgOf(codesOf(l), "ref") +
      '<div class="t">' + l.em + " " + esc(l.n) + (l.mine ? '<span class="tag">MINE</span>' : "") + '</div><div class="s">' + st + " · " + "●".repeat(l.l) + "</div></button>";
  }
  ACT.cat = function (d) { homeF.cat = d.c; SCREENS.home(); };
  ACT.lvl = function (d) { homeF.lvl = +d.v; SCREENS.home(); };
  ACT.open = function (d) {
    var l = lessonById(d.id); if (!l) return;
    // Guided intro/demo screens are not implemented yet: open the lesson directly (11:00 behaviour).
    var p = prog(l.id), start = p.completed ? 0 : Math.min(p.done, l.s.length - 1);
    nav("lesson", { id: l.id, i: start });
  };

  /* ------------------------------------------------------------------ LESSON */
  var L = null; // live lesson state
  var D = null; // guided-demo state (reserved for the planned demo screen)
  SCREENS.lesson = function (a) {
    var lesson = lessonById(a.id); if (!lesson) return ACT.home();
    if (!L || L.id !== a.id) {
      L = { id: a.id, lesson: lesson, i: a.i || 0, mode: "watch", tries: [], passed: {}, story: false, anim: 0 };
      if (!S.ink[a.id]) { S.ink[a.id] = lesson.s.map(function () { return []; }); Store.get("ink:" + a.id, function (e, v) { if (v && v.length === lesson.s.length) { S.ink[a.id] = v; if (L && L.id === a.id && L.mode === "draw") drawInk(); } }); }
    }
    L.i = Math.max(0, Math.min(a.i || 0, lesson.s.length - 1));
    a.i = L.i;
    L.mode = a.mode || (S.settings.paper ? "watch" : "watch");
    L.gentle = (L.tries[L.i] || 0) >= 2;
    var n = lesson.s.length, dots = "";
    for (var k = 0; k < n; k++) dots += '<i class="' + (k === L.i ? "now" : k < prog(lesson.id).done ? "ok" : "") + '"></i>';
    var watchBtns =
      '<button data-act="again"><b>🔊</b>Again</button>' +
      '<button data-act="slow"><b>🐢</b>Slow</button>' +
      '<button data-act="showme"><b>🔍</b>Show me</button>' +
      (S.settings.paper ? '<button class="go" data-act="paperdone"><b>👍</b>I drew it</button>' : '<button class="go" data-act="myturn"><b>✏️</b>My turn</button>');
    var drawBtns =
      '<button class="go" data-act="check"><b>✅</b>Check</button>' +
      '<button data-act="undo"><b>↩️</b>Undo</button>' +
      '<button data-act="clearstep"><b>🧽</b>Clear</button>' +
      '<button data-act="watchagain"><b>👀</b>Watch</button>';
    view.innerHTML =
      '<div class="top"><button data-act="back" aria-label="Back">⬅️</button><div class="title">' + lesson.em + " " + esc(lesson.n) + "</div>" +
      '<button data-act="story" aria-label="Story mode">▶️</button><button data-act="sheet" aria-label="Worksheet">🖨️</button></div>' +
      '<div class="dots">' + dots + "</div>" +
      '<div class="say" id="say">' + esc(lesson.s[L.i][0]) + "</div>" +
      '<div class="stage" id="stage"><svg id="stSvg" viewBox="0 0 200 200"></svg><canvas id="stCv"></canvas></div>' +
      '<div id="fb"></div>' +
      '<div class="ctl">' + (L.mode === "draw" ? drawBtns : watchBtns) + "</div>" +
      '<div class="ctl" style="grid-template-columns:1fr 1fr;margin-top:8px">' +
      '<button class="soft" data-act="prev"' + (L.i === 0 ? " disabled" : "") + ">◀️ Back step</button>" +
      '<button class="soft" data-act="next">' + (L.i === n - 1 ? "🏁 Finish" : "Next step ▶️") + "</button></div>";
    fitStage();
    if (L.mode === "draw") enterDraw(); else enterWatch(!a.quiet);
  };
  function fitStage() { // fallback for WebViews without CSS aspect-ratio
    var st = $("#stage"); if (!st) return;
    if (st.clientHeight < 20) st.style.height = st.clientWidth + "px";
  }
  window.addEventListener("resize", function () { fitStage(); if (L && L.mode === "draw" && $("#stCv")) sizeCanvas(); });

  function stopLessonActivity() { Voice.stop(); clearInterval(speak.hl); if (L) { L.anim++; L.story = false; } if (D) { D.playing = false; D.token++; cancelAnimationFrame(D.raf); var pb = $("#dplay"); if (pb) pb.innerHTML = "▶️ Play"; D = null; } }

  /* --- watch: animate the current step with a moving pencil --- */
  function enterWatch(autoSpeak) {
    L.mode = "watch";
    var lesson = L.lesson, svg = $("#stSvg"), cv = $("#stCv");
    cv.style.display = "none";
    var prev = codesOf(lesson, L.i - 1); if (L.i === 0) prev = [];
    svg.innerHTML = Shapes.svgPaths(prev, "done") + Shapes.svgPaths(lesson.s[L.i][1], "cur") +
      '<text id="pencil" font-size="26" x="-50" y="-50">✏️</text>';
    if (autoSpeak) speak(lesson.s[L.i][0]);
    animate(false);
  }
  function animate(slow, cb) {
    var token = ++L.anim, paths = Array.prototype.slice.call(document.querySelectorAll("#stSvg path.cur")), pencil = $("#pencil");
    var instant = S.settings.reduced || (window.DC && DC.isLowRam && DC.isLowRam());
    paths.forEach(function (p) {
      var len = 1; try { len = p.getTotalLength() || 1; } catch (e) { }
      p._len = len; p.style.strokeDasharray = len + " " + len; p.style.strokeDashoffset = instant ? 0 : len;
      p.classList.remove("filled"); if (instant) p.classList.add("filled");
    });
    if (instant || !paths.length) { if (pencil) pencil.setAttribute("x", -50); if (cb) cb(); return; }
    var idx = 0;
    (function nextPath() {
      if (token !== L.anim) return;
      if (idx >= paths.length) { if (pencil) pencil.setAttribute("x", -50); if (cb) cb(); return; }
      var p = paths[idx], len = p._len, dur = Math.max(380, Math.min(1500, len * 7)) * (slow ? 2 : 1), t0 = null;
      function frame(ts) {
        if (token !== L.anim) return;
        if (t0 === null) t0 = ts;
        var t = Math.min(1, (ts - t0) / dur), e = 0.5 - Math.cos(Math.PI * t) / 2;
        p.style.strokeDashoffset = len * (1 - e);
        try { var q = p.getPointAtLength(len * e); pencil.setAttribute("x", q.x - 3); pencil.setAttribute("y", q.y + 1); } catch (er) { }
        if (t < 1) requestAnimationFrame(frame);
        else { p.style.strokeDasharray = "none"; p.classList.add("filled"); idx++; setTimeout(nextPath, 140); }
      }
      requestAnimationFrame(frame);
    })();
  }
  ACT.again = function () { speak(L.lesson.s[L.i][0]); animate(false); };
  ACT.slow = function () { speak(L.lesson.s[L.i][0], { slow: true }); animate(true); };
  ACT.watchagain = function () { $("#fb").innerHTML = ""; setControls("watch"); enterWatch(true); };
  ACT.myturn = function () { setControls("draw"); enterDraw(); speak("Your turn! Start at the green dot.", { once: true }); };
  function setControls(mode) {
    var top = stack[stack.length - 1]; top.args.mode = mode; L.mode = mode;
    var c = document.querySelectorAll(".ctl")[0];
    c.innerHTML = mode === "draw" ?
      '<button class="go" data-act="check"><b>✅</b>Check</button><button data-act="undo"><b>↩️</b>Undo</button><button data-act="clearstep"><b>🧽</b>Clear</button><button data-act="watchagain"><b>👀</b>Watch</button>' :
      '<button data-act="again"><b>🔊</b>Again</button><button data-act="slow"><b>🐢</b>Slow</button><button data-act="showme"><b>🔍</b>Show me</button>' +
      (S.settings.paper ? '<button class="go" data-act="paperdone"><b>👍</b>I drew it</button>' : '<button class="go" data-act="myturn"><b>✏️</b>My turn</button>');
  }
  ACT.prev = function () { if (L.i > 0) nav("lesson", { id: L.id, i: L.i - 1 }, true); };
  ACT.next = function () {
    if (L.i < L.lesson.s.length - 1) nav("lesson", { id: L.id, i: L.i + 1 }, true);
    else finishLesson();
  };
  ACT.paperdone = function () { stepPassed(true); };

  /* --- "Show me": a too-small, off-centre version next to the right one --- */
  ACT.showme = function () {
    var codes = L.lesson.s[L.i][1], b = Shapes.bbox(codes), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    var prev = L.i ? codesOf(L.lesson, L.i - 1) : [];
    var wrongT = "translate(" + (cx * 0.55 + 38) + " " + (cy * 0.55 + 52) + ") scale(.4) translate(" + (-cx) + " " + (-cy) + ")";
    modal('<h2 class="center">Which one is right?</h2><div class="cmp">' +
      '<div><svg viewBox="0 0 200 200">' + Shapes.svgPaths(prev, "done") + '<g transform="' + wrongT + '">' + Shapes.svgPaths(codes, "cur filled") + "</g></svg></div>" +
      '<div><svg viewBox="0 0 200 200">' + Shapes.svgPaths(prev, "done") + Shapes.svgPaths(codes, "cur filled") + "</svg></div></div>" +
      '<div class="row" style="margin-top:8px"><div class="center" style="flex:1;font-size:22px">🤔 Too tiny</div><div class="center" style="flex:1;font-size:22px">😊 Just right!</div></div>' +
      '<button class="primary" style="width:100%;margin-top:12px" data-act="close">OK!</button>');
    speak("Not tiny like this. BIG, like this!", { once: true });
  };

  /* --- draw mode --- */
  var cur = null; // stroke in progress
  function enterDraw() {
    L.mode = "draw";
    var lesson = L.lesson, svg = $("#stSvg"), cv = $("#stCv");
    cv.style.display = "block";
    var prev = L.i ? codesOf(lesson, L.i - 1) : [], codes = lesson.s[L.i][1], marks = "";
    codes.forEach(function (c) {
      var s = Shapes.start(c); if (!s) return;
      var m = Math.sqrt(s.dx * s.dx + s.dy * s.dy) || 1, ux = s.dx / m, uy = s.dy / m;
      marks += '<circle cx="' + s.x + '" cy="' + s.y + '" r="5.5" fill="#2FA85A" opacity=".9"/>';
      if (!Shapes.parse(c).fill) marks += '<path d="M ' + (s.x + ux * 9) + " " + (s.y + uy * 9) + " l " + (ux * 9) + " " + (uy * 9) + '" stroke="#2FA85A" stroke-width="3" stroke-linecap="round" marker-end="url(#arr)"/>';
    });
    svg.innerHTML = '<defs><marker id="arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#2FA85A"/></marker></defs>' +
      Shapes.svgPaths(prev, "ghostold") + Shapes.svgPaths(codes, "ghost") + marks;
    sizeCanvas();
    bindCanvas(cv, function (pts) { stepInk().push(pts); persistInk(); }, drawInk);
  }
  function stepInk() { var a = S.ink[L.id]; if (!a[L.i]) a[L.i] = []; return a[L.i]; }
  function persistInk() { clearTimeout(persistInk.t); var id = L.id; persistInk.t = setTimeout(function () { Store.put("ink:" + id, S.ink[id]); }, 700); }
  function sizeCanvas() {
    var cv = $("#stCv"); if (!cv) return;
    var r = cv.getBoundingClientRect(), dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cv.width = Math.max(10, Math.round(r.width * dpr)); cv.height = Math.max(10, Math.round(r.height * dpr));
    drawInk();
  }
  function drawStrokes(g, strokes, k, color, width) {
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width * k; g.lineCap = "round"; g.lineJoin = "round";
    strokes.forEach(function (s) {
      if (s.length === 1) { g.beginPath(); g.arc(s[0][0] * k, s[0][1] * k, width * k / 2, 0, 6.3); g.fill(); return; }
      g.beginPath(); g.moveTo(s[0][0] * k, s[0][1] * k);
      for (var i = 1; i < s.length; i++) g.lineTo(s[i][0] * k, s[i][1] * k);
      g.stroke();
    });
  }
  function drawInk() {
    var cv = $("#stCv"); if (!cv || !L || !S.ink[L.id]) return;
    var g = cv.getContext("2d"), k = cv.width / 200;
    g.clearRect(0, 0, cv.width, cv.height);
    S.ink[L.id].forEach(function (st, i) { if (i < L.i) drawStrokes(g, st || [], k, "#55607a", 4); });
    drawStrokes(g, stepInk(), k, "#1B2A4A", 4.5);
    if (cur) drawStrokes(g, [cur], k, "#1B2A4A", 4.5);
  }
  /* pointer capture on a 200x200 canvas; one finger only (palm safety) */
  function bindCanvas(cv, onStroke, redraw) {
    var activeId = null;
    function pos(e) { var r = cv.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width * 200) * 10) / 10, Math.round(((e.clientY - r.top) / r.height * 200) * 10) / 10]; }
    cv.onpointerdown = function (e) {
      if (activeId !== null) return;
      activeId = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (er) { }
      cur = [pos(e)]; redraw(); e.preventDefault();
    };
    cv.onpointermove = function (e) {
      if (e.pointerId !== activeId || !cur) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(function (ev) {
        var p = pos(ev), l = cur[cur.length - 1];
        if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) > 1.2) cur.push(p);
      });
      redraw(); e.preventDefault();
    };
    cv.onpointerup = cv.onpointercancel = function (e) {
      if (e.pointerId !== activeId) return;
      activeId = null;
      if (cur && cur.length) { var s = cur; cur = null; if (cur === null && s.length > 3000) s = s.filter(function (_, i) { return i % 2 === 0; }); onStroke(s); }
      cur = null; redraw();
    };
  }
  ACT.undo = function () { stepInk().pop(); persistInk(); drawInk(); };
  ACT.clearstep = function () { S.ink[L.id][L.i] = []; persistInk(); drawInk(); $("#fb").innerHTML = ""; };

  ACT.check = function () {
    var codes = L.lesson.s[L.i][1];
    var ev = Coach.evaluate(stepInk(), codes, { level: S.settings.level, gentle: L.gentle });
    var msg = Coach.message(ev, L.lesson.s[L.i][0], L.gentle);
    if (ev.v === "PASS") { showFb(msg, true); stepPassed(false); return; }
    if (ev.v !== "EMPTY") L.tries[L.i] = (L.tries[L.i] || 0) + 1;
    prog(L.id).tries++;
    var t = L.tries[L.i] || 0;
    if (t >= 2 && !L.gentle) L.gentle = true;
    showFb(msg, false);
    speak(msg.praise + " " + msg.fix + " " + msg.invite, { once: true }, function () {
      if (t === 2) { enterWatchTemp(true); }
      if (t >= 4) helpSheet();
    });
  };
  function showFb(m, ok) {
    $("#fb").innerHTML = '<div class="fb' + (ok ? "" : " fix") + '">' + (ok ? "🎉 " : "") + esc(m.praise) + '<span class="big">' + esc(m.fix) + "</span>" + esc(m.invite) + "</div>";
  }
  /* gentle mode: replay the step slowly on top of the child's lines */
  function enterWatchTemp(slow) {
    var svg = $("#stSvg"), codes = L.lesson.s[L.i][1];
    var keep = svg.innerHTML;
    svg.innerHTML = keep + Shapes.svgPaths(codes, "cur") + '<text id="pencil" font-size="26" x="-50" y="-50">✏️</text>';
    animate(slow, function () { setTimeout(function () { if (L && L.mode === "draw") enterDraw(); }, 600); });
  }
  function helpSheet() {
    modal('<h2 class="center">Need a little help? 🤗</h2>' +
      '<div class="row" style="flex-direction:column;align-items:stretch">' +
      '<button class="primary" data-act="helpwatch">👀 Show me again</button>' +
      '<button class="go" data-act="helpskip">⭐ I did my best! Next step</button>' +
      '<button class="soft" data-act="helpgrown">🧑 Ask a grown-up</button></div>');
    speak("Want me to show you again? Or go to the next step?", { once: true });
  }
  ACT.helpwatch = function () { closeModal(); ACT.watchagain(); };
  ACT.helpskip = function () { closeModal(); stepPassed(true); };
  ACT.helpgrown = function () {
    modal('<h2>For the grown-up</h2><p>Your child is working on: <b>' + esc(L.lesson.s[L.i][0]) + '</b></p><p>Try drawing the first line together with your finger on top of theirs, then let them finish. Praise one thing they did well.</p><button class="primary" style="width:100%" data-act="close">OK</button>');
  };

  function stepPassed(quiet) {
    var p = prog(L.id); p.done = Math.max(p.done, L.i + 1); L.passed[L.i] = 1; saveProgress();
    chime(); vib(30);
    if (!quiet) starPop();
    var last = L.i === L.lesson.s.length - 1;
    var line = quiet ? "Great! " : "YES! You got a star! ";
    speak(line + (last ? "You finished the picture!" : "Next step!"), { once: true }, function () {
      if (!L || stack[stack.length - 1].name !== "lesson") return;
      if (last) finishLesson(); else nav("lesson", { id: L.id, i: L.i + 1 }, true);
    });
  }

  /* --- story mode: hands-free narration (great for recording videos) --- */
  ACT.story = function () {
    if (L.story) return stopStory();
    if (L.mode === "draw") setControls("watch");
    L.story = true; toast("▶️ Story mode. Tap ⬅️ to stop.");
    (function run() {
      if (!L || !L.story) return;
      enterWatch(false);
      var a = 0, b = 0;
      var go = function () { if (++a < 2) return; setTimeout(function () {
        if (!L || !L.story) return;
        if (L.i >= L.lesson.s.length - 1) { L.story = false; speak(L.lesson.cheer, { once: true }); return; }
        L.i++; var top = stack[stack.length - 1]; top.args.i = L.i;
        top.args.quiet = true; SCREENS.lesson(top.args); delete top.args.quiet; L.story = true; run();
      }, 1600); };
      speak(L.lesson.s[L.i][0], { once: true }, go);
      animate(false, go);
      b++;
    })();
  };
  function stopStory() { if (L) { L.story = false; L.anim++; } Voice.stop(); toast("⏹ Story stopped"); }

  /* --- worksheet: printable step-by-step SVG --- */
  ACT.sheet = function () {
    var l = L.lesson, cols = 3, cell = 220, rows = Math.ceil(l.s.length / cols), W = cols * cell + 40, H = rows * (cell + 60) + 110;
    var out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" font-family="Arial,sans-serif">' +
      '<rect width="100%" height="100%" fill="#fff"/><text x="20" y="50" font-size="34" font-weight="bold" fill="#1B2A4A">' + esc(l.n) + ' - step by step</text>';
    l.s.forEach(function (s, i) {
      var x = 20 + (i % cols) * cell, y = 80 + Math.floor(i / cols) * (cell + 60);
      out += '<g transform="translate(' + x + " " + y + ')"><rect x="4" y="4" width="' + (cell - 8) + '" height="' + (cell - 8) + '" rx="14" fill="#FFFDF7" stroke="#ccd" />' +
        '<g transform="translate(14 14) scale(' + ((cell - 28) / 200) + ')">' +
        codesOf(l, i - 1).map(function (c) { var p = Shapes.parse(c); return '<path d="' + Shapes.d(p) + '" fill="' + (p.fill && i > 0 ? "#999" : "none") + '" stroke="#999" stroke-width="3" stroke-linecap="round"/>'; }).join("") +
        s[1].map(function (c) { var p = Shapes.parse(c); return '<path d="' + Shapes.d(p) + '" fill="' + (p.fill ? "#F2542D" : "none") + '" stroke="#F2542D" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'; }).join("") +
        '</g><text x="10" y="' + (cell + 22) + '" font-size="17" fill="#1B2A4A">' + (i + 1) + ". " + esc(s[0]) + "</text></g>";
    });
    out += "</svg>";
    App.saveFile("DoodleCoach-" + l.id + "-worksheet.svg", "image/svg+xml", out);
  };

  /* ------------------------------------------------------------------ FINISH */
  function finishLesson() {
    var l = L.lesson, p = prog(l.id), tries = L.tries.reduce(function (a, b) { return a + (b || 0); }, 0);
    p.done = l.s.length;
    var passed = Object.keys(L.passed).length, n = l.s.length;
    var stars = passed >= n ? (tries <= 1 ? 3 : tries <= n ? 2 : 1) : passed >= n / 2 ? 1 : 0;
    if (S.settings.paper && passed >= n) stars = 3;
    p.stars = Math.max(p.stars, stars); p.completed = Date.now(); saveProgress();
    var hasInk = (S.ink[l.id] || []).some(function (s) { return s && s.length; });
    if (hasInk) saveDrawingToArt(l);
    nav("finish", { id: l.id, stars: stars }, true); // photoIntro screen not implemented yet
  }
  function saveDrawingToArt(l) {
    try {
      var c = document.createElement("canvas"); c.width = c.height = 600;
      var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 600, 600);
      S.ink[l.id].forEach(function (st) { drawStrokes(g, st || [], 3, "#1B2A4A", 4); });
      var put = function (blob) { if (blob) Store.addArt({ id: "d" + Date.now(), lessonId: l.id, kind: "drawing", ts: Date.now(), blob: blob, w: 600, h: 600 }, function (e) { if (e && e.message === "full") toast("Phone storage is full. Drawing not saved."); }); };
      if (c.toBlob) c.toBlob(put, "image/jpeg", 0.8); else put(Store.dataURLToBlob(c.toDataURL("image/jpeg", 0.8)));
    } catch (e) { }
  }
  SCREENS.finish = function (a) {
    var l = lessonById(a.id); if (!l) return ACT.home();
    var idx = allLessons().indexOf(l), nextL = allLessons()[idx + 1];
    var hasInk = (S.ink[l.id] || []).some(function (st) { return st && st.length; });
    view.innerHTML = '<div class="center"><div class="cheer">🎉</div><h1>' + esc(l.n) + "</h1>" +
      '<div style="font-size:48px">' + "⭐".repeat(a.stars || 0) + "☆".repeat(3 - (a.stars || 0)) + "</div>" +
      '<div class="say" id="say" style="margin:14px 0">' + esc(l.cheer) + "</div>" +
      (hasInk ? '<div class="cmp" style="max-width:420px;margin:0 auto"><div>' + svgOf(codesOf(l), "ref") + '</div><div><canvas id="mine" width="400" height="400" style="width:100%;height:100%"></canvas></div></div>'
        : '<div style="max-width:220px;margin:0 auto" class="card">' + svgOf(codesOf(l), "ref") + "</div>") +
      '<div class="row" style="flex-direction:column;align-items:stretch;margin-top:14px">' +
      '<button class="primary" data-act="photo" data-id="' + esc(l.id) + '">📸 Check my paper drawing</button>' +
      (nextL ? '<button class="go" data-act="open" data-id="' + esc(nextL.id) + '">Next: ' + nextL.em + " " + esc(nextL.n) + " ▶️</button>" : "") +
      '<button class="soft" data-act="redo" data-id="' + esc(l.id) + '">🔁 Draw it again</button>' +
      '<button class="soft" data-act="home">🏠 All lessons</button></div></div>';
    var mc = $("#mine");
    if (mc) { var g = mc.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 400, 400); S.ink[l.id].forEach(function (st) { drawStrokes(g, st || [], 2, "#1B2A4A", 4); }); }
    speak(l.cheer, { once: true });
  };
  ACT.redo = function (d) { S.ink[d.id] = lessonById(d.id).s.map(function () { return []; }); Store.put("ink:" + d.id, S.ink[d.id]); L = null; nav("lesson", { id: d.id, i: 0 }, true); };
  ACT.photo = function (d) { nav("photo", { id: d.id, stars: d.stars || 0 }); };

  /* ------------------------------------------------------------------ PHOTO CHECK */
  var P = null;
  SCREENS.photo = function (a) {
    var l = lessonById(a.id); if (!l) return ACT.home();
    if (!P || P.id !== a.id) P = { id: a.id, lesson: l, url: null, res: null, answers: {}, rec: null, confirmed: false, stars: +a.stars || 0 };
    else P.stars = +a.stars || P.stars || 0;
    if (!P.res) {
      view.innerHTML = '<div class="top"><button data-act="back">⬅️</button><div class="title">📸 ' + esc(l.n) + '</div></div>' +
        '<div class="say" id="say">Take a photo of your paper!</div>' +
        '<div class="cmp" style="margin-top:10px"><div>' + svgOf(codesOf(l), "ref") + '</div><div class="center" style="display:flex;align-items:center;justify-content:center;font-size:60px">📄</div></div>' +
        '<div class="row" style="flex-direction:column;align-items:stretch;margin-top:12px">' +
        '<button class="primary" data-act="shoot">📸 Take a photo</button><button class="soft" data-act="gallery">🖼️ Choose a photo</button></div>' +
        '<p class="muted center">Tip: put the paper flat, near a window. Fill the photo with the paper.</p>';
      speak("Take a photo of your paper!", { once: true });
      return;
    }
    if (!P.confirmed) renderPreview();
    else renderCompare();
  };
  ACT.shoot = function () { pick($("#filePhoto")); };
  ACT.gallery = function () { pick($("#fileGallery")); };
  function pick(inp) {
    inp.value = "";
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      view.insertAdjacentHTML("beforeend", '<p class="center" id="wait">🔎 Looking at your drawing…</p>');
      Store.compressImage(f, 720, 0.58, function (err, out) {
        if (err || !out) { toast("I could not open that photo."); var w = $("#wait"); if (w) w.remove(); return; }
        var res; try { res = PhotoAI.analyze(out.canvas, P.lesson); } catch (e) { res = { ok: false, why: "error", steps: [] }; }
        if (P.url) try { URL.revokeObjectURL(P.url); } catch (e) { }
        P.url = URL.createObjectURL(out.blob); P.blob = out.blob; P.w = out.w; P.h = out.h; P.res = res; P.answers = {}; P.saved = false; P.confirmed = false;
        var w2 = $("#wait"); if (w2) w2.remove();
        var topName = stack.length ? stack[stack.length - 1].name : "";
        if (topName === "camera") nav("photo", { id: P.id, stars: P.stars || 0 }, true);
        else renderPreview();
        if (!res.ok) speak(PhotoAI.reshoot(res.why), { once: true });
        else { savePhoto(); speak("Look! The blue lines show the picture. Is yours the same?", { once: true }); }
      });
    };
    inp.click();
  }
  function savePhoto() {
    if (P.saved || P.saving) return;
    P.saving = true;
    var owner = P;
    Store.addArt({ id: "p" + Date.now(), lessonId: P.id, kind: "photo", ts: Date.now(), blob: P.blob, w: P.w, h: P.h }, function (e) {
      owner.saving = false;
      if (e) { toast(e.message === "full" || /quota/i.test(String(e.name || e.message)) ? "Phone storage is low. Back up or remove old pictures." : "Photo could not be saved."); return; }
      owner.saved = true;
      toast("📸 Saved in My Art");
    });
  }
  // Photo preview screen not implemented yet: go straight to the comparison view.
  function renderPreview() { P.confirmed = true; renderCompare(); }
  var cmpMode = "overlay", fade = 0.7;
  function renderCompare() {
    var l = P.lesson, r = P.res;
    var guides = "";
    if (r.ok && r.map) {
      var m = r.map;
      guides = '<svg viewBox="0 0 ' + P.w + " " + P.h + '" preserveAspectRatio="none" id="ovsvg" style="opacity:' + fade + '"><g transform="matrix(' + m.sx + " 0 0 " + m.sy + " " + m.tx + " " + m.ty + ')">' +
        Shapes.svgPaths(codesOf(l), "guide", ' stroke-width="' + (3 / ((m.sx + m.sy) / 2) * (P.w / 300)) + '"') + "</g></svg>";
    }
    var qs = l.q.map(function (q, i) {
      var cov = r.ok && r.steps ? r.steps[q[1]] : null, guess = cov === null || cov === undefined ? "" : (cov >= 0.55 ? "🤖 I think I see it!" : "🤖 Hmm, check this part.");
      var a = P.answers[i];
      return '<div class="q' + (a ? " ans" : "") + '"><div class="qt">' + esc(q[0]) + "</div>" + (guess ? '<div class="guess">' + guess + "</div>" : "") +
        '<div class="row"><button class="' + (a === "yes" ? "go" : "soft") + '" data-act="qyes" data-i="' + i + '">😊 Yes!</button><button class="' + (a === "almost" ? "primary" : "soft") + '" data-act="qalmost" data-i="' + i + '">🤔 Almost</button><button class="soft" data-act="qsay" data-i="' + i + '">🔊</button></div></div>';
    }).join("");
    view.innerHTML = '<div class="top"><button data-act="back">⬅️</button><div class="title">📸 ' + esc(l.n) + "</div></div>" +
      '<div class="say" id="say">' + (r.ok ? "Is yours the same?" : esc(PhotoAI.reshoot(r.why))) + "</div>" +
      '<div class="chips" style="margin-top:8px"><button data-act="cmode" data-m="overlay" class="' + (cmpMode === "overlay" ? "on" : "") + '">🔵 Blue lines</button><button data-act="cmode" data-m="side" class="' + (cmpMode === "side" ? "on" : "") + '">↔️ Side by side</button></div>' +
      (cmpMode === "overlay" && r.ok ?
        '<div class="ov"><img src="' + P.url + '" alt="your drawing">' + guides + '</div><label class="muted">Blue lines: <input type="range" id="fade" min="0" max="1" step="0.05" value="' + fade + '"></label>' :
        '<div class="cmp"><div>' + svgOf(codesOf(l), "ref") + '</div><div><img src="' + P.url + '" alt="your drawing"></div></div>') +
      (r.ok ? qs + '<button class="go" style="width:100%;margin-top:12px" data-act="qdone">🎉 All done!</button>' : "") +
      '<div class="row" style="margin-top:10px"><button class="soft" data-act="shoot">📸 New photo</button><button class="soft" data-act="gallery">🖼️ Choose</button></div>' +
      '<p class="muted center">The robot only guesses. You decide! 😊</p>';
    var fd = $("#fade"); if (fd) fd.addEventListener("input", function () { fade = +fd.value; var o = $("#ovsvg"); if (o) o.style.opacity = fade; });
  }
  ACT.cmode = function (d) { cmpMode = d.m; renderCompare(); };
  ACT.qsay = function (d) { speak(P.lesson.q[+d.i][0], { once: true }); };
  ACT.qyes = function (d) { P.answers[+d.i] = "yes"; renderCompare(); speak("Yes! Well done!", { once: true }); };
  ACT.qalmost = function (d) {
    var q = P.lesson.q[+d.i]; P.answers[+d.i] = "almost";
    var step = q[1];
    speak("Let's draw that part again. You can do it!", { once: true }, function () {
      L = null; nav("lesson", { id: P.id, i: step });
    });
  };
  ACT.qdone = function () {
    var l = P.lesson, yes = [], almost = [];
    l.q.forEach(function (q, i) { if (P.answers[i] === "yes") yes.push(i); else if (P.answers[i] === "almost") almost.push(i); });
    var line = yes.length === l.q.length ? l.cheer : yes.length ? "You did so many parts! " + l.cheer : "Great try! Every drawing makes you better!";
    speak(line, { once: true });
    P = null; stack = []; nav("home");
  };

  /* ------------------------------------------------------------------ MY ART */
  var artUrls = [];
  SCREENS.art = function () {
    artUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { } }); artUrls = [];
    view.innerHTML = "<h1>🖼️ My Art</h1><div id='badges' class='badges'></div><h2>My pictures</h2><div id='artgrid' class='grid'><p class='muted'>Loading…</p></div>";
    Store.allArt(function (e, list) {
      list = list || [];
      $("#badges").innerHTML = badges(list).map(function (b) { return '<div class="badge' + (b.on ? "" : " off") + '"><b>' + b.e + "</b>" + esc(b.t) + "</div>"; }).join("");
      var g = $("#artgrid");
      if (!list.length) { g.innerHTML = '<p class="muted">Finish a lesson or take a photo. Your art will live here! 🎨</p>'; return; }
      g.innerHTML = list.map(function (r) {
        var u = Store.artUrl(r); if (u.indexOf("blob:") === 0) artUrls.push(u);
        var l = lessonById(r.lessonId);
        return '<button class="art" data-act="artview" data-id="' + esc(r.id) + '"><img loading="lazy" src="' + u + '" alt=""><span>' + (r.kind === "photo" ? "📸 " : "✏️ ") + esc(l ? l.n : "") + "</span></button>";
      }).join("");
      SCREENS.art.list = list;
    });
  };
  function badges(art) {
    var all = allLessons(), done = all.filter(function (l) { return prog(l.id).completed; });
    var stars = all.reduce(function (s, l) { return s + (prog(l.id).stars || 0); }, 0);
    var animals = LESSONS.filter(function (l) { return l.c === "Animals"; });
    var photos = art.filter(function (r) { return r.kind === "photo"; }).length;
    return [
      { e: "🌱", t: "First picture", on: done.length >= 1 },
      { e: "⭐", t: "10 stars", on: stars >= 10 },
      { e: "🏅", t: "5 pictures", on: done.length >= 5 },
      { e: "🐾", t: "All animals", on: animals.every(function (l) { return prog(l.id).completed; }) },
      { e: "📸", t: "3 photos", on: photos >= 3 },
      { e: "🏆", t: "20 pictures", on: done.length >= 20 },
      { e: "✏️", t: "Made a lesson", on: S.customs.length > 0 }
    ];
  }
  ACT.artview = function (d) {
    var r = (SCREENS.art.list || []).filter(function (x) { return x.id === d.id; })[0]; if (!r) return;
    var u = Store.artUrl(r); if (u.indexOf("blob:") === 0) artUrls.push(u);
    var l = lessonById(r.lessonId);
    modal('<img src="' + u + '" style="width:100%;border-radius:16px" alt=""><p class="center"><b>' + esc(l ? l.em + " " + l.n : "") + "</b><br><span class='muted'>" + new Date(r.ts).toLocaleString() + "</span></p>" +
      '<div class="row"><button class="primary" data-act="close">OK</button><button class="danger" data-act="artdel" data-id="' + esc(r.id) + '">🗑️ Delete</button></div>');
  };
  ACT.artdel = function (d, el) {
    if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = "Tap again to delete"; return; }
    Store.delArt(d.id, function () { closeModal(); SCREENS.art(); });
  };

  /* ------------------------------------------------------------------ GROWN-UPS GATE */
  SCREENS.gate = function () {
    view.innerHTML = '<div class="gate"><h1>👋 For grown-ups</h1><p>Press and hold the button for 3 seconds.</p><button class="hold" id="hold">Hold me</button></div>';
    var b = $("#hold"), t = null, t0 = 0;
    function stop() { clearInterval(t); t = null; b.style.setProperty("--p", "0%"); }
    b.addEventListener("pointerdown", function (e) {
      e.preventDefault(); t0 = Date.now(); clearInterval(t);
      t = setInterval(function () {
        var p = Math.min(100, (Date.now() - t0) / 30); b.style.setProperty("--p", p + "%");
        if (p >= 100) { stop(); gateUntil = Date.now() + 5 * 60 * 1000; nav("grown", {}, true); }
      }, 50);
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) { b.addEventListener(ev, stop); });
    b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  };

  /* ------------------------------------------------------------------ GROWN-UPS */
  function sw(key, label, sub) {
    return '<div><label>' + label + (sub ? '<div class="sub">' + sub + "</div>" : "") + '</label><button class="switch' + (S.settings[key] ? " on" : "") + '" data-act="toggle" data-k="' + key + '" aria-label="' + esc(label) + '"></button></div>';
  }
  SCREENS.grown = function () {
    if (Date.now() > gateUntil) return nav("gate", {}, true);
    var s = S.settings, vs = Voice.state();
    var vline = vs === "ready" ? "✅ Voice works · " + esc(Voice.info()) : vs === "no-english" ? "⚠️ No English voice installed" : vs === "none" ? "⚠️ No speech engine. Words show on screen." : "⏳ Starting…";
    view.innerHTML = "<h1>⚙️ Grown-ups</h1>" +
      "<h2>🔊 Voice</h2><div class='list'><div><label>" + vline + "</label></div>" +
      "<div><button class='primary' data-act='testvoice'>Test voice</button>" + (native() ? "<button class='soft' data-act='ttssettings'>Install / pick voice</button>" : "") + "</div>" +
      "<div><label>Speed<input type='range' id='rate' min='0.5' max='1.3' step='0.05' value='" + s.rate + "'></label></div>" +
      "<div><label>Pitch<input type='range' id='pitch' min='0.7' max='1.5' step='0.05' value='" + s.pitch + "'></label></div>" +
      sw("voice", "Voice on") + sw("twice", "Say every sentence twice", "Helps children learning English") + sw("sfx", "Happy sounds") + "</div>" +
      "<h2>🧒 Child</h2><div class='list'>" +
      "<div><label>Age<div class='sub'>Younger children get a kinder checker</div></label><div class='row'><button class='" + (s.level === 1 ? "primary" : "soft") + "' data-act='level' data-v='1'>4–5</button><button class='" + (s.level === 2 ? "primary" : "soft") + "' data-act='level' data-v='2'>6–8</button></div></div>" +
      sw("paper", "Paper mode", "Child draws on paper, not on the screen") +
      sw("left", "Left-handed layout") + sw("big", "Big buttons") + sw("reduced", "Less movement", "No drawing animation") + "</div>" +
      "<h2>✏️ Make lessons</h2><div class='list'><div><label>Draw your own lesson with your finger<div class='sub'>" + S.customs.length + " made</div></label><button class='primary' data-act='maker'>Open Maker</button></div></div>" +
      "<h2>💾 Backup</h2><div class='list'><div><label id='stor'>Checking storage…</label></div>" +
      "<div class='row'><button class='primary' data-act='export' data-photos='0'>Save backup</button><button class='soft' data-act='export' data-photos='1'>Backup + photos</button><button class='soft' data-act='import'>Restore</button></div>" +
      "<div><button class='soft' data-act='trim'>Delete oldest 50 pictures</button></div></div>" +
      "<h2>🩺 Phone check</h2><div class='list'><div><button class='primary' data-act='selftest'>Run phone check</button><button class='soft' data-act='audit'>Check lesson words</button></div><div id='report' class='mono' style='display:block'></div></div>" +
      "<h2>🔒 Privacy</h2><p class='muted'>DoodleCoach has no internet permission. Drawings and photos stay on this phone. No ads, no tracking, no accounts.</p>" +
      "<div class='list'><div><label>Erase everything<div class='sub'>Stars, photos, lessons you made</div></label><button class='danger' data-act='erase'>Erase</button></div></div>" +
      "<p class='muted center'>DoodleCoach 1.1 · " + allLessons().length + " lessons</p>";
    ["rate", "pitch"].forEach(function (k) { var el = $("#" + k); el.addEventListener("change", function () { S.settings[k] = +el.value; saveSettings(); speak("Hello! Let's draw!", { once: true }); }); });
    Store.stats(function (st) {
      var el = $("#stor"); if (!el) return;
      el.innerHTML = (st.mode === "idb" ? "✅ Photo saving works" : "⚠️ Photo saving is temporary on this phone") + '<div class="sub">' + st.photos + " / " + st.cap + " pictures · " + kb(st.bytes) + " / " + kb(st.maxBytes) + (st.free > 0 ? " · " + kb(st.free) + " available" : "") + (st.localStorage ? " · progress/settings recovery copy available" : " · no local recovery copy") +
        (S.settings.lastBackup ? " · last backup " + new Date(S.settings.lastBackup).toLocaleDateString() : " · never backed up") + "</div>";
    });
  };
  function kb(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.round(b / 1024) + " KB"; }
  ACT.toggle = function (d) { S.settings[d.k] = !S.settings[d.k]; saveSettings(); SCREENS.grown(); };
  ACT.level = function (d) { S.settings.level = +d.v; saveSettings(); SCREENS.grown(); };
  ACT.testvoice = function () {
    if (Voice.state() !== "ready") { toast(Voice.state() === "no-english" ? "Install an English voice: Settings → System → Languages → Text-to-speech" : "No speech engine. Install Google Speech Services from Play Store."); if (native()) Voice.openSettings(); return; }
    speak("Hello! I am your drawing friend. Let's draw a happy cat!", { once: true });
  };
  ACT.ttssettings = function () { Voice.openSettings(); };
  ACT.maker = function () { nav("maker"); };
  ACT.trim = function (d, el) {
    if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = "Tap again to delete 50"; return; }
    Store.allArt(function (e, list) {
      var old = (list || []).slice(-50), n = old.length; if (!n) return toast("Nothing to delete");
      old.forEach(function (r) { Store.delArt(r.id, function () { if (--n === 0) { toast("Deleted " + old.length + " pictures"); SCREENS.grown(); } }); });
    });
  };
  ACT.erase = function (d, el) {
    if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = "Tap again: erase ALL"; return; }
    Store.clearAll(function () { S.progress = {}; S.customs = []; S.ink = {}; S.settings = copy(DEF); applySettings(); toast("Everything erased"); stack = []; nav("home"); });
  };
  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  /* --- backup / restore --- */
  ACT["export"] = function (d) {
    var withPhotos = d.photos === "1";
    toast("Making backup…", 4000);
    var data = { app: "DoodleCoach", format: 1, at: Date.now(), settings: S.settings, progress: S.progress, customs: S.customs, art: [] };
    var finish = function () {
      var json = JSON.stringify(data);
      App.saveFile("DoodleCoach-backup-" + new Date().toISOString().slice(0, 10) + ".json", "application/json", json, function (ok) {
        if (ok) { S.settings.lastBackup = Date.now(); saveSettings(); toast("✅ Backup saved"); }
      });
    };
    if (!withPhotos) return finish();
    Store.allArt(function (e, all) {
      all = all || [];
      var list = [], bytes = 0, i = 0, MAX_BACKUP_PHOTOS = 20, MAX_BACKUP_BYTES = 8 * 1024 * 1024;
      all.forEach(function (r) {
        var size = r.bytes || (r.blob && r.blob.size) || (r.data ? Math.floor(r.data.length * 0.75) : 0);
        if (list.length < MAX_BACKUP_PHOTOS && bytes + size <= MAX_BACKUP_BYTES) { list.push(r); bytes += size; }
      });
      if (all.length > list.length) toast("Backup includes the newest pictures up to 8 MB to protect phone memory.", 4500);
      (function next() {
        if (i >= list.length) return finish();
        var r = list[i++], meta = { id: r.id, lessonId: r.lessonId, kind: r.kind, ts: r.ts, w: r.w, h: r.h };
        if (r.data) { meta.data = r.data; data.art.push(meta); return next(); }
        Store.blobToDataURL(r.blob, function (err, url) { if (!err) { meta.data = url; data.art.push(meta); } setTimeout(next, 0); });
      })();
    });
  };
  ACT["import"] = function () {
    var inp = $("#fileJson"); inp.value = "";
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var d; try { d = JSON.parse(fr.result); } catch (e) { return toast("That is not a DoodleCoach backup."); }
        if (!d || d.app !== "DoodleCoach") return toast("That is not a DoodleCoach backup.");
        if (d.settings) { for (var k in DEF) if (d.settings[k] !== undefined) S.settings[k] = d.settings[k]; saveSettings(); }
        Object.keys(d.progress || {}).forEach(function (id) {
          var a = prog(id), b = d.progress[id] || {};
          a.done = Math.max(a.done || 0, b.done || 0); a.stars = Math.max(a.stars || 0, b.stars || 0); a.completed = Math.max(a.completed || 0, b.completed || 0);
        });
        saveProgress();
        (d.customs || []).forEach(function (c) { if (validLesson(c) && !lessonById(c.id)) { c.mine = true; c.c = "Mine"; S.customs.push(c); } });
        Store.put("customs", S.customs);
        var art = (d.art || []).slice(0, 40), n = 0, i = 0;
        (function restoreNext() {
          if (i >= art.length) { toast("✅ Restored" + (n ? " with " + n + " pictures" : "")); SCREENS.grown(); return; }
          var r = art[i++];
          try {
            if (!r || typeof r.data !== "string" || r.data.length > 1200000) return restoreNext();
            var blob = Store.dataURLToBlob(r.data);
            Store.addArt({ id: String(r.id || ("restore-" + Date.now() + "-" + i)), lessonId: r.lessonId, kind: r.kind === "drawing" ? "drawing" : "photo", ts: Number(r.ts) || Date.now(), w: Number(r.w) || 0, h: Number(r.h) || 0, blob: blob }, function (err) {
              if (!err) n++;
              setTimeout(restoreNext, 0);
            });
          } catch (e) { setTimeout(restoreNext, 0); }
        })();
      };
      fr.onerror = function () { toast("Could not read the file."); };
      fr.readAsText(f);
    };
    inp.click();
  };
  function validLesson(c) {
    return c && typeof c.id === "string" && typeof c.n === "string" && Array.isArray(c.s) && c.s.length &&
      c.s.every(function (s) { return Array.isArray(s) && typeof s[0] === "string" && Array.isArray(s[1]) && s[1].every(function (x) { return typeof x === "string" && Shapes.check(x); }); });
  }

  /* --- kid-English audit --- */
  var BANNED = ["refine", "subsequently", "therefore", "geometry", "precise", "attempt", "incorrect", "wrong", "fail", "should", "approximately", "don't", "dont"];
  function auditText(t) {
    var issues = [];
    String(t).split(/[.!?]+/).forEach(function (sen) {
      var w = sen.trim().split(/\s+/).filter(function (x) { return /[a-z0-9]/i.test(x); });
      if (w.length > 9) issues.push(w.length + " words");
      if (/\b(and|then|also|after that)\b/i.test(sen)) issues.push("two instructions");
    });
    BANNED.forEach(function (b) { if (new RegExp("\\b" + b.replace("'", "'?") + "\\b", "i").test(t)) issues.push('word "' + b + '"'); });
    return issues;
  }
  function auditAll() {
    var out = [];
    allLessons().forEach(function (l) {
      l.s.forEach(function (s, i) { var a = auditText(s[0]); if (a.length) out.push(l.id + " step " + (i + 1) + ": " + a.join(", ") + ' → "' + s[0] + '"'); });
      (l.q || []).forEach(function (q) { var a = auditText(q[0]); if (a.length) out.push(l.id + " question: " + a.join(", ") + ' → "' + q[0] + '"'); });
    });
    return out;
  }
  ACT.audit = function () {
    var a = auditAll(), n = allLessons().reduce(function (s, l) { return s + l.s.length; }, 0);
    $("#report").textContent = a.length ? a.join("\n") : "✅ All " + n + " sentences are short and simple.";
  };

  /* --- self test: everything a parent can screenshot --- */
  ACT.selftest = function () {
    var rep = $("#report"), lines = [];
    rep.textContent = "Checking…";
    function add(ok, t) { lines.push((ok === true ? "✅ " : ok === false ? "⚠️ " : "ℹ️ ") + t); rep.textContent = lines.join("\n"); }
    add(Voice.state() === "ready", "Voice: " + Voice.state() + " (" + Voice.engine() + ") " + Voice.info());
    var bad = []; allLessons().forEach(function (l) { l.s.forEach(function (s) { s[1].forEach(function (c) { if (!Shapes.check(c)) bad.push(l.id + ": " + c); }); }); });
    add(!bad.length, "Lessons: " + allLessons().length + " lessons, " + (bad.length ? bad.length + " broken shapes: " + bad.slice(0, 3).join("; ") : "all shapes OK"));
    var au = auditAll(); add(!au.length, "Kid words: " + (au.length ? au.length + " long sentences" : "all short"));
    add(ShapeAI.accuracy() > 0.85, "Shape prototype check: " + Math.round(ShapeAI.accuracy() * 100) + "% on generated test strokes (not real-child accuracy)");
    var key = "selftest", val = Date.now();
    Store.put(key, val, function () {
      Store.get(key, function (e, v) {
        add(v === val && Store.mode() === "idb", "Storage: " + Store.mode() + (v === val ? " · write/read OK" : " · write/read FAILED"));
        Store.stats(function (st) {
          add(st.free < 0 || st.free > 12 * 1048576, "Space: " + st.photos + " pictures (" + kb(st.bytes) + ")" + (st.free > 0 ? ", " + kb(st.free) + " free" : ""));
          var persisted = function (p) {
            add(null, "Kept safe from cleanup: " + (p === null ? "unknown" : p ? "yes" : "no"));
            var c = document.createElement("canvas");
            add(!!(c.toBlob || c.toDataURL), "Photo saving: " + (c.toBlob ? "fast" : "slow path"));
            var info = ""; try { if (window.DC && DC.deviceInfo) info = DC.deviceInfo(); } catch (e2) { }
            add(null, "Device: " + (info || navigator.userAgent.replace(/^Mozilla\/5.0 /, "")));
            var t0 = performance.now(); try { Coach.evaluate([[[60, 100], [140, 100]]], ["C 100 100 40"], {}); } catch (e3) { }
            add(true, "Checker speed: " + Math.round(performance.now() - t0) + " ms");
            add(null, "Network: this app has no internet permission");
          };
          try { if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(persisted, function () { persisted(null); }); else persisted(null); } catch (e4) { persisted(null); }
        });
      });
    });
  };

  /* ------------------------------------------------------------------ MAKER */
  var M = null;
  SCREENS.maker = function () {
    if (!M) M = { name: "", em: "✏️", steps: [], strokes: [], say: "" };
    var warn = M.say ? auditText(M.say) : [];
    view.innerHTML = '<div class="top"><button data-act="back">⬅️</button><div class="title">✏️ Lesson Maker</div></div>' +
      '<div class="row"><input type="text" id="mkName" placeholder="Name, like Happy Owl" value="' + esc(M.name) + '" style="flex:3"><input type="text" id="mkEm" value="' + esc(M.em) + '" style="flex:1" aria-label="emoji"></div>' +
      '<p class="muted">Step ' + (M.steps.length + 1) + ": draw this step's lines. Grey lines are the steps you already made.</p>" +
      '<div class="stage" id="stage"><svg id="stSvg" viewBox="0 0 200 200">' + Shapes.svgPaths([].concat.apply([], M.steps.map(function (s) { return s[1]; })), "done") + '</svg><canvas id="stCv"></canvas></div>' +
      '<input type="text" id="mkSay" placeholder="Say it simply: Draw a big circle!" value="' + esc(M.say) + '">' +
      '<div id="mkWarn" class="muted">' + (warn.length ? "⚠️ " + esc(warn.join(", ")) : "Max 9 words. One thing to do.") + "</div>" +
      '<div class="ctl"><button data-act="mkundo"><b>↩️</b>Undo</button><button class="go" data-act="mkadd"><b>➕</b>Add step</button><button data-act="mkplay"><b>👀</b>Preview</button><button class="primary" data-act="mksave"><b>💾</b>Save</button></div>' +
      '<div class="list" style="margin-top:10px">' + (M.steps.map(function (s, i) { return "<div><label>" + (i + 1) + ". " + esc(s[0]) + '<div class="sub mono">' + esc(s[1].join(" | ")) + "</div></label></div>"; }).join("") || "<div><label class='muted'>No steps yet</label></div>") + "</div>" +
      (S.customs.length ? "<h2>My lessons</h2><div class='list'>" + S.customs.map(function (c) { return "<div><label>" + esc(c.em + " " + c.n) + "</label><button class='danger' data-act='mkdel' data-id='" + esc(c.id) + "'>🗑️</button></div>"; }).join("") + "</div>" : "");
    fitStage();
    ["mkName", "mkEm", "mkSay"].forEach(function (id) {
      var el = $("#" + id); el.addEventListener("input", function () {
        if (id === "mkName") M.name = el.value; else if (id === "mkEm") M.em = el.value; else {
          M.say = el.value; var w = auditText(M.say); $("#mkWarn").textContent = w.length ? "⚠️ " + w.join(", ") : "👍 Nice and simple.";
        }
      });
    });
    var cv = $("#stCv"), r = cv.getBoundingClientRect(), dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    var redraw = function () { var g = cv.getContext("2d"), k = cv.width / 200; g.clearRect(0, 0, cv.width, cv.height); drawStrokes(g, M.strokes, k, "#F2542D", 4); if (cur) drawStrokes(g, [cur], k, "#F2542D", 4); };
    bindCanvas(cv, function (pts) { M.strokes.push(pts); }, redraw); redraw();
  };
  ACT.mkundo = function () { if (M.strokes.length) M.strokes.pop(); else if (M.steps.length) { M.steps.pop(); } SCREENS.maker(); };
  ACT.mkadd = function () {
    if (!M.strokes.length) return toast("Draw this step first ✏️");
    if (!M.say.trim()) return toast("Type what the voice should say");
    M.steps.push([M.say.trim(), M.strokes.map(Maker.toCode)]); M.strokes = []; M.say = "";
    SCREENS.maker(); toast("Step " + M.steps.length + " added");
  };
  ACT.mkplay = function () {
    if (!M.steps.length) return toast("Add a step first");
    var svg = $("#stSvg"), i = 0;
    (function step() {
      if (i >= M.steps.length) return;
      svg.innerHTML = Shapes.svgPaths([].concat.apply([], M.steps.slice(0, i).map(function (s) { return s[1]; })), "done") + Shapes.svgPaths(M.steps[i][1], "cur filled");
      Voice.say(M.steps[i][0], { once: true }, function () { i++; setTimeout(step, 400); });
    })();
  };
  ACT.mksave = function () {
    if (M.strokes.length && M.say.trim()) ACT.mkadd();
    if (!M.steps.length) return toast("Add at least one step");
    var name = (M.name || "My drawing").trim().slice(0, 30);
    var qs = [], n = M.steps.length;
    [0, Math.floor(n / 2), n - 1].forEach(function (i) { if (qs.every(function (q) { return q[1] !== i; })) qs.push(["Did you do step " + (i + 1) + "?", i]); });
    var les = { id: "mine-" + Date.now(), n: name, c: "Mine", l: 1, em: (M.em || "✏️").slice(0, 4), s: M.steps, q: qs, cheer: "Great job! You drew " + name + "!", mine: true };
    S.customs.push(les); Store.put("customs", S.customs);
    M = null; toast("💾 Saved! Find it under ✏️ Mine"); stack = []; homeF.cat = "Mine"; nav("home");
  };
  ACT.mkdel = function (d, el) {
    if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = "Sure?"; return; }
    S.customs = S.customs.filter(function (c) { return c.id !== d.id; }); Store.put("customs", S.customs); SCREENS.maker();
  };

  /* ------------------------------------------------------------------ file saving (bridge or browser) */
  var App = window.App = {
    saveFile: function (name, mime, data, cb) {
      cb = cb || function () { };
      var blob = data instanceof Blob ? data : new Blob([data], { type: mime });
      if (window.DC && DC.beginSave) {
        if (App._saving) { toast("A save is already in progress."); return cb(false); }
        App._saving = true;
        var tok = "";
        try { tok = DC.beginSave(name, mime); } catch (e) { App._saving = false; toast("Could not start saving."); return cb(false); }
        var pos = 0, CH = 128 * 1024, failed = false;
        App._saveCb = cb;
        function failSave() {
          if (failed) return; failed = true;
          try { if (DC.cancelSave) DC.cancelSave(tok); } catch (e) { }
          var done = App._saveCb; App._saveCb = null; App._saving = false;
          toast("Could not save. Please try again."); if (done) done(false);
        }
        function nextChunk() {
          if (failed) return;
          if (pos >= blob.size) { try { DC.finishSave(tok); } catch (e) { failSave(); } return; }
          var part = blob.slice(pos, Math.min(blob.size, pos + CH)), fr = new FileReader();
          fr.onload = function () {
            try {
              var url = String(fr.result || ""), comma = url.indexOf(",");
              if (comma < 0 || !DC.appendSave(tok, url.slice(comma + 1))) return failSave();
              pos += part.size; setTimeout(nextChunk, 0);
            } catch (e) { failSave(); }
          };
          fr.onerror = failSave;
          try { fr.readAsDataURL(part); } catch (e) { failSave(); }
        }
        nextChunk();
        return;
      }
      try {
        var a = document.createElement("a"), u = URL.createObjectURL(blob);
        a.href = u; a.download = name; document.body.appendChild(a); a.click();
        setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 1500); cb(true);
      } catch (e) { toast("Could not save."); cb(false); }
    }
  };

  /* ------------------------------------------------------------------ native callbacks */
  window.DCApp = {
    back: function () { try { return back() ? "true" : "false"; } catch (e) { return "false"; } },
    onSaved: function (ok, msg) { var cb = App._saveCb; App._saveCb = null; App._saving = false; if (cb) cb(!!ok); if (!ok) toast(msg || "Save cancelled."); },
    onTtsDone: function (id) { Voice.onNativeDone(id); },
    onPause: function () { stopLessonActivity(); },
    onResume: function () { }
  };

  /* ------------------------------------------------------------------ banners */
  function banner() {
    var b = $("#banner"), msg = "";
    if (Store.mode() === "memory") msg = "⚠️ Photo and custom-lesson saving may be temporary on this phone. Ask a grown-up to make a backup.";
    else if (Voice.state() === "no-english" || Voice.state() === "none") msg = "🔇 No English voice. Words will show on screen.";
    if (!msg) { b.hidden = true; return; }
    b.innerHTML = esc(msg) + ' <button id="bfix">Grown-ups: fix</button>'; b.hidden = false;
    $("#bfix").onclick = function () { stack = []; nav("gate"); };
  }

  /* ------------------------------------------------------------------ boot */
  window.addEventListener("error", function (e) { try { console.error("DC error", e.message); } catch (x) { } });
  Store.open(function () {
    Store.get("settings", function (e, st) {
      S.settings = copy(DEF); if (st) for (var k in DEF) if (st[k] !== undefined) S.settings[k] = st[k];
      try { if (window.DC && DC.isLowRam && DC.isLowRam() && !st) S.settings.reduced = true; } catch (er) { }
      applySettings();
      Store.get("progress", function (e2, p) {
        S.progress = p || {};
        Store.get("customs", function (e3, c) {
          S.customs = (c || []).filter(validLesson).map(function (x) { x.mine = true; x.c = "Mine"; return x; });
          var last = null; try { last = JSON.parse(localStorage.getItem("dc_last") || "null"); } catch (er) { }
          if (last && Date.now() - last.at < 20 * 60 * 1000 && last.name === "lesson" && lessonById(last.args.id)) { stack = [{ name: "home", args: {} }]; nav("lesson", last.args); }
          else nav("home");
          banner();
          Voice.init(function () { banner(); });
          setTimeout(function () { try { ShapeAI.fit(); } catch (er) { } }, 300);
        });
      });
    });
  });
})();
