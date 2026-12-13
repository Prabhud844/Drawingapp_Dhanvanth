/* DoodleCoach static content + local-classifier checks.
 * Run with: node tools/validate.js
 * This is not a substitute for Android device, camera, voice or photo-vision testing.
 */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var web = path.join(__dirname, "..", "app", "src", "main", "assets", "www");
["shapes.js", "lessons.js", "ai.js"].forEach(function (f) {
  vm.runInThisContext(fs.readFileSync(path.join(web, f), "utf8"), { filename: f });
});

var errors = [], steps = 0, questions = 0, shapeCodes = 0, ids = {};
var project = path.join(__dirname, "..");
var manifest = fs.readFileSync(path.join(project, "app", "src", "main", "AndroidManifest.xml"), "utf8");
var gradle = fs.readFileSync(path.join(project, "app", "build.gradle.kts"), "utf8");
if (/android\.permission\.INTERNET/.test(manifest)) errors.push("Manifest must not request INTERNET permission");
if (!/minSdk\s*=\s*26/.test(gradle)) errors.push("Expected minSdk 26");
if (!/targetSdk\s*=\s*36/.test(gradle)) errors.push("Expected targetSdk 36");
var required = { C: 3, E: 4, L: 4, P: 4, G: 6, T: 6, R: 4, Q: 6, B: 8, A: 5, S: 4, K: 4 };
var banned = ["refine", "subsequently", "therefore", "geometry", "precise", "attempt", "incorrect", "wrong", "fail", "should", "approximately", "don't", "dont"];
function audit(text, label) {
  String(text).split(/[.!?]+/).forEach(function (sentence) {
    var words = sentence.trim().split(/\s+/).filter(function (w) { return /[a-z0-9]/i.test(w); });
    if (words.length > 9) errors.push(label + ": " + words.length + " words");
    if (/\b(and|then|also|after that)\b/i.test(sentence)) errors.push(label + ": compound instruction");
  });
  banned.forEach(function (w) {
    if (new RegExp("\\b" + w.replace("'", "'?") + "\\b", "i").test(text)) errors.push(label + ': avoid "' + w + '"');
  });
}
function shapeCheck(code, label) {
  shapeCodes++;
  var p = Shapes.parse(code);
  if (p.k === "D") {
    if (!p.raw || p.raw.length < 4) errors.push(label + ": empty raw path");
    return;
  }
  if (!required[p.k] || p.n.length < required[p.k]) {
    errors.push(label + ": invalid shape grammar (" + code + ")");
    return;
  }
  if (p.n.some(function (v) { return !isFinite(v); })) errors.push(label + ": non-finite coordinate");
  if ((p.k === "P" || p.k === "G" || p.k === "T") && p.n.length % 2) errors.push(label + ": odd coordinate count");
}
if (!Array.isArray(LESSONS) || LESSONS.length !== 40) errors.push("Expected 40 built-in lessons; found " + (LESSONS || []).length);
LESSONS.forEach(function (lesson) {
  if (ids[lesson.id]) errors.push("Duplicate lesson id: " + lesson.id);
  ids[lesson.id] = true;
  if (!Array.isArray(lesson.s) || !lesson.s.length) errors.push(lesson.id + ": no steps");
  lesson.s.forEach(function (step, i) {
    steps++;
    if (!Array.isArray(step) || typeof step[0] !== "string" || !Array.isArray(step[1])) {
      errors.push(lesson.id + " step " + (i + 1) + ": invalid step data"); return;
    }
    audit(step[0], lesson.id + " step " + (i + 1));
    step[1].forEach(function (code) { shapeCheck(code, lesson.id + " step " + (i + 1)); });
  });
  (lesson.q || []).forEach(function (q, i) {
    questions++;
    audit(q[0], lesson.id + " question " + (i + 1));
    if (q[1] < 0 || q[1] >= lesson.s.length) errors.push(lesson.id + ": question links to missing step");
  });
});
var accuracy = ShapeAI.accuracy();
if (accuracy < 0.85) errors.push("Synthetic shape-classifier check below 85%: " + accuracy);
var examples = [
  { name: "circle", points: Array.from({ length: 61 }, function (_, i) { var a = i * Math.PI * 2 / 60; return [100 + 45 * Math.cos(a), 100 + 45 * Math.sin(a)]; }), want: "round" },
  { name: "line", points: [[30, 100], [60, 100], [90, 100], [120, 100], [150, 100]], want: "line" },
  { name: "triangle", points: [[100, 40], [150, 145], [50, 145], [100, 40]], want: "triangle" },
  { name: "box", points: [[50, 50], [150, 50], [150, 150], [50, 150], [50, 50]], want: "box" },
  { name: "star", points: Array.from({ length: 11 }, function (_, i) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 20 : 48; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; }), want: "star" }
];
examples.forEach(function (ex) {
  var got = ShapeAI.classify(ex.points);
  if (got.k !== ex.want || got.conf < 0.35) errors.push("Classifier example " + ex.name + " => " + got.k + " (" + got.conf + ")");
});
console.log("DoodleCoach content validation");
console.log("Lessons:", LESSONS.length, "| Steps:", steps, "| Photo questions:", questions, "| Shape codes:", shapeCodes);
console.log("Android config: minSdk 26 / targetSdk 36 / no INTERNET permission");
console.log("Synthetic prototype validation:", Math.round(accuracy * 100) + "% (not real-child field accuracy)");
if (errors.length) {
  console.error("FAILED:", errors.length, "issue(s)");
  errors.forEach(function (e) { console.error(" - " + e); });
  process.exitCode = 1;
} else {
  console.log("PASS: content structure, short kid-English, question links and classifier examples.");
  console.log("NOTE: Canvas/SVG photo vision, Android TTS, camera, IndexedDB persistence and APK compilation require device testing.");
}
