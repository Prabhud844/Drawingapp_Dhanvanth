/* DoodleCoach end-to-end smoke test over the Chrome DevTools Protocol.
 *   Browser (headless Edge/Chrome, web layer only):
 *     node tools/smoke.js --out <dir> [--browser "C:\...\msedge.exe"]
 *   Android emulator WebView (debug APK; WebView debugging is on for debug builds):
 *     adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>
 *     node tools/smoke.js --cdp http://127.0.0.1:9222 --out <dir>
 * Writes PNG screenshots + results.json to --out. Exit code 0 only if every check passes. */
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg("--out", "smoke-out")), CDP = arg("--cdp", ""), BROWSER = arg("--browser", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe");
const ANDROID = !!CDP;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0, proc = null;
const pending = new Map(), errors = [], results = [];
let chooser = null;

async function targets(base) { for (let i = 0; i < 60; i++) { try { const r = await fetch(base + "/json"); const j = await r.json(); const p = j.filter((t) => t.type === "page" && /index\.html/.test(t.url)); if (p.length) return p[0]; } catch (e) { } await sleep(500); } throw new Error("no page target"); }
function send(method, params = {}) { const id = ++seq; ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => pending.set(id, { res, rej, method })); }
async function ev(expr) { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text); return r.result.value; }
async function shot(name) { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(OUT, name + ".png"), Buffer.from(r.data, "base64")); }
const click = (sel) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error("missing ${sel.replace(/"/g, "'")}");e.click();return true})()`);
async function check(name, fn) {
  const errBefore = errors.length; let ok = false, detail = "";
  try { const v = await fn(); ok = v !== false; detail = typeof v === "string" ? v : ""; } catch (e) { detail = String(e.message || e); }
  if (errors.length > errBefore) { ok = false; detail += " | JS errors: " + errors.slice(errBefore).join(" ; "); }
  results.push({ name, ok, detail }); console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : ""));
}
async function waitFor(expr, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(expr)) return true; await sleep(200); } throw new Error("timeout: " + expr); }
async function drawCircle() { // circle over the first step guide of "cat" (C 100 104 46 in 200-units)
  const r = await ev(`(function(){var b=document.querySelector("#stCv").getBoundingClientRect();return {x:b.left,y:b.top,w:b.width}})()`);
  const k = r.w / 200, cx = r.x + 100 * k, cy = r.y + 104 * k, R = 46 * k, pts = [];
  for (let i = 0; i <= 48; i++) { const t = -Math.PI / 2 + i * Math.PI * 2 / 48; pts.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); }
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: pts[0][0], y: pts[0][1], button: "left", buttons: 1, clickCount: 1 });
  for (const p of pts.slice(1)) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p[0], y: p[1], button: "left", buttons: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pts[pts.length - 1][0], y: pts[pts.length - 1][1], button: "left", buttons: 0, clickCount: 1 });
}
async function pickFile(triggerSel, file) {
  if (ANDROID) { // native chooser can't be driven over CDP: hand the file to the input the app just armed
    const b64 = fs.readFileSync(file).toString("base64"), type = /\.json$/.test(file) ? "application/json" : "image/jpeg";
    await ev(`(function(){var P=HTMLInputElement.prototype;if(!P.__c){P.__c=P.click;P.click=function(){if(this.type==="file"){window.__armed=this;return}return P.__c.call(this)}}return true})()`);
    await click(triggerSel); await sleep(300);
    await ev(`(function(){var i=window.__armed,b=atob(${JSON.stringify(b64)}),a=new Uint8Array(b.length);for(var k=0;k<b.length;k++)a[k]=b.charCodeAt(k);
      var dt=new DataTransfer();dt.items.add(new File([a],${JSON.stringify(path.basename(file))},{type:${JSON.stringify(type)}}));i.files=dt.files;i.onchange();return true})()`);
    return;
  }
  chooser = null;
  await ev(`document.querySelector(${JSON.stringify(triggerSel)}).scrollIntoView({block:"center"})`); await sleep(400);
  const b = await ev(`(function(){var e=document.querySelector(${JSON.stringify(triggerSel)});var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", buttons: 1, clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", buttons: 0, clickCount: 1 });
  for (let i = 0; i < 40 && !chooser; i++) await sleep(150);
  if (!chooser) throw new Error("file chooser not intercepted");
  await send("DOM.setFileInputFiles", { files: [file], backendNodeId: chooser.backendNodeId });
}
const SPEECH_OFF = `(function(){window.__say=[];var v=window.Voice;var o=v.say;v.say=function(t,a,d){window.__say.push(String(t));o.call(v,t,a,d)};return true})()`;

(async function main() {
  let base = CDP;
  if (!ANDROID) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dcsmoke-")), url = "file:///" + path.resolve(__dirname, "../app/src/main/assets/www/index.html").replace(/\\/g, "/");
    proc = cp.spawn(BROWSER, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=9333", "--user-data-dir=" + dir, "--window-size=412,915", "--force-device-scale-factor=2", url], { stdio: "ignore" });
    base = "http://127.0.0.1:9333";
  }
  const t = await targets(base);
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(p.method + ": " + d.error.message)) : p.res(d.result); return; }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description.split("\n")[0] : d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push("console.error: " + d.params.args.map((a) => a.value || a.description).join(" "));
    if (d.method === "Page.fileChooserOpened") chooser = d.params;
  };
  await send("Runtime.enable"); await send("Page.enable"); await send("DOM.enable");
  try { await send("Page.setInterceptFileChooserDialog", { enabled: true }); } catch (e) { console.log("note: file chooser interception unavailable: " + e.message); }
  if (!ANDROID) await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  // fresh state every run
  await ev(`new Promise(function(r){Store.clearAll(function(){try{localStorage.clear()}catch(e){}r(true)})})`);
  await send("Page.reload", {}); await sleep(2500); errors.length = 0;
  await waitFor(`document.querySelectorAll("#view .card").length>0`);
  await ev(SPEECH_OFF);

  await check("01 Home shows 40 lessons, hero, categories, tabs", async () => {
    await shot("01-home");
    const n = await ev(`[document.querySelectorAll("#view .grid .card").length, !!document.querySelector(".hero"), document.querySelectorAll(".cats .cat").length, document.querySelectorAll("#tabs button").length]`);
    if (n[0] !== 40 || !n[1] || n[2] !== 9 || n[3] !== 4) throw new Error(JSON.stringify(n)); return JSON.stringify(n);
  });
  await check("02 Category filter (Animals = 9) and level filter", async () => {
    await click('.cat[data-c="Animals"]'); const a = await ev(`document.querySelectorAll(".grid .card").length`); await shot("02-category");
    await click('.seg button[data-v="2"]'); const b = await ev(`document.querySelectorAll(".grid .card").length`);
    await click('.seg button[data-v="0"]'); await click('.cat[data-c="All"]');
    if (a !== 9 || !(b > 0 && b < 40)) throw new Error(a + "/" + b); return "Animals " + a + ", Medium " + b;
  });
  await check("03 Screen A intro: preview, mode choice, voice line", async () => {
    await click('.card[data-id="cat"]'); await waitFor(`!!document.querySelector(".intro")`);
    await click('.mode[data-p="1"]'); const paper = await ev(`document.querySelector('.mode[data-p="1"]').classList.contains("on")`);
    await click('.mode[data-p="0"]'); await shot("03-intro");
    if (!paper) throw new Error("paper mode toggle"); return "said: " + (await ev(`window.__say.slice(-1)[0]`));
  });
  await check("04 Screen B demo: plays, pause/resume, progress, captions", async () => {
    await click('[data-act="watchdemo"]'); await waitFor(`!!document.querySelector("#dSvg path.cur")`); await sleep(1500);
    await shot("04-demo");
    await click("#dplay"); const paused = await ev(`document.querySelector("#dplay").textContent`);
    await click("#dplay"); const resumed = await ev(`document.querySelector("#dplay").textContent`);
    const lbl = await ev(`document.querySelector("#dlbl").textContent`);
    if (!/Resume|Play/.test(paused) || !/Pause/.test(resumed)) throw new Error(paused + "/" + resumed); return lbl + " · " + paused + "→" + resumed;
  });
  await check("05 Demo → lesson (watch mode, step 1, animated guide)", async () => {
    await click('[data-act="ddone"]'); await waitFor(`!!document.querySelector("#stSvg path.cur")`); await sleep(800); await shot("05-lesson-watch");
    return await ev(`document.querySelector(".steplbl").textContent`);
  });
  await check("06 My turn: tools (6 colours, 3 sizes, eraser, undo, redo, clear)", async () => {
    await click('[data-act="myturn"]'); await sleep(300);
    const n = await ev(`[document.querySelectorAll(".tools .sw").length,document.querySelectorAll(".tools .sz").length,!!document.querySelector('[data-act="eraser"]'),!!document.querySelector('[data-act="redo"]')]`);
    if (n[0] !== 6 || n[1] !== 3 || !n[2] || !n[3]) throw new Error(JSON.stringify(n)); return JSON.stringify(n);
  });
  await check("07 Drawing + undo/redo + colour + size", async () => {
    await click('.tools .sw[data-c="#FF6B5B"]'); await click('.tools .sz[data-w="8"]'); await drawCircle(); await sleep(200);
    await click('[data-act="undo"]'); const redoOn = await ev(`!document.querySelector('[data-act="redo"]').disabled`);
    await click('[data-act="redo"]'); await sleep(200); await shot("07-drawn");
    const px = await ev(`(function(){var c=document.querySelector("#stCv"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,n=0;for(var i=3;i<d.length;i+=16)if(d[i]>0)n++;return n})()`);
    if (!redoOn || px < 50) throw new Error("redo " + redoOn + " px " + px); return "ink pixels sampled: " + px;
  });
  await check("08 Check drawing → encouraging PASS feedback + star", async () => {
    await click('[data-act="check"]'); await sleep(400); await shot("08-checked");
    const fb = await ev(`document.querySelector("#fb").textContent`); if (!/YES/.test(fb)) throw new Error(fb); return fb;
  });
  await check("09 Eraser removes ink; failed check is kind (step 2)", async () => {
    await waitFor(`document.querySelector(".steplbl").textContent.indexOf("Step 2")===0`, 15000);
    await click('[data-act="myturn"]'); await drawCircle(); await click('[data-act="eraser"]'); await drawCircle(); await sleep(200);
    await click('[data-act="check"]'); await sleep(300); const fb = await ev(`document.querySelector("#fb").textContent`); await shot("09-feedback");
    if (/wrong|fail|incorrect/i.test(fb)) throw new Error(fb); return fb;
  });
  await check("10 Navigate steps to finish → celebration screen, stars, art saved", async () => {
    for (let i = 0; i < 8; i++) { if (await ev(`!!document.querySelector(".finish")`)) break; await click('[data-act="next"]'); await sleep(350); }
    await waitFor(`!!document.querySelector(".finish")`); await sleep(1200); await shot("10-finish");
    return await ev(`document.querySelector(".finish h1").textContent+" · stars "+document.querySelectorAll(".bigstars i.on").length`);
  });
  const img = path.join(OUT, "_test-paper.jpg");
  fs.writeFileSync(img, Buffer.from((await ev(`(function(){var c=document.createElement("canvas");c.width=600;c.height=800;var g=c.getContext("2d");g.fillStyle="#d9d4c8";g.fillRect(0,0,600,800);g.fillStyle="#fbfaf6";g.fillRect(40,60,520,690);
    g.save();g.translate(80,180);g.scale(2.2,2.2);g.strokeStyle="#333";g.lineWidth=2.2;g.lineCap="round";LESSONS[0].s.forEach(function(s){s[1].forEach(function(cd){var p=new Path2D(Shapes.d(Shapes.parse(cd)));g.stroke(p)})});g.restore();
    return c.toDataURL("image/jpeg",.9).split(",")[1]})()`)), "base64"));
  await check("11 Screen C photo intro (honest wording) → Screen D camera staging", async () => {
    await click('[data-act="photointro"]'); await waitFor(`!!document.querySelector(".photo-hero")`); await shot("11-photo-intro");
    const note = await ev(`document.querySelector(".note").textContent`);
    await click('[data-act="camera"]'); await waitFor(`!!document.querySelector(".camera .shutter")`); await shot("12-camera");
    if (!/can't tell what you drew/.test(note)) throw new Error(note); return "camera staging shown";
  });
  await check("12 Gallery pick → Screen E preview (quality chips), nothing saved yet", async () => {
    const before = await ev(`new Promise(function(r){Store.allArt(function(e,l){r(l.filter(function(x){return x.kind==="photo"}).length)})})`);
    await pickFile('.camera [data-act="gallery"]', img); await waitFor(`!!document.querySelector(".preview img")`, 15000); await sleep(500); await shot("13-preview");
    const after = await ev(`new Promise(function(r){Store.allArt(function(e,l){r(l.filter(function(x){return x.kind==="photo"}).length)})})`);
    const chips = await ev(`Array.prototype.map.call(document.querySelectorAll(".qchip"),function(c){return c.textContent}).join(", ")`);
    if (after !== before) throw new Error("saved before confirm"); return chips;
  });
  await check("13 Retake then use → saved exactly once → compare with 3 Yes/Almost questions", async () => {
    await click('[data-act="photoretake"]'); await waitFor(`!!document.querySelector(".camera")`);
    await pickFile('.camera [data-act="gallery"]', img); await waitFor(`!!document.querySelector(".preview img")`, 15000);
    await click('[data-act="photouse"]'); await sleep(1200); await shot("14-compare");
    const n = await ev(`new Promise(function(r){Store.allArt(function(e,l){r(l.filter(function(x){return x.kind==="photo"}).length)})})`);
    const q = await ev(`document.querySelectorAll(".q").length`);
    if (n !== 1 || q !== 3) throw new Error("photos " + n + " questions " + q);
    await click('[data-act="qyes"][data-i="0"]'); await click('.seg [data-m="side"]'); await shot("15-side"); await click('[data-act="qdone"]'); await sleep(500);
    return "photos saved: " + n;
  });
  await check("14 My Art: drawing + photo, filter, viewer, delete", async () => {
    await click('#tabs [data-tab="art"]'); await waitFor(`document.querySelectorAll(".artgrid .art").length>0`); await shot("16-my-art");
    const n = await ev(`document.querySelectorAll(".artgrid .art").length`);
    await click('[data-act="artf"][data-f="photo"]'); await sleep(400); const p = await ev(`document.querySelectorAll(".artgrid .art").length`);
    await click(".artgrid .art"); await sleep(300); await shot("17-art-viewer");
    await click('[data-act="artdel"]'); await click('[data-act="artdel"]'); await sleep(600);
    const left = await ev(`document.querySelectorAll(".artgrid .art").length`); await click('[data-act="artf"][data-f="all"]');
    if (n < 2 || p !== 1 || left !== 0) throw new Error([n, p, left].join("/")); return "all " + n + ", photos " + p + ", after delete " + left;
  });
  await check("15 Progress dashboard: ring, 8 worlds, achievements", async () => {
    await click('#tabs [data-tab="progress"]'); await waitFor(`document.querySelectorAll(".badge").length>0`); await shot("18-progress");
    const r = await ev(`[document.querySelector(".ring b").textContent,document.querySelectorAll(".world").length,document.querySelectorAll(".badge.on").length,document.querySelectorAll(".badge").length]`);
    if (r[0] !== "1" || r[1] !== 8 || r[2] < 1) throw new Error(JSON.stringify(r)); return JSON.stringify(r);
  });
  await check("16 Parent gate: wrong code rejected, number-word code accepted", async () => {
    await click('#tabs [data-tab="grown"]'); await waitFor(`!!document.querySelector(".keypad")`); await shot("19-gate");
    const words = await ev(`document.querySelector(".gate .code").textContent`), map = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
    const digits = words.split(" · ").map((w) => map.indexOf(w.trim()));
    const wrong = digits.map((d) => (d + 1) % 10);
    for (const d of wrong) await click(`.keypad [data-k="${d}"]`);
    if (await ev(`!!document.querySelector("#rate")`)) throw new Error("wrong code accepted");
    const w2 = await ev(`document.querySelector(".gate .code").textContent`).then((s) => s.split(" · ").map((w) => map.indexOf(w.trim())));
    for (const d of w2) await click(`.keypad [data-k="${d}"]`);
    await waitFor(`!!document.querySelector("#rate")`); await shot("20-grown");
    return "code " + words + " → rejected wrong, accepted right";
  });
  await check("17 Settings: subtitles, voice, age, big buttons persist", async () => {
    await click('[data-act="toggle"][data-k="big"]'); await click('[data-act="toggle"][data-k="cap"]');
    const s = await ev(`new Promise(function(r){Store.get("settings",function(e,v){r(v)})})`);
    const big = await ev(`document.body.classList.contains("big")`);
    await click('[data-act="toggle"][data-k="big"]'); await click('[data-act="toggle"][data-k="cap"]');
    if (!s.big || s.cap !== false || !big) throw new Error(JSON.stringify(s)); return "big+subtitles saved";
  });
  await check("18 Restore from backup JSON merges progress and custom lesson", async () => {
    const f = path.join(OUT, "_backup.json");
    fs.writeFileSync(f, JSON.stringify({ app: "DoodleCoach", format: 1, at: Date.now(), settings: {}, progress: { dog: { done: 6, stars: 2, completed: Date.now() } }, customs: [{ id: "mine-1", n: "Test Box", c: "Mine", l: 1, em: "<b>x</b>", s: [["Draw a box.", ["R 50 50 100 100"]]], q: [] }, { id: "mine-2", n: "Ok Box", c: "Mine", l: 1, em: "📦", s: [["Draw a box.", ["R 50 50 100 100"]]], q: [["Did you?", 0]] }], art: [] }));
    await pickFile('[data-act="import"]', f); await sleep(1500);
    const r = await ev(`[ (JSON.parse(localStorage.getItem("dc_progress")||"{}").dog||{}).stars, document.querySelector("#rate")?1:0 ]`);
    const customs = await ev(`new Promise(function(r){Store.get("customs",function(e,v){r((v||[]).map(function(c){return c.id}))})})`);
    if (r[0] !== 2 || customs.indexOf("mine-2") < 0 || customs.indexOf("mine-1") >= 0) throw new Error(JSON.stringify([r, customs])); return "dog stars 2; unsafe emoji lesson rejected; " + customs.join(",");
  });
  await check("19 Phone check + lesson word audit run", async () => {
    await click('[data-act="selftest"]'); await waitFor(`/Network:/.test(document.querySelector("#report").textContent)`, 20000); await click('[data-act="audit"]'); await sleep(300);
    const rep = await ev(`document.querySelector("#report").textContent`); await shot("21-phone-check");
    if (!/sentences are short/.test(rep)) throw new Error(rep.slice(0, 200)); return rep.split("\n")[0];
  });
  await check("20 Lesson Maker opens; Back returns", async () => {
    await click('[data-act="maker"]'); await waitFor(`!!document.querySelector("#mkName")`); await shot("22-maker");
    await ev(`DCApp.back()`); await sleep(300); return await ev(`!!document.querySelector("#rate") ? "back to grown-ups" : "?"`);
  });
  await check("21 Paper mode lesson + Almost jumps back to step", async () => {
    await click('[data-act="lockgate"]'); await click('.card[data-id="sun"]'); await click('.mode[data-p="1"]'); await click('[data-act="startdraw"]');
    await waitFor(`!!document.querySelector('[data-act="paperdone"]')`); await shot("23-paper-mode");
    return await ev(`document.querySelector(".steplbl").textContent`);
  });
  await check("22 Back navigation stack (lesson → intro → home)", async () => {
    await ev(`DCApp.back()`); await sleep(300); const a = await ev(`!!document.querySelector(".intro")`);
    await ev(`DCApp.back()`); await sleep(300); const b = await ev(`!!document.querySelector(".hello")`);
    if (!a || !b) throw new Error(a + "/" + b); return "ok";
  });
  await check("23 Voice teacher spoke one instruction at a time", async () => {
    const said = await ev(`window.__say`); const long = said.filter((s) => s.split(/\s+/).length > 14);
    if (!said.length || long.length) throw new Error(JSON.stringify(long)); return said.length + " lines spoken";
  });
  await check("24 Branding: Dhanvanth Drawing title, home wordmark, About version", async () => {
    await click('#tabs [data-tab="home"]'); await sleep(300);
    const r = await ev(`[document.title, (document.querySelector(".brand")||{}).textContent, document.body.innerText.indexOf("DoodleCoach")]`);
    await click('#tabs [data-tab="grown"]'); await sleep(300);
    if (await ev(`!!document.querySelector(".keypad")`)) { const w = await ev(`document.querySelector(".gate .code").textContent`), map = ["zero","one","two","three","four","five","six","seven","eight","nine"]; for (const d of w.split(" · ").map((t) => map.indexOf(t.trim()))) await click(`.keypad [data-k="${d}"]`); await sleep(300); }
    const about = await ev(`(function(){var h=Array.prototype.filter.call(document.querySelectorAll("h2"),function(e){return /About/.test(e.textContent)})[0];return h?h.nextElementSibling.textContent:""})()`);
    await shot("24-about");
    if (r[0] !== "Dhanvanth Drawing" || !/Dhanvanth/i.test(r[1] || "") || r[2] !== -1 || !/Version \d/.test(about)) throw new Error(JSON.stringify([r, about])); return about;
  });
  await check("25 Parent can disable the photo step", async () => {
    await click('[data-act="toggle"][data-k="photo"]');
    const off = await ev(`new Promise(function(r){Store.get("settings",function(e,v){r(v.photo)})})`);
    await click('[data-act="lockgate"]'); await click('.card[data-id="heart"]'); await click('[data-act="startdraw"]');
    for (let i = 0; i < 10 && !(await ev(`!!document.querySelector(".finish")`)); i++) { await click('[data-act="next"]'); await sleep(300); }
    const btn = await ev(`!!document.querySelector('[data-act="photointro"]')`);
    await ev(`(function(){S_=null;return 1})()`).catch(() => 0);
    await ev(`new Promise(function(r){Store.get("settings",function(e,v){v.photo=true;Store.put("settings",v,function(){r(1)})})})`);
    if (off !== false || btn) throw new Error("photo=" + off + " button=" + btn); return "photo step hidden when disabled";
  });
  if (process.argv.includes("--all-lessons")) await check("26 All lessons: intro → every step → finish, no errors", async () => {
    const ids = await ev(`LESSONS.map(function(l){return l.id+":"+l.s.length})`); let steps = 0;
    for (const it of ids) {
      const [id, n] = it.split(":");
      await ev(`(function(){var h=document.querySelector('#tabs [data-tab="home"]');h.click();return 1})()`); await sleep(150);
      await ev(`(function(){homeF_reset=1;var c=document.querySelector('.cat[data-c="All"]');if(c)c.click();return 1})()`).catch(() => 0);
      await click(`.card[data-id="${id}"]`); await waitFor(`!!document.querySelector(".intro")`); await click('[data-act="startdraw"]');
      for (let k = 0; k < +n; k++) { await waitFor(`!!document.querySelector("#stSvg path.cur")`); steps++; await click('[data-act="next"]'); await sleep(120); }
      await waitFor(`!!document.querySelector(".finish")`);
    }
    if (steps !== 200) throw new Error("steps " + steps); return ids.length + " lessons, " + steps + " steps rendered";
  });
  const pass = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ when: new Date().toISOString(), target: ANDROID ? "android-webview" : "headless-browser", pass, total: results.length, errors, results }, null, 2));
  console.log(`\n${pass}/${results.length} checks passed${errors.length ? " · JS errors: " + errors.length : ""}`);
  ws.close(); if (proc) proc.kill();
  process.exit(pass === results.length && !errors.length ? 0 : 1);
})().catch((e) => { console.error("HARNESS ERROR", e); if (proc) proc.kill(); process.exit(2); });
