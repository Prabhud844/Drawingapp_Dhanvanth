/* Dhanvanth Drawing (formerly DoodleCoach) - screens and lesson flow. Works in the Android WebView (window.DC bridge)
 * and in any browser (for testing). No network use at all. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var view = $("#view");
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]; }); }
  function native() { return !!(window.DC && window.DC.ttsStatus); }
  function vib(ms) { try { if (window.DC && DC.vibrate) DC.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  /* ------------------------------------------------------------------ state */
  var DEF = { rate: 0.9, pitch: 1.1, twice: false, voice: true, sfx: true, big: false, left: false, level: 1, paper: false, reduced: false, lastBackup: 0, cap: true, photo: true };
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
    b.classList.toggle("nocap", s.cap === false && Voice.state() === "ready" && !!s.voice);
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
    document.body.classList.toggle("dark", top.name === "camera");
    document.querySelectorAll("#tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === (top.name === "gate" ? "grown" : top.name)); });
    try { localStorage.setItem("dc_last", JSON.stringify({ name: top.name, args: top.args, at: Date.now() })); } catch (e) { }
    view.scrollTop = 0;
    view.classList.remove("enter"); void view.offsetWidth; view.classList.add("enter");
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

  /* ------------------------------------------------------------------ BRAND: Pip the pencil buddy (original art) */
  function mascot(sz, mood) {
    var mouth = mood === "wow" ? '<ellipse cx="50" cy="70" rx="7" ry="8" fill="#2B2160"/>' :
      '<path d="M37 66 Q50 80 63 66" stroke="#2B2160" stroke-width="4.5" fill="none" stroke-linecap="round"/>';
    var arm = mood === "wave" ? '<g class="arm"><path d="M84 72 Q96 64 97 52" stroke="#F4A814" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="97" cy="48" r="6" fill="#FFC531" stroke="#F4A814" stroke-width="2.5"/></g>' : "";
    return '<svg class="mascot' + (mood ? " m-" + mood : "") + '" viewBox="0 0 104 112" width="' + sz + '" height="' + Math.round(sz * 1.08) + '" aria-hidden="true">' +
      '<path d="M50 4 L65 32 L35 32 Z" fill="#FFD9C7"/><path d="M50 4 L56 15 L44 15 Z" fill="#2B2160"/>' +
      '<rect x="32" y="30" width="36" height="9" rx="4" fill="#FF6B5B"/>' + arm +
      '<circle cx="50" cy="70" r="37" fill="#FFC531"/><circle cx="50" cy="70" r="37" fill="none" stroke="#F4A814" stroke-width="3"/>' +
      '<circle cx="37" cy="61" r="5.5" fill="#2B2160"/><circle cx="63" cy="61" r="5.5" fill="#2B2160"/>' +
      '<circle cx="38.8" cy="59.2" r="1.8" fill="#fff"/><circle cx="64.8" cy="59.2" r="1.8" fill="#fff"/>' +
      '<circle cx="27" cy="73" r="6" fill="#FF8A7A" opacity=".55"/><circle cx="73" cy="73" r="6" fill="#FF8A7A" opacity=".55"/>' + mouth + "</svg>";
  }
  var CAT_COLOR = { "Animals": "#FF9F43", "Nature": "#2EC4A0", "Space": "#6C5CE7", "Food": "#FF6B81", "Vehicles": "#4DA8FF", "Faces": "#FFC531", "Fun": "#A66CFF", "ABC 123": "#00B8D9", "Mine": "#FF6B5B" };
  var LEVEL_NAME = ["", "Easy", "Medium", "Tricky"];
  function catColor(c) { return CAT_COLOR[c] || "#8A6CFF"; }
  function starRow(n, of) { var s = ""; for (var i = 0; i < (of || 3); i++) s += '<i class="st' + (i < n ? " on" : "") + '">★</i>'; return '<span class="stars">' + s + "</span>"; }
  function totalStars() { return allLessons().reduce(function (s, l) { return s + (prog(l.id).stars || 0); }, 0); }
  function confetti() {
    if (S.settings.reduced) return;
    var cols = ["#FF6B5B", "#FFC531", "#2EC4A0", "#4DA8FF", "#A66CFF", "#FF9F43"], box = document.createElement("div");
    box.className = "confetti";
    for (var i = 0; i < 36; i++) {
      var p = document.createElement("i");
      p.style.left = (Math.random() * 100) + "%"; p.style.background = cols[i % cols.length];
      p.style.animationDelay = (Math.random() * 0.5) + "s"; p.style.animationDuration = (1.4 + Math.random()) + "s";
      p.style.transform = "rotate(" + Math.round(Math.random() * 360) + "deg)";
      box.appendChild(p);
    }
    document.body.appendChild(box); setTimeout(function () { box.remove(); }, 2800);
  }
  function topBar(title, extra) {
    return '<div class="top"><button class="icon" data-act="back" aria-label="Back">‹</button><div class="title">' + title + "</div>" + (extra || "") + "</div>";
  }
  function bubble(text, mood) {
    return '<div class="bubble">' + mascot(58, mood || "") + '<div class="say" id="say">' + esc(text) + "</div></div>";
  }

  /* ------------------------------------------------------------------ HOME */
  var homeF = { cat: "All", lvl: 0, q: "" };
  function lessonCard(l) {
    var p = prog(l.id);
    return '<button class="card" data-act="open" data-id="' + esc(l.id) + '" style="--cc:' + catColor(l.c) + '">' +
      '<div class="pic">' + svgOf(codesOf(l), "ref") + (p.completed ? '<span class="done-tag">✓</span>' : "") + "</div>" +
      '<div class="t">' + esc(l.em) + " " + esc(l.n) + (l.mine ? '<span class="tag">MINE</span>' : "") + "</div>" +
      '<div class="s">' + starRow(p.stars) + '<span class="lvl l' + l.l + '">' + LEVEL_NAME[l.l] + "</span></div></button>";
  }
  function continueLesson() {
    var all = allLessons(), best = null;
    all.forEach(function (l) { var p = prog(l.id); if (p.done > 0 && !p.completed && (!best || (p.last || 0) > (prog(best.id).last || 0))) best = l; });
    if (best) return { l: best, label: "Keep going!" };
    for (var i = 0; i < all.length; i++) if (!prog(all[i].id).completed) return { l: all[i], label: "Try this one!" };
    return null;
  }
  SCREENS.home = function () {
    var cats = ["All"].concat(CATEGORIES); if (S.customs.length) cats.push("Mine");
    var list = allLessons().filter(function (l) {
      return (homeF.cat === "All" || l.c === homeF.cat) && (!homeF.lvl || l.l === homeF.lvl) &&
        (!homeF.q || (l.n + " " + l.c).toLowerCase().indexOf(homeF.q.toLowerCase()) >= 0);
    });
    var doneN = allLessons().filter(function (l) { return prog(l.id).completed; }).length, cont = continueLesson();
    view.innerHTML =
      '<div class="brand">Dhanvanth <span>Drawing</span></div>' +
      '<div class="hello">' + mascot(70, "wave") + '<div><div class="hi">Hi, artist!</div><div class="sub">What shall we draw today?</div></div>' +
      '<div class="pill star-pill">★ ' + totalStars() + "</div></div>" +
      (cont && !homeF.q && homeF.cat === "All" ? '<button class="hero" data-act="open" data-id="' + esc(cont.l.id) + '" style="--cc:' + catColor(cont.l.c) + '">' +
        '<div class="hero-pic">' + svgOf(codesOf(cont.l), "ref") + '</div><div class="hero-txt"><div class="k">' + cont.label + '</div><div class="n">' + esc(cont.l.em) + " " + esc(cont.l.n) + '</div><div class="go-btn">▶ Let\'s draw</div></div></button>' : "") +
      '<div class="cats">' + cats.map(function (c) {
        var n = c === "All" ? allLessons().length : allLessons().filter(function (l) { return l.c === c; }).length;
        return '<button data-act="cat" data-c="' + esc(c) + '" class="cat' + (homeF.cat === c ? " on" : "") + '" style="--cc:' + catColor(c) + '"><span class="ce">' + (CAT_EMOJI[c] || "✨") + "</span><span>" + esc(c) + '</span><small>' + n + "</small></button>";
      }).join("") + "</div>" +
      '<div class="filters"><div class="search"><span>🔍</span><input type="search" id="q" placeholder="Find a picture" value="' + esc(homeF.q) + '"></div>' +
      '<div class="seg">' + [0, 1, 2, 3].map(function (v) { return '<button data-act="lvl" data-v="' + v + '" class="' + (homeF.lvl === v ? "on" : "") + '">' + (v ? LEVEL_NAME[v] : "All") + "</button>"; }).join("") + "</div></div>" +
      '<div class="grid">' + list.map(lessonCard).join("") + "</div>" +
      (list.length ? "" : '<div class="empty">' + mascot(90, "wow") + "<p>No pictures found. Try another word!</p></div>") +
      '<p class="center muted">📚 ' + doneN + " of " + allLessons().length + " pictures done</p>";
    var q = $("#q");
    q.addEventListener("input", function () { homeF.q = q.value; clearTimeout(q.t); q.t = setTimeout(function () { var pos = q.selectionStart; SCREENS.home(); var n = $("#q"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } }, 300); });
  };
  ACT.cat = function (d) { homeF.cat = d.c; SCREENS.home(); };
  ACT.lvl = function (d) { homeF.lvl = +d.v; SCREENS.home(); };
  ACT.open = function (d) { var l = lessonById(d.id); if (l) nav("intro", { id: l.id }); };
  function startStep(l) { var p = prog(l.id); return p.completed ? 0 : Math.min(p.done, l.s.length - 1); }

  /* ------------------------------------------------------------------ A: INTRO (materials + mode) */
  SCREENS.intro = function (a) {
    var l = lessonById(a.id); if (!l) return ACT.home();
    if (a.paper === undefined) a.paper = !!S.settings.paper;
    var p = prog(l.id);
    view.innerHTML = topBar(esc(l.em) + " " + esc(l.n)) +
      '<div class="intro" style="--cc:' + catColor(l.c) + '"><div class="intro-pic">' + svgOf(codesOf(l), "ref") + "</div>" +
      '<div class="meta"><span class="lvl l' + l.l + '">' + LEVEL_NAME[l.l] + "</span><span>" + l.s.length + " steps</span>" + starRow(p.stars) + "</div></div>" +
      bubble(a.paper ? "Get a paper and a pencil. Ready?" : "Let's draw " + l.n + " together!", "wave") +
      '<div class="modes"><button class="mode' + (a.paper ? "" : " on") + '" data-act="mode" data-p="0"><b>✋</b>On the screen</button>' +
      '<button class="mode' + (a.paper ? " on" : "") + '" data-act="mode" data-p="1"><b>📝</b>On paper</button></div>' +
      '<div class="stack"><button class="big primary" data-act="watchdemo">▶ Watch Pip draw it</button>' +
      '<button class="big soft" data-act="startdraw">' + (p.done && !p.completed ? "Keep going from step " + (startStep(l) + 1) : "Skip — start drawing") + "</button></div>";
    speak(a.paper ? "Get a paper and a pencil. Ready?" : "Let's draw " + l.n + " together!", { once: true });
  };
  ACT.mode = function (d) { var t = stack[stack.length - 1]; t.args.paper = d.p === "1"; SCREENS.intro(t.args); };
  ACT.watchdemo = function () { var t = stack[stack.length - 1]; nav("demo", { id: t.args.id, paper: t.args.paper }); };
  ACT.startdraw = function () { var t = stack[stack.length - 1], l = lessonById(t.args.id); L = null; nav("lesson", { id: l.id, i: startStep(l), paper: t.args.paper }); };

  /* ------------------------------------------------------------------ shared path animator */
  function animPaths(paths, pencil, slow, alive, cb) {
    var instant = S.settings.reduced || (window.DC && DC.isLowRam && DC.isLowRam());
    paths.forEach(function (p) {
      var len = 1; try { len = p.getTotalLength() || 1; } catch (e) { }
      p._len = len; p.style.strokeDasharray = len + " " + len; p.style.strokeDashoffset = instant ? 0 : len;
      p.classList.remove("filled"); if (instant) p.classList.add("filled");
    });
    if (instant || !paths.length) { if (pencil) pencil.setAttribute("x", -50); if (cb) setTimeout(cb, instant ? 400 : 0); return; }
    var idx = 0;
    (function nextPath() {
      if (!alive()) return;
      if (idx >= paths.length) { if (pencil) pencil.setAttribute("x", -50); if (cb) cb(); return; }
      var p = paths[idx], len = p._len, dur = Math.max(380, Math.min(1500, len * 7)) * (slow ? 2 : 1), t0 = null;
      function frame(ts) {
        if (!alive()) return;
        if (t0 === null) t0 = ts;
        var t = Math.min(1, (ts - t0) / dur), e = 0.5 - Math.cos(Math.PI * t) / 2;
        p.style.strokeDashoffset = len * (1 - e);
        try { var q = p.getPointAtLength(len * e); pencil.setAttribute("x", q.x - 3); pencil.setAttribute("y", q.y + 1); } catch (er) { }
        if (t < 1) { var r = requestAnimationFrame(frame); if (D) D.raf = r; }
        else { p.style.strokeDasharray = "none"; p.classList.add("filled"); idx++; setTimeout(nextPath, 140); }
      }
      requestAnimationFrame(frame);
    })();
  }

  /* ------------------------------------------------------------------ B: DEMO (whole picture, teacher voice) */
  SCREENS.demo = function (a) {
    var l = lessonById(a.id); if (!l) return ACT.home();
    D = { id: l.id, lesson: l, i: 0, token: 0, playing: true, raf: 0, paper: a.paper };
    view.innerHTML = topBar("👀 Watch Pip draw") +
      '<div class="progress"><i id="dbar"></i></div><div class="steplbl" id="dlbl"></div>' +
      '<div class="stage demo"><svg id="dSvg" viewBox="0 0 200 200"></svg></div>' + bubble(l.s[0][0]) +
      '<div class="ctl3"><button data-act="dreplay" aria-label="Replay"><b>⟲</b>Again</button><button id="dplay" class="primary" data-act="dplay"><b>⏸</b>Pause</button><button class="go" data-act="ddone"><b>✏️</b>My turn!</button></div>';
    demoStep();
  };
  function demoStep() {
    if (!D) return;
    var l = D.lesson, n = l.s.length, tok = ++D.token, my = D;
    if (!$("#dlbl")) return;
    $("#dlbl").textContent = "Step " + (D.i + 1) + " of " + n;
    $("#dbar").style.width = Math.round(D.i / n * 100) + "%";
    $("#dSvg").innerHTML = Shapes.svgPaths(codesOf(l, D.i - 1).slice(0, D.i ? undefined : 0), "done") + Shapes.svgPaths(l.s[D.i][1], "cur") +
      '<text id="dpencil" font-size="26" x="-50" y="-50">✏️</text>';
    var alive = function () { return D === my && D.token === tok && D.playing; }, a = 0;
    var go = function () {
      if (++a < 2 || !alive()) return;
      setTimeout(function () {
        if (!alive()) return;
        if (D.i >= n - 1) { $("#dbar").style.width = "100%"; D.playing = false; setPlay(); speak("All done! Now it's your turn!", { once: true }); return; }
        D.i++; demoStep();
      }, 700);
    };
    speak(l.s[D.i][0], { once: true }, go);
    animPaths(Array.prototype.slice.call(document.querySelectorAll("#dSvg path.cur")), $("#dpencil"), false, alive, go);
  }
  function setPlay() { var b = $("#dplay"); if (b) b.innerHTML = D && D.playing ? "<b>⏸</b>Pause" : "<b>▶</b>" + (D && D.i > 0 && D.i < D.lesson.s.length - 1 ? "Resume" : "Play"); }
  ACT.dplay = function () {
    if (!D) return;
    if (D.playing) { D.playing = false; D.token++; Voice.stop(); cancelAnimationFrame(D.raf); }
    else { if (D.i >= D.lesson.s.length - 1 && $("#dbar").style.width === "100%") D.i = 0; D.playing = true; demoStep(); }
    setPlay();
  };
  ACT.dreplay = function () { if (!D) return; Voice.stop(); D.i = 0; D.playing = true; setPlay(); demoStep(); };
  ACT.ddone = function () { if (!D) return; var l = D.lesson, paper = D.paper; L = null; nav("lesson", { id: l.id, i: startStep(l), paper: paper }, true); };

  /* ------------------------------------------------------------------ LESSON (drawing workspace) */
  var L = null; // live lesson state
  var D = null; // demo state
  var COLORS = ["#2B2160", "#FF6B5B", "#FF9F43", "#2EC4A0", "#4DA8FF", "#A66CFF"], SIZES = [3, 5, 8];
  var tool = { c: COLORS[0], w: 5, e: false };
  SCREENS.lesson = function (a) {
    var lesson = lessonById(a.id); if (!lesson) return ACT.home();
    if (!L || L.id !== a.id) {
      L = { id: a.id, lesson: lesson, i: a.i || 0, mode: "watch", tries: [], passed: {}, story: false, anim: 0, redo: [] };
      if (!S.ink[a.id]) { S.ink[a.id] = lesson.s.map(function () { return []; }); Store.get("ink:" + a.id, function (e, v) { if (v && v.length === lesson.s.length) { S.ink[a.id] = v; if (L && L.id === a.id && L.mode === "draw") drawInk(); } }); }
    }
    if (a.paper === undefined) a.paper = !!S.settings.paper;
    L.paper = a.paper;
    L.i = Math.max(0, Math.min(a.i || 0, lesson.s.length - 1)); a.i = L.i; L.redo = [];
    L.mode = a.mode || "watch";
    L.gentle = (L.tries[L.i] || 0) >= 2;
    var n = lesson.s.length, segs = "";
    for (var k = 0; k < n; k++) segs += '<i class="' + (k === L.i ? "now" : (k < prog(lesson.id).done || L.passed[k]) ? "ok" : "") + '"></i>';
    view.innerHTML = topBar(esc(lesson.em) + " " + esc(lesson.n), '<button class="icon" data-act="again" aria-label="Say again">🔊</button><button class="icon" data-act="more" aria-label="More">⋯</button>') +
      '<div class="segs">' + segs + '</div><div class="steplbl">Step ' + (L.i + 1) + " of " + n + (L.paper ? " · on paper 📝" : "") + "</div>" +
      bubble(lesson.s[L.i][0]) +
      '<div class="stage" id="stage"><svg id="stSvg" viewBox="0 0 200 200"></svg><canvas id="stCv"></canvas></div>' +
      '<div id="fb"></div><div id="tools"></div><div class="ctl" id="ctl"></div>' +
      '<div class="navrow"><button class="soft" data-act="prev"' + (L.i === 0 ? " disabled" : "") + '>‹ Back</button>' +
      '<button class="soft" data-act="next">' + (L.i === n - 1 ? "Finish 🏁" : "Next ›") + "</button></div>";
    fitStage(); setControls(L.mode, true);
    if (L.mode === "draw") enterDraw(); else enterWatch(!a.quiet);
  };
  function fitStage() { var st = $("#stage"); if (st && st.clientHeight < 20) st.style.height = st.clientWidth + "px"; }
  window.addEventListener("resize", function () { fitStage(); if (L && L.mode === "draw" && $("#stCv")) sizeCanvas(); });

  function stopLessonActivity() {
    Voice.stop(); clearInterval(speak.hl); document.body.classList.remove("drawing");
    if (L) { L.anim++; L.story = false; }
    if (D) { D.playing = false; D.token++; cancelAnimationFrame(D.raf); D = null; }
  }

  function enterWatch(autoSpeak) {
    L.mode = "watch";
    var lesson = L.lesson, svg = $("#stSvg"), cv = $("#stCv");
    cv.style.display = "none";
    var prev = L.i ? codesOf(lesson, L.i - 1) : [];
    svg.innerHTML = Shapes.svgPaths(prev, "done") + Shapes.svgPaths(lesson.s[L.i][1], "cur") + '<text id="pencil" font-size="26" x="-50" y="-50">✏️</text>';
    if (autoSpeak) speak(lesson.s[L.i][0]);
    animate(false);
  }
  function animate(slow, cb) {
    var token = ++L.anim;
    animPaths(Array.prototype.slice.call(document.querySelectorAll("#stSvg path.cur")), $("#pencil"), slow, function () { return L && token === L.anim; }, cb);
  }
  ACT.again = function () { if (!L) return; speak(L.lesson.s[L.i][0]); if (L.mode === "watch") animate(false); };
  ACT.slow = function () { speak(L.lesson.s[L.i][0], { slow: true }); animate(true); };
  ACT.watchagain = function () { $("#fb").innerHTML = ""; setControls("watch"); enterWatch(true); };
  ACT.myturn = function () { setControls("draw"); enterDraw(); speak("Your turn! Start at the green dot.", { once: true }); };
  function setControls(mode, noState) {
    if (!noState) { var top = stack[stack.length - 1]; top.args.mode = mode; }
    L.mode = mode;
    $("#ctl").className = "ctl" + (mode === "draw" ? " two" : ""); document.body.classList.toggle("drawing", mode === "draw");
    $("#ctl").innerHTML = mode === "draw" ?
      '<button data-act="watchagain"><b>👀</b>Watch</button><button class="go wide" data-act="check"><b>✅</b>Check my drawing</button>' :
      '<button data-act="slow"><b>🐢</b>Slow</button><button data-act="showme"><b>🔍</b>Show me</button>' +
      (L.paper ? '<button class="go wide" data-act="paperdone"><b>👍</b>I drew it!</button>' : '<button class="go wide" data-act="myturn"><b>✏️</b>My turn!</button>');
    renderTools();
  }
  function renderTools() {
    var t = $("#tools"); if (!t) return;
    if (L.mode !== "draw") { t.innerHTML = ""; return; }
    t.innerHTML = '<div class="tools">' + COLORS.map(function (c) { return '<button class="sw' + (!tool.e && tool.c === c ? " on" : "") + '" style="--sw:' + c + '" data-act="color" data-c="' + c + '" aria-label="colour"></button>'; }).join("") +
      '<span class="sep"></span>' + SIZES.map(function (w) { return '<button class="sz' + (tool.w === w ? " on" : "") + '" data-act="size" data-w="' + w + '" aria-label="size ' + w + '"><i style="width:' + (w * 2 + 4) + "px;height:" + (w * 2 + 4) + 'px"></i></button>'; }).join("") +
      "</div>" + '<div class="tools"><button class="tb' + (tool.e ? " on" : "") + '" data-act="eraser">🧽<span>Eraser</span></button><button class="tb" data-act="undo">↩️<span>Undo</span></button>' +
      '<button class="tb" data-act="redo"' + (L.redo.length ? "" : " disabled") + '>↪️<span>Redo</span></button><button class="tb" data-act="clearstep">🗑️<span>Clear</span></button></div>';
  }
  ACT.color = function (d) { tool.c = d.c; tool.e = false; renderTools(); };
  ACT.size = function (d) { tool.w = +d.w; renderTools(); };
  ACT.eraser = function () { tool.e = !tool.e; renderTools(); };
  ACT.prev = function () { if (L.i > 0) nav("lesson", { id: L.id, i: L.i - 1, paper: L.paper }, true); };
  ACT.next = function () {
    if (L.i < L.lesson.s.length - 1) nav("lesson", { id: L.id, i: L.i + 1, paper: L.paper }, true);
    else finishLesson();
  };
  ACT.paperdone = function () { stepPassed(true); };
  ACT.more = function () {
    modal('<h2 class="center">More</h2><div class="stack"><button class="big soft" data-act="story">▶️ Story mode (hands-free)</button>' +
      '<button class="big soft" data-act="sheet">🖨️ Printable worksheet</button><button class="big soft" data-act="mute">' + (S.settings.voice ? "🔇 Voice off" : "🔊 Voice on") + "</button>" +
      '<button class="big primary" data-act="close">Close</button></div>');
  };
  ACT.mute = function () { S.settings.voice = !S.settings.voice; saveSettings(); closeModal(); toast(S.settings.voice ? "🔊 Voice on" : "🔇 Voice off"); };

  ACT.showme = function () {
    var codes = L.lesson.s[L.i][1], b = Shapes.bbox(codes), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    var prev = L.i ? codesOf(L.lesson, L.i - 1) : [];
    var wrongT = "translate(" + (cx * 0.55 + 38) + " " + (cy * 0.55 + 52) + ") scale(.4) translate(" + (-cx) + " " + (-cy) + ")";
    modal('<h2 class="center">Which one is right?</h2><div class="cmp">' +
      '<div><svg viewBox="0 0 200 200">' + Shapes.svgPaths(prev, "done") + '<g transform="' + wrongT + '">' + Shapes.svgPaths(codes, "cur filled") + "</g></svg></div>" +
      '<div><svg viewBox="0 0 200 200">' + Shapes.svgPaths(prev, "done") + Shapes.svgPaths(codes, "cur filled") + "</svg></div></div>" +
      '<div class="row" style="margin-top:8px"><div class="center" style="flex:1;font-size:22px">🤔 Too tiny</div><div class="center" style="flex:1;font-size:22px">😊 Just right!</div></div>' +
      '<button class="big primary" style="width:100%;margin-top:12px" data-act="close">OK!</button>');
    speak("Not tiny like this. BIG, like this!", { once: true });
  };

  /* --- draw mode --- */
  var cur = null; // stroke in progress (points)
  function enterDraw() {
    L.mode = "draw";
    var lesson = L.lesson, svg = $("#stSvg"), cv = $("#stCv");
    cv.style.display = "block";
    var prev = L.i ? codesOf(lesson, L.i - 1) : [], codes = lesson.s[L.i][1], marks = "";
    codes.forEach(function (c) {
      var s = Shapes.start(c); if (!s) return;
      var m = Math.sqrt(s.dx * s.dx + s.dy * s.dy) || 1, ux = s.dx / m, uy = s.dy / m;
      marks += '<circle class="startdot" cx="' + s.x + '" cy="' + s.y + '" r="6"/>';
      if (!Shapes.parse(c).fill) marks += '<path d="M ' + (s.x + ux * 9) + " " + (s.y + uy * 9) + " l " + (ux * 9) + " " + (uy * 9) + '" stroke="#2EC4A0" stroke-width="3" stroke-linecap="round" marker-end="url(#arr)"/>';
    });
    svg.innerHTML = '<defs><marker id="arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#2EC4A0"/></marker></defs>' +
      Shapes.svgPaths(prev, "ghostold") + Shapes.svgPaths(codes, "ghost") + marks;
    sizeCanvas();
    bindCanvas(cv, function (pts) { stepInk().push({ p: pts, c: tool.c, w: tool.w, e: tool.e }); L.redo = []; persistInk(); renderTools(); }, drawInk);
  }
  function stepInk() { var a = S.ink[L.id]; if (!a[L.i]) a[L.i] = []; return a[L.i]; }
  function persistInk() { clearTimeout(persistInk.t); var id = L.id; persistInk.t = setTimeout(function () { Store.put("ink:" + id, S.ink[id]); }, 700); }
  function sizeCanvas() {
    var cv = $("#stCv"); if (!cv) return;
    var r = cv.getBoundingClientRect(), dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cv.width = Math.max(10, Math.round(r.width * dpr)); cv.height = Math.max(10, Math.round(r.height * dpr));
    drawInk();
  }
  /* strokes: plain point arrays (old format, maker) or {p, c, w, e} objects (colour, size, eraser) */
  function drawStrokes(g, strokes, k, color, width) {
    g.lineCap = "round"; g.lineJoin = "round";
    strokes.forEach(function (s) {
      var pts = Array.isArray(s) ? s : s.p, c = Array.isArray(s) ? color : (s.c || color), w = Array.isArray(s) ? width : (s.w || width);
      if (!pts || !pts.length) return;
      g.globalCompositeOperation = !Array.isArray(s) && s.e ? "destination-out" : "source-over";
      g.strokeStyle = c; g.fillStyle = c; g.lineWidth = (s.e ? w * 2.6 : w) * k;
      if (pts.length === 1) { g.beginPath(); g.arc(pts[0][0] * k, pts[0][1] * k, g.lineWidth / 2, 0, 6.3); g.fill(); return; }
      g.beginPath(); g.moveTo(pts[0][0] * k, pts[0][1] * k);
      for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * k, pts[i][1] * k);
      g.stroke();
    });
    g.globalCompositeOperation = "source-over";
  }
  function drawInk() {
    var cv = $("#stCv"); if (!cv || !L || !S.ink[L.id]) return;
    var g = cv.getContext("2d"), k = cv.width / 200;
    g.clearRect(0, 0, cv.width, cv.height);
    S.ink[L.id].forEach(function (st, i) { if (i < L.i) drawStrokes(g, st || [], k, "#2B2160", 4.5); });
    drawStrokes(g, stepInk(), k, "#2B2160", 4.5);
    if (cur) drawStrokes(g, [{ p: cur, c: tool.c, w: tool.w, e: tool.e }], k, tool.c, tool.w);
  }
  /* ink for the checker: drop eraser strokes and the points they rubbed out */
  function checkInk(list) {
    var er = list.filter(function (s) { return !Array.isArray(s) && s.e; }), out = [];
    list.forEach(function (s) {
      if (Array.isArray(s)) { out.push(s); return; }
      if (s.e) return;
      var pts = s.p;
      if (er.length) pts = pts.filter(function (q) { return !er.some(function (e) { var r = (e.w || 5) * 1.3 + 1; return e.p.some(function (z) { return Math.abs(z[0] - q[0]) < r && Math.abs(z[1] - q[1]) < r; }); }); });
      if (pts.length) out.push(pts);
    });
    return out;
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
      (evs.length ? evs : [e]).forEach(function (ev) { var p = pos(ev), l = cur[cur.length - 1]; if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) > 1.2) cur.push(p); });
      redraw(); e.preventDefault();
    };
    cv.onpointerup = cv.onpointercancel = function (e) {
      if (e.pointerId !== activeId) return;
      activeId = null;
      if (cur && cur.length) { var s = cur; cur = null; if (s.length > 3000) s = s.filter(function (_, i) { return i % 2 === 0; }); onStroke(s); }
      cur = null; redraw();
    };
  }
  ACT.undo = function () { var s = stepInk().pop(); if (s) L.redo.push(s); persistInk(); drawInk(); renderTools(); };
  ACT.redo = function () { var s = L.redo.pop(); if (s) stepInk().push(s); persistInk(); drawInk(); renderTools(); };
  ACT.clearstep = function () { S.ink[L.id][L.i] = []; L.redo = []; persistInk(); drawInk(); $("#fb").innerHTML = ""; renderTools(); };

  ACT.check = function () {
    var codes = L.lesson.s[L.i][1];
    var ev = Coach.evaluate(checkInk(stepInk()), codes, { level: S.settings.level, gentle: L.gentle });
    var msg = Coach.message(ev, L.lesson.s[L.i][0], L.gentle);
    if (ev.v === "PASS") { showFb(msg, true); stepPassed(false); return; }
    if (ev.v !== "EMPTY") L.tries[L.i] = (L.tries[L.i] || 0) + 1;
    prog(L.id).tries++;
    var t = L.tries[L.i] || 0;
    if (t >= 2 && !L.gentle) L.gentle = true;
    showFb(msg, false);
    speak(msg.praise + " " + msg.fix + " " + msg.invite, { once: true }, function () {
      if (t === 2) enterWatchTemp(true);
      if (t >= 4) helpSheet();
    });
  };
  function showFb(m, ok) {
    $("#fb").innerHTML = '<div class="fb' + (ok ? "" : " fix") + '">' + (ok ? "🎉 " : "💡 ") + esc(m.praise) + '<span class="big">' + esc(m.fix) + "</span>" + esc(m.invite) + "</div>";
  }
  function enterWatchTemp(slow) {
    var svg = $("#stSvg"), codes = L.lesson.s[L.i][1];
    svg.innerHTML = svg.innerHTML + Shapes.svgPaths(codes, "cur") + '<text id="pencil" font-size="26" x="-50" y="-50">✏️</text>';
    animate(slow, function () { setTimeout(function () { if (L && L.mode === "draw") enterDraw(); }, 600); });
  }
  function helpSheet() {
    modal('<div class="center">' + mascot(80, "wave") + '<h2>Need a little help?</h2></div><div class="stack">' +
      '<button class="big primary" data-act="helpwatch">👀 Show me again</button>' +
      '<button class="big go" data-act="helpskip">⭐ I did my best! Next step</button>' +
      '<button class="big soft" data-act="helpgrown">🧑 Ask a grown-up</button></div>');
    speak("Want me to show you again? Or go to the next step?", { once: true });
  }
  ACT.helpwatch = function () { closeModal(); ACT.watchagain(); };
  ACT.helpskip = function () { closeModal(); stepPassed(true); };
  ACT.helpgrown = function () {
    modal('<h2>For the grown-up</h2><p>Your child is working on: <b>' + esc(L.lesson.s[L.i][0]) + '</b></p><p>Try drawing the first line together with your finger on top of theirs, then let them finish. Praise one thing they did well.</p><button class="big primary" style="width:100%" data-act="close">OK</button>');
  };

  function stepPassed(quiet) {
    var p = prog(L.id); p.done = Math.max(p.done, L.i + 1); p.last = Date.now(); L.passed[L.i] = 1; saveProgress();
    chime(); vib(30);
    if (!quiet) starPop();
    var last = L.i === L.lesson.s.length - 1;
    speak((quiet ? "Great! " : "YES! You got a star! ") + (last ? "You finished the picture!" : "Next step!"), { once: true }, function () {
      if (!L || stack[stack.length - 1].name !== "lesson") return;
      if (last) finishLesson(); else nav("lesson", { id: L.id, i: L.i + 1, paper: L.paper }, true);
    });
  }

  /* --- story mode: hands-free narration --- */
  ACT.story = function () {
    closeModal();
    if (L.story) return stopStory();
    if (L.mode === "draw") setControls("watch");
    L.story = true; toast("▶️ Story mode. Tap ‹ to stop.");
    (function run() {
      if (!L || !L.story) return;
      enterWatch(false);
      var a = 0;
      var go = function () {
        if (++a < 2) return;
        setTimeout(function () {
          if (!L || !L.story) return;
          if (L.i >= L.lesson.s.length - 1) { L.story = false; speak(L.lesson.cheer, { once: true }); return; }
          L.i++; var top = stack[stack.length - 1]; top.args.i = L.i;
          top.args.quiet = true; SCREENS.lesson(top.args); delete top.args.quiet; L.story = true; run();
        }, 1600);
      };
      speak(L.lesson.s[L.i][0], { once: true }, go);
      animate(false, go);
    })();
  };
  function stopStory() { if (L) { L.story = false; L.anim++; } Voice.stop(); toast("⏹ Story stopped"); }

  /* --- worksheet: printable step-by-step SVG --- */
  ACT.sheet = function () {
    closeModal();
    var l = L.lesson, cols = 3, cell = 220, rows = Math.ceil(l.s.length / cols), W = cols * cell + 40, H = rows * (cell + 60) + 110;
    var out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" font-family="Arial,sans-serif">' +
      '<rect width="100%" height="100%" fill="#fff"/><text x="20" y="50" font-size="34" font-weight="bold" fill="#2B2160">' + esc(l.n) + ' - step by step</text>';
    l.s.forEach(function (s, i) {
      var x = 20 + (i % cols) * cell, y = 80 + Math.floor(i / cols) * (cell + 60);
      out += '<g transform="translate(' + x + " " + y + ')"><rect x="4" y="4" width="' + (cell - 8) + '" height="' + (cell - 8) + '" rx="14" fill="#FFFDF7" stroke="#ccd" />' +
        '<g transform="translate(14 14) scale(' + ((cell - 28) / 200) + ')">' +
        codesOf(l, i - 1).map(function (c) { var p = Shapes.parse(c); return '<path d="' + Shapes.d(p) + '" fill="' + (p.fill && i > 0 ? "#999" : "none") + '" stroke="#999" stroke-width="3" stroke-linecap="round"/>'; }).join("") +
        s[1].map(function (c) { var p = Shapes.parse(c); return '<path d="' + Shapes.d(p) + '" fill="' + (p.fill ? "#FF6B5B" : "none") + '" stroke="#FF6B5B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'; }).join("") +
        '</g><text x="10" y="' + (cell + 22) + '" font-size="17" fill="#2B2160">' + (i + 1) + ". " + esc(s[0]) + "</text></g>";
    });
    App.saveFile("Dhanvanth-Drawing-" + l.id + "-worksheet.svg", "image/svg+xml", out + "</svg>");
  };

  /* ------------------------------------------------------------------ FINISH (celebration) */
  function finishLesson() {
    var l = L.lesson, p = prog(l.id), tries = L.tries.reduce(function (a, b) { return a + (b || 0); }, 0);
    p.done = l.s.length; p.last = Date.now();
    var passed = Object.keys(L.passed).length, n = l.s.length;
    var stars = passed >= n ? (tries <= 1 ? 3 : tries <= n ? 2 : 1) : passed >= n / 2 ? 1 : 0;
    if (L.paper && passed >= n) stars = 3;
    var first = !p.completed;
    p.stars = Math.max(p.stars, stars); p.completed = Date.now(); saveProgress();
    if (hasInk(l.id)) saveDrawingToArt(l);
    nav("finish", { id: l.id, stars: stars, paper: L.paper, first: first }, true);
  }
  function hasInk(id) { return (S.ink[id] || []).some(function (s) { return s && s.length; }); }
  function inkCanvas(id, size) { // ink on a transparent canvas (eraser-safe), then flattened on white
    var c = document.createElement("canvas"); c.width = c.height = size;
    S.ink[id].forEach(function (st) { drawStrokes(c.getContext("2d"), st || [], size / 200, "#2B2160", 4.5); });
    var o = document.createElement("canvas"); o.width = o.height = size;
    var g = o.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.drawImage(c, 0, 0);
    return o;
  }
  function saveDrawingToArt(l) {
    try {
      var c = inkCanvas(l.id, 600);
      var put = function (blob) { if (blob) Store.addArt({ id: "d" + Date.now(), lessonId: l.id, kind: "drawing", ts: Date.now(), blob: blob, w: 600, h: 600 }, function (e) { if (e && e.message === "full") toast("Phone storage is full. Drawing not saved."); }); };
      if (c.toBlob) c.toBlob(put, "image/jpeg", 0.85); else put(Store.dataURLToBlob(c.toDataURL("image/jpeg", 0.85)));
    } catch (e) { }
  }
  SCREENS.finish = function (a) {
    var l = lessonById(a.id); if (!l) return ACT.home();
    var idx = allLessons().indexOf(l), nextL = allLessons()[idx + 1], ink = hasInk(l.id), st = a.stars || 0;
    var photoBtn = S.settings.photo !== false ? '<button class="big ' + (a.paper ? "primary" : "soft") + '" data-act="photointro" data-id="' + esc(l.id) + '">📸 ' + (a.paper ? "Show Pip my paper drawing" : "I drew on paper too") + "</button>" : "";
    view.innerHTML = '<div class="finish" style="--cc:' + catColor(l.c) + '">' + mascot(96, "wow") +
      '<h1>' + (st === 3 ? "Amazing!" : st === 2 ? "Great job!" : "Well done!") + "</h1>" +
      '<div class="bigstars">' + [0, 1, 2].map(function (i) { return '<i class="' + (i < st ? "on" : "") + '" style="animation-delay:' + (0.25 + i * 0.3) + 's">★</i>'; }).join("") + "</div>" +
      '<div class="say" id="say">' + esc(l.cheer) + "</div>" +
      (ink ? '<div class="cmp"><div><small>Pip\'s</small>' + svgOf(codesOf(l), "ref") + '</div><div><small>Mine</small><img id="mine" alt="my drawing"></div></div>' : '<div class="intro-pic solo">' + svgOf(codesOf(l), "ref") + "</div>") +
      '<div class="stack">' + photoBtn +
      (nextL ? '<button class="big go" data-act="open" data-id="' + esc(nextL.id) + '">Next: ' + esc(nextL.em) + " " + esc(nextL.n) + " ›</button>" : "") +
      '<div class="row"><button class="soft" data-act="redraw" data-id="' + esc(l.id) + '">🔁 Draw again</button><button class="soft" data-act="home">🏠 Home</button></div></div></div>';
    if (ink) { try { $("#mine").src = inkCanvas(l.id, 400).toDataURL("image/png"); } catch (e) { } }
    confetti(); chime();
    speak(l.cheer, { once: true });
  };
  ACT.redraw = function (d) { S.ink[d.id] = lessonById(d.id).s.map(function () { return []; }); Store.put("ink:" + d.id, S.ink[d.id]); L = null; nav("lesson", { id: d.id, i: 0 }, true); };

  /* ------------------------------------------------------------------ C/D/E: PHOTO FLOW */
  var P = null;
  function ensureP(a) {
    var l = lessonById(a.id); if (!l) return null;
    if (!P || P.id !== a.id) P = { id: a.id, lesson: l, url: null, res: null, answers: {}, confirmed: false, saved: false, stars: +a.stars || 0 };
    return P;
  }
  ACT.photointro = function (d) { nav("photoIntro", { id: d.id }); };
  ACT.photo = ACT.photointro;
  SCREENS.photoIntro = function (a) {
    if (!ensureP(a)) return ACT.home();
    P.res = null; P.confirmed = false;
    view.innerHTML = topBar("📸 Photo time") +
      '<div class="photo-hero"><div class="cam-ill">📷</div>' + mascot(74, "wave") + "</div>" +
      bubble("Show me your paper drawing!", "wave") +
      '<div class="note">Dhanvanth Drawing checks the <b>light</b>, the <b>focus</b> and <b>where your lines are</b>. It can\'t tell what you drew — <b>you decide!</b> The photo stays on this phone.</div>' +
      '<div class="stack"><button class="big primary" data-act="camera">📸 Take a photo</button><button class="big soft" data-act="gallery">🖼️ Choose from gallery</button>' +
      '<button class="big ghostbtn" data-act="photoskip">Not now</button></div>';
    speak("Show me your paper drawing!", { once: true });
  };
  ACT.camera = function () { var t = stack[stack.length - 1]; nav("camera", { id: t.args.id }); };
  ACT.photoskip = function () { P = null; stack = []; nav("home"); };
  SCREENS.camera = function (a) {
    if (!ensureP(a)) return ACT.home();
    var l = P.lesson;
    view.innerHTML = '<div class="camera"><div class="top"><button class="icon" data-act="back" aria-label="Close">✕</button><div class="title">Get ready</div></div>' +
      '<div class="frame"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i><div class="paper">' + svgOf(codesOf(l), "ghost") + "</div></div>" +
      '<ul class="tips"><li>☀️ Find good light</li><li>📄 Put the paper flat</li><li>🔲 Fill the photo with the paper</li><li>🤚 Hold still</li></ul>' +
      '<div class="shutter-row"><button class="round" data-act="gallery" aria-label="Gallery">🖼️</button><button class="shutter" data-act="shoot" aria-label="Open camera"></button><span class="round ph"></span></div>' +
      '<p class="muted center">Your phone\'s camera app will open.</p></div>';
    speak("Put the paper flat. Find good light.", { once: true });
  };
  ACT.shoot = function () { pick($("#filePhoto")); };
  ACT.gallery = function () { pick($("#fileGallery")); };
  function pick(inp) {
    if (!P) return;
    inp.value = "";
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f || !P) return;
      view.insertAdjacentHTML("beforeend", '<div class="wait" id="wait">' + mascot(70, "wow") + "<p>Looking at your photo…</p></div>");
      Store.compressImage(f, 720, 0.58, function (err, out) {
        var w = $("#wait"); if (w) w.remove();
        if (err || !out) { toast("I could not open that photo."); return; }
        var res; try { res = PhotoAI.analyze(out.canvas, P.lesson); } catch (e) { res = { ok: false, why: "error", steps: [] }; }
        try { if (window.DC && DC.clearTemp) DC.clearTemp(); } catch (e) { }
        if (P.url) try { URL.revokeObjectURL(P.url); } catch (e) { }
        P.url = URL.createObjectURL(out.blob); P.blob = out.blob; P.w = out.w; P.h = out.h; P.res = res; P.answers = {}; P.saved = false; P.confirmed = false;
        var topName = stack.length ? stack[stack.length - 1].name : "";
        if (topName === "photo") renderPreview(); else nav("photo", { id: P.id }, topName === "camera");
      });
    };
    inp.click();
  }
  SCREENS.photo = function (a) {
    if (!ensureP(a)) return ACT.home();
    if (!P.res) return nav("photoIntro", { id: a.id }, true);
    if (!P.confirmed) renderPreview(); else renderCompare();
  };
  /* E: preview — quality check only, nothing saved until the child says "use it" */
  function renderPreview() {
    var r = P.res, why = r.ok ? "" : r.why;
    var chip = function (ok, t) { return '<span class="qchip ' + (ok ? "ok" : "bad") + '">' + (ok ? "✓ " : "✗ ") + t + "</span>"; };
    var msg = r.ok ? "Nice photo! Shall we use it?" : PhotoAI.reshoot(r.why);
    view.innerHTML = topBar("📸 Your photo") +
      '<div class="preview"><img src="' + P.url + '" alt="your photo"></div>' +
      '<div class="qchips">' + chip(why !== "dark" && why !== "bright", "Light") + chip(why !== "blurry", "Focus") + chip(why !== "blank" && why !== "shadow" && why !== "error", "Lines found") + "</div>" +
      bubble(msg, r.ok ? "" : "wow") +
      '<div class="stack">' + (r.ok ? '<button class="big go" data-act="photouse">✅ Use this photo</button><button class="big soft" data-act="photoretake">📸 Take it again</button>'
        : '<button class="big primary" data-act="photoretake">📸 Take it again</button><button class="big soft" data-act="photouse">Use it anyway</button>') + "</div>";
    speak(msg, { once: true });
  }
  ACT.photoretake = function () { var id = P.id; P.res = null; nav("camera", { id: id }, true); };
  ACT.photouse = function () { P.confirmed = true; savePhoto(); renderCompare(); if (P.res.ok) speak("Look! The blue lines show Pip's picture. Is yours the same?", { once: true }); };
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
  var cmpMode = "overlay", fade = 0.7;
  function renderCompare() {
    var l = P.lesson, r = P.res, guides = "";
    if (r.ok && r.map) {
      var m = r.map;
      guides = '<svg viewBox="0 0 ' + P.w + " " + P.h + '" preserveAspectRatio="none" id="ovsvg" style="opacity:' + fade + '"><g transform="matrix(' + m.sx + " 0 0 " + m.sy + " " + m.tx + " " + m.ty + ')">' +
        Shapes.svgPaths(codesOf(l), "guide", ' stroke-width="' + (3 / ((m.sx + m.sy) / 2) * (P.w / 300)) + '"') + "</g></svg>";
    }
    var qs = l.q.map(function (q, i) {
      var cov = r.ok && r.steps ? r.steps[q[1]] : null, hint = cov === null || cov === undefined ? "" : (cov >= 0.55 ? "📍 Lines found in this part" : "📍 Few lines found here — have a look");
      var a = P.answers[i];
      return '<div class="q' + (a ? " ans" : "") + '"><div class="qt">' + esc(q[0]) + "</div>" + (hint ? '<div class="guess">' + hint + "</div>" : "") +
        '<div class="row"><button class="' + (a === "yes" ? "go" : "soft") + '" data-act="qyes" data-i="' + i + '">😊 Yes!</button><button class="' + (a === "almost" ? "primary" : "soft") + '" data-act="qalmost" data-i="' + i + '">🤔 Almost</button><button class="soft icon" data-act="qsay" data-i="' + i + '" aria-label="Say it">🔊</button></div></div>';
    }).join("");
    view.innerHTML = topBar("📸 " + esc(l.n)) +
      '<div class="say" id="say">' + (r.ok ? "Is yours the same?" : esc(PhotoAI.reshoot(r.why))) + "</div>" +
      '<div class="seg" style="margin-top:8px"><button data-act="cmode" data-m="overlay" class="' + (cmpMode === "overlay" ? "on" : "") + '">🔵 Blue lines</button><button data-act="cmode" data-m="side" class="' + (cmpMode === "side" ? "on" : "") + '">↔️ Side by side</button></div>' +
      (cmpMode === "overlay" && r.ok ?
        '<div class="ov"><img src="' + P.url + '" alt="your drawing">' + guides + '</div><label class="muted">Blue lines <input type="range" id="fade" min="0" max="1" step="0.05" value="' + fade + '"></label>' :
        '<div class="cmp"><div><small>Pip\'s</small>' + svgOf(codesOf(l), "ref") + '</div><div><small>Mine</small><img src="' + P.url + '" alt="your drawing"></div></div>') +
      qs + '<div class="stack"><button class="big go" data-act="qdone">🎉 All done!</button><button class="big soft" data-act="photoretake">📸 New photo</button></div>' +
      '<p class="muted center">The line finder only looks for pencil lines. You decide! 😊</p>';
    var fd = $("#fade"); if (fd) fd.addEventListener("input", function () { fade = +fd.value; var o = $("#ovsvg"); if (o) o.style.opacity = fade; });
  }
  ACT.cmode = function (d) { cmpMode = d.m; renderCompare(); };
  ACT.qsay = function (d) { speak(P.lesson.q[+d.i][0], { once: true }); };
  ACT.qyes = function (d) { P.answers[+d.i] = "yes"; renderCompare(); speak("Yes! Well done!", { once: true }); };
  ACT.qalmost = function (d) {
    var q = P.lesson.q[+d.i]; P.answers[+d.i] = "almost";
    speak("Let's draw that part again. You can do it!", { once: true }, function () { L = null; nav("lesson", { id: P.id, i: q[1], paper: true }); });
  };
  ACT.qdone = function () {
    var l = P.lesson, yes = 0;
    l.q.forEach(function (q, i) { if (P.answers[i] === "yes") yes++; });
    var line = yes === l.q.length ? l.cheer : yes ? "You did so many parts! " + l.cheer : "Great try! Every drawing makes you better!";
    confetti(); speak(line, { once: true });
    P = null; stack = []; nav("home");
  };

  /* ------------------------------------------------------------------ MY ART */
  var artUrls = [], artF = "all";
  SCREENS.art = function () {
    artUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { } }); artUrls = [];
    view.innerHTML = '<div class="pagehead"><h1>🖼️ My Art</h1><span class="pill" id="artn"></span></div>' +
      '<div class="seg">' + [["all", "All"], ["drawing", "✏️ Drawings"], ["photo", "📸 Photos"]].map(function (f) { return '<button data-act="artf" data-f="' + f[0] + '" class="' + (artF === f[0] ? "on" : "") + '">' + f[1] + "</button>"; }).join("") + "</div>" +
      "<div id='artgrid' class='artgrid'><p class='muted'>Loading…</p></div>";
    Store.allArt(function (e, list) {
      list = list || [];
      SCREENS.art.list = list;
      var shown = list.filter(function (r) { return artF === "all" || r.kind === artF; }), g = $("#artgrid");
      if (!g || !$("#artn")) return; // user already left My Art
      $("#artn").textContent = list.length + " pictures";
      if (!shown.length) { g.innerHTML = '<div class="empty">' + mascot(100, "wave") + "<p>Finish a lesson or take a photo.<br>Your art will live here! 🎨</p><button class='big primary' data-act='home'>Start drawing</button></div>"; return; }
      g.innerHTML = shown.map(function (r) {
        var u = Store.artUrl(r); if (u.indexOf("blob:") === 0) artUrls.push(u);
        var l = lessonById(r.lessonId);
        return '<button class="art" data-act="artview" data-id="' + esc(r.id) + '"><img loading="lazy" src="' + u + '" alt=""><span>' + (r.kind === "photo" ? "📸 " : "✏️ ") + esc(l ? l.n : "") + "</span></button>";
      }).join("");
    });
  };
  ACT.artf = function (d) { artF = d.f; SCREENS.art(); };
  ACT.artview = function (d) {
    var r = (SCREENS.art.list || []).filter(function (x) { return x.id === d.id; })[0]; if (!r) return;
    var u = Store.artUrl(r); if (u.indexOf("blob:") === 0) artUrls.push(u);
    var l = lessonById(r.lessonId);
    modal('<img src="' + u + '" class="viewer" alt=""><p class="center"><b>' + esc(l ? l.em + " " + l.n : "") + "</b><br><span class='muted'>" + new Date(r.ts).toLocaleString() + "</span></p>" +
      '<div class="row"><button class="soft" data-act="artsave" data-id="' + esc(r.id) + '">💾 Save to phone</button><button class="danger" data-act="artdel" data-id="' + esc(r.id) + '">🗑️ Delete</button></div>' +
      '<button class="big primary" style="width:100%;margin-top:8px" data-act="close">Close</button>');
  };
  ACT.artsave = function (d) {
    var r = (SCREENS.art.list || []).filter(function (x) { return x.id === d.id; })[0]; if (!r) return;
    var blob = r.blob || (r.data ? Store.dataURLToBlob(r.data) : null); if (!blob) return toast("Could not save.");
    App.saveFile("Dhanvanth-Drawing-" + (r.lessonId || "art") + "-" + r.id + ".jpg", "image/jpeg", blob, function (ok) { if (ok) toast("✅ Saved"); });
  };
  ACT.artdel = function (d, el) {
    if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = "Tap again to delete"; return; }
    Store.delArt(d.id, function () { closeModal(); toast("Deleted"); SCREENS.art(); });
  };

  /* ------------------------------------------------------------------ PROGRESS + ACHIEVEMENTS */
  function badges(art) {
    var all = allLessons(), done = all.filter(function (l) { return prog(l.id).completed; }).length;
    var stars = totalStars(), photos = art.filter(function (r) { return r.kind === "photo"; }).length;
    var catDone = function (c) { return LESSONS.filter(function (l) { return l.c === c; }).every(function (l) { return prog(l.id).completed; }); };
    var three = all.filter(function (l) { return prog(l.id).stars >= 3; }).length;
    return [
      { e: "🌱", t: "First picture", v: done, n: 1 }, { e: "🏅", t: "5 pictures", v: done, n: 5 }, { e: "🏆", t: "20 pictures", v: done, n: 20 },
      { e: "👑", t: "All 40 pictures", v: done, n: LESSONS.length }, { e: "⭐", t: "10 stars", v: stars, n: 10 }, { e: "🌟", t: "50 stars", v: stars, n: 50 },
      { e: "💯", t: "5 perfect pictures", v: three, n: 5 }, { e: "📸", t: "3 photos", v: photos, n: 3 },
      { e: "🐾", t: "All animals", v: catDone("Animals") ? 1 : 0, n: 1 }, { e: "🚀", t: "All space", v: catDone("Space") ? 1 : 0, n: 1 },
      { e: "✏️", t: "Made a lesson", v: S.customs.length, n: 1 }
    ].map(function (b) { b.on = b.v >= b.n; return b; });
  }
  SCREENS.progress = function () {
    var all = allLessons(), done = all.filter(function (l) { return prog(l.id).completed; }).length, stars = totalStars();
    var pct = Math.round(done / Math.max(1, all.length) * 100);
    view.innerHTML = '<div class="pagehead"><h1>🌈 My Progress</h1></div>' +
      '<div class="dash"><div class="ring" style="--p:' + pct + '"><b>' + done + "</b><span>of " + all.length + '</span></div><div class="dash-k"><div class="kpi"><b>★ ' + stars + "</b><span>stars</span></div>" +
      '<div class="kpi"><b>' + all.filter(function (l) { return prog(l.id).stars >= 3; }).length + "</b><span>perfect</span></div></div></div>" +
      "<h2>Picture worlds</h2><div class='worlds'>" + CATEGORIES.concat(S.customs.length ? ["Mine"] : []).map(function (c) {
        var ls = all.filter(function (l) { return l.c === c; }), d = ls.filter(function (l) { return prog(l.id).completed; }).length;
        return '<button class="world" data-act="gocat" data-c="' + esc(c) + '" style="--cc:' + catColor(c) + '"><span class="ce">' + (CAT_EMOJI[c] || "✨") + '</span><div><b>' + esc(c) + '</b><div class="bar"><i style="width:' + Math.round(d / Math.max(1, ls.length) * 100) + '%"></i></div></div><small>' + d + "/" + ls.length + "</small></button>";
      }).join("") + "</div><h2>Achievements</h2><div id='badges' class='badges'></div>";
    Store.allArt(function (e, list) {
      var el = $("#badges"); if (!el) return;
      el.innerHTML = badges(list || []).map(function (b) {
        return '<div class="badge' + (b.on ? " on" : "") + '"><b>' + b.e + "</b>" + esc(b.t) + (b.on ? "" : '<div class="bar"><i style="width:' + Math.round(Math.min(1, b.v / b.n) * 100) + '%"></i></div>') + "</div>";
      }).join("");
    });
  };
  ACT.gocat = function (d) { homeF.cat = d.c; homeF.q = ""; stack = []; nav("home"); };

  /* ------------------------------------------------------------------ GROWN-UPS GATE (number words) */
  var NUMW = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"], G = null;
  SCREENS.gate = function () {
    G = { code: [1 + Math.floor(Math.random() * 9), Math.floor(Math.random() * 10), 1 + Math.floor(Math.random() * 9)], typed: [] };
    renderGate();
  };
  function renderGate(bad) {
    view.innerHTML = '<div class="gate' + (bad ? " shake" : "") + '"><div class="lock">🔒</div><h1>Grown-ups only</h1><p>Tap these numbers in order:</p>' +
      '<div class="code">' + G.code.map(function (n) { return NUMW[n]; }).join(" · ") + "</div>" +
      '<div class="typed">' + [0, 1, 2].map(function (i) { return "<i>" + (G.typed[i] !== undefined ? "●" : "") + "</i>"; }).join("") + "</div>" +
      '<div class="keypad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "⌫"].map(function (k) { return k === "" ? "<span></span>" : '<button data-act="key" data-k="' + k + '">' + k + "</button>"; }).join("") + "</div></div>";
  }
  ACT.key = function (d) {
    if (!G) return;
    if (d.k === "⌫") { G.typed.pop(); return renderGate(); }
    G.typed.push(+d.k);
    if (G.typed.length < 3) return renderGate();
    if (G.typed.join() === G.code.join()) { gateUntil = Date.now() + 5 * 60 * 1000; G = null; nav("grown", {}, true); }
    else { SCREENS.gate(); renderGate(true); }
  };

  /* ------------------------------------------------------------------ GROWN-UPS */
  function sw(key, label, sub) {
    return '<div><label>' + label + (sub ? '<div class="sub">' + sub + "</div>" : "") + '</label><button class="switch' + (S.settings[key] ? " on" : "") + '" data-act="toggle" data-k="' + key + '" aria-label="' + esc(label) + '"></button></div>';
  }
  SCREENS.grown = function () {
    if (Date.now() > gateUntil) return nav("gate", {}, true);
    var s = S.settings, vs = Voice.state();
    var vline = vs === "ready" ? "✅ Voice works · " + esc(Voice.info()) : vs === "no-english" ? "⚠️ No offline English voice installed" : vs === "none" ? "⚠️ No speech engine. Words show on screen." : "⏳ Starting…";
    view.innerHTML = '<div class="pagehead"><h1>⚙️ Grown-ups</h1><button class="soft" data-act="lockgate">🔒 Lock</button></div>' +
      "<h2>🔊 Voice teacher</h2><div class='list'><div><label>" + vline + "</label></div>" +
      "<div class='row'><button class='primary' data-act='testvoice'>Test voice</button>" + (native() ? "<button class='soft' data-act='ttssettings'>Install / pick voice</button>" : "") + "</div>" +
      "<div><label>Speed<input type='range' id='rate' min='0.5' max='1.3' step='0.05' value='" + s.rate + "'></label></div>" +
      "<div><label>Pitch<input type='range' id='pitch' min='0.7' max='1.5' step='0.05' value='" + s.pitch + "'></label></div>" +
      sw("voice", "Voice on") + sw("cap", "Subtitles", "Show the words on screen (always on when there is no voice)") + sw("twice", "Say every sentence twice", "Helps children learning English") + sw("sfx", "Happy sounds") + "</div>" +
      "<h2>🧒 Child</h2><div class='list'>" +
      "<div><label>Age<div class='sub'>Younger children get a kinder checker</div></label><div class='row'><button class='" + (s.level === 1 ? "primary" : "soft") + "' data-act='level' data-v='1'>3–5</button><button class='" + (s.level === 2 ? "primary" : "soft") + "' data-act='level' data-v='2'>6–8</button></div></div>" +
      sw("paper", "Start in paper mode", "Child draws on paper, not on the screen") + sw("photo", "Offer photo check", "After a lesson, offer to photograph the paper drawing") +
      sw("left", "Left-handed layout") + sw("big", "Big buttons") + sw("reduced", "Less movement", "No drawing animation or confetti") + "</div>" +
      "<h2>📈 Progress</h2><div class='list'><div><label>" + allLessons().filter(function (l) { return prog(l.id).completed; }).length + " of " + allLessons().length + " pictures finished · ★ " + totalStars() + "</label><button class='soft' data-act='resetprog'>Reset</button></div></div>" +
      "<h2>✏️ Make lessons</h2><div class='list'><div><label>Draw your own lesson with your finger<div class='sub'>" + S.customs.length + " made</div></label><button class='primary' data-act='maker'>Open Maker</button></div></div>" +
      "<h2>💾 Backup</h2><div class='list'><div><label id='stor'>Checking storage…</label></div>" +
      "<div class='row'><button class='primary' data-act='export' data-photos='0'>Save backup</button><button class='soft' data-act='export' data-photos='1'>Backup + photos</button><button class='soft' data-act='import'>Restore</button></div>" +
      "<div><button class='soft' data-act='trim'>Delete oldest 50 pictures</button></div></div>" +
      "<h2>🩺 Phone check</h2><div class='list'><div class='row'><button class='primary' data-act='selftest'>Run phone check</button><button class='soft' data-act='audit'>Check lesson words</button></div><div id='report' class='mono' style='display:block'></div></div>" +
      "<h2>🔒 Privacy</h2><div class='note'>Dhanvanth Drawing has <b>no internet permission</b>. Drawings and photos stay on this phone. No ads, no tracking, no accounts. The photo check looks at light, focus and pencil lines only — it does not recognise what was drawn.</div>" +
      "<div class='list'><div><label>Erase everything<div class='sub'>Stars, photos, lessons you made</div></label><button class='danger' data-act='erase'>Erase</button></div></div>" +
      "<h2>ℹ️ About</h2><div class='list'><div><label>Dhanvanth Drawing<div class='sub'>Version " + esc(appVersion()) + " · " + allLessons().length + " lessons · works offline · no ads</div></label></div></div>" +
      "<p class='muted center'>Dhanvanth Drawing " + esc(appVersion()) + "</p>";
    ["rate", "pitch"].forEach(function (k) { var el = $("#" + k); el.addEventListener("change", function () { S.settings[k] = +el.value; saveSettings(); speak("Hello! Let's draw!", { once: true }); }); });
    Store.stats(function (st) {
      var el = $("#stor"); if (!el) return;
      el.innerHTML = (st.mode === "idb" ? "✅ Photo saving works" : "⚠️ Photo saving is temporary on this phone") + '<div class="sub">' + st.photos + " / " + st.cap + " pictures · " + kb(st.bytes) + " / " + kb(st.maxBytes) + (st.free > 0 ? " · " + kb(st.free) + " available" : "") + (st.localStorage ? " · progress/settings recovery copy available" : " · no local recovery copy") +
        (S.settings.lastBackup ? " · last backup " + new Date(S.settings.lastBackup).toLocaleDateString() : " · never backed up") + "</div>";
    });
  };
  ACT.lockgate = function () { gateUntil = 0; stack = []; nav("home"); };
  ACT.resetprog = function (d, el) {
    if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = "Tap again"; return; }
    S.progress = {}; saveProgress(); toast("Progress reset"); SCREENS.grown();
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
    try { if (window.DC && DC.clearTemp) DC.clearTemp(); } catch (er) { }
    Store.clearAll(function () { S.progress = {}; S.customs = []; S.ink = {}; S.settings = copy(DEF); applySettings(); toast("Everything erased"); stack = []; nav("home"); });
  };
  function appVersion() { try { if (window.DC && DC.appVersion) return DC.appVersion(); } catch (e) { } return "1.2.1"; }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  /* --- backup / restore --- */
  ACT["export"] = function (d) {
    var withPhotos = d.photos === "1";
    toast("Making backup…", 4000);
    var data = { app: "DhanvanthDrawing", format: 1, version: appVersion(), at: Date.now(), settings: S.settings, progress: S.progress, customs: S.customs, art: [] };
    var finish = function () {
      var json = JSON.stringify(data);
      App.saveFile("Dhanvanth-Drawing-backup-" + new Date().toISOString().slice(0, 10) + ".json", "application/json", json, function (ok) {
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
        var d; try { d = JSON.parse(fr.result); } catch (e) { return toast("That is not a Dhanvanth Drawing backup."); }
        if (!d || (d.app !== "DhanvanthDrawing" && d.app !== "DoodleCoach")) return toast("That is not a Dhanvanth Drawing backup."); // older DoodleCoach backups still restore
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
      (c.em === undefined || (typeof c.em === "string" && c.em.length <= 8 && !/[<>&"']/.test(c.em))) &&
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
          var sp = $("#splash"); if (sp) setTimeout(function () { sp.classList.add("out"); setTimeout(function () { sp.remove(); }, 450); }, 700);
          banner();
          Voice.init(function () { banner(); applySettings(); });
          setTimeout(function () { try { ShapeAI.fit(); } catch (er) { } }, 300);
        });
      });
    });
  });
})();
