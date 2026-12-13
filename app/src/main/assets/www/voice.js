/* Voice: Android TextToSpeech through the DC bridge (Android WebView has NO speechSynthesis),
 * browser speechSynthesis as a fallback, and a subtitles-only mode when no English voice exists.
 * One sentence at a time, a callback when it ends (or when it should have ended), a watchdog so
 * a stuck engine never freezes the lesson.
 */
var Voice = (function () {
  var state = "init";            // init | ready | no-english | none
  var engine = "none";           // native | web | none
  var info = "";
  var opts = { rate: 0.9, pitch: 1.1, twice: false, on: true };
  var pending = {}, seq = 0, gen = 0, webVoice = null, listeners = [];

  function estMs(text, rate) { var w = String(text).split(/\s+/).length; return 900 + w * 430 / Math.max(0.4, rate); }

  function init(cb) {
    if (window.DC && DC.ttsStatus) {
      engine = "native";
      var tries = 0;
      (function poll() {
        var s = "init";
        try { var j = JSON.parse(DC.ttsStatus()); s = j.state; info = j.info || ""; } catch (e) { s = "none"; }
        if (s === "init" && tries++ < 30) return setTimeout(poll, 200);
        state = s === "init" ? "none" : s;
        cb && cb(state);
      })();
      return;
    }
    if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
      engine = "web";
      var n = 0;
      (function poll() {
        var vs = [];
        try { vs = speechSynthesis.getVoices() || []; } catch (e) { }
        var en = vs.filter(function (v) { return /^en/i.test(v.lang); });
        if (!en.length && n++ < 15) return setTimeout(poll, 200);
        if (en.length) {
          webVoice = en.filter(function (v) { return /en[-_]US/i.test(v.lang) && v.localService; })[0] ||
            en.filter(function (v) { return v.localService; })[0] || en[0];
          state = "ready"; info = en.length + " English voices (" + webVoice.name + ")";
        } else { state = vs.length ? "no-english" : "none"; info = vs.length + " voices, none English"; }
        cb && cb(state);
      })();
      return;
    }
    engine = "none"; state = "none"; info = "no speech engine"; cb && cb(state);
  }

  /* say(text, {slow}) -> calls done() when finished. Twice-mode repeats inside. */
  function say(text, o, done) {
    o = o || {}; done = done || function () { };
    stop(true);
    var g0 = gen;
    var times = opts.twice && !o.once ? 2 : 1;
    var rate = (o.slow ? 0.62 : 1) * opts.rate;
    (function next(i) {
      if (g0 !== gen) return;
      if (i >= times) return done();
      speakOnce(text, rate, function () { setTimeout(function () { next(i + 1); }, i + 1 < times ? 450 : 0); });
    })(0);
  }

  function speakOnce(text, rate, done) {
    var id = "u" + (++seq), finished = false, g = gen;
    var clean = String(text).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF\uFE0F]/g, "").trim();
    function end() { if (finished) return; finished = true; delete pending[id]; clearTimeout(wd); if (g === gen) done(); }
    pending[id] = end;
    var wd = setTimeout(end, estMs(clean, rate) * 2.2 + 2500); // watchdog: never wait forever
    emit("start", clean);
    if (!opts.on || state !== "ready" || !clean) { clearTimeout(wd); wd = setTimeout(end, estMs(clean, rate)); return; }
    try {
      if (engine === "native") {
        if (!DC.speak(clean, rate, opts.pitch, id)) { clearTimeout(wd); wd = setTimeout(end, estMs(clean, rate)); }
      } else if (engine === "web") {
        var u = new SpeechSynthesisUtterance(clean);
        if (webVoice) u.voice = webVoice;
        u.lang = webVoice ? webVoice.lang : "en-US"; u.rate = rate; u.pitch = opts.pitch;
        u.onend = end; u.onerror = end;
        speechSynthesis.speak(u);
      }
    } catch (e) { clearTimeout(wd); wd = setTimeout(end, estMs(clean, rate)); }
  }

  /* called by Android when an utterance ends */
  function onNativeDone(id) { var f = pending[id]; if (f) f(); }

  function stop(silent) {
    try { if (engine === "native") DC.stopSpeak(); else if (engine === "web") speechSynthesis.cancel(); } catch (e) { }
    gen++; pending = {};
    if (!silent) emit("stop");
  }
  function on(fn) { listeners.push(fn); }
  function emit(ev, x) { listeners.forEach(function (f) { try { f(ev, x); } catch (e) { } }); }
  function set(o) { for (var k in o) opts[k] = o[k]; }
  function openSettings() { try { if (window.DC && DC.openTtsSettings) DC.openTtsSettings(); } catch (e) { } }

  return {
    init: init, say: say, stop: stop, on: on, set: set, onNativeDone: onNativeDone, openSettings: openSettings,
    state: function () { return state; }, engine: function () { return engine; }, info: function () { return info; },
    opts: function () { return opts; }, estMs: estMs
  };
})();
