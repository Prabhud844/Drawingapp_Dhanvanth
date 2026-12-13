// CDP evaluate helper for the DoodleCoach debug WebView (WebView debugging is
// enabled for debuggable builds in MainActivity.kt). Requires:
//   adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>
// Usage:
//   node automation/cdp-eval.js "<javascript expression>"
// Prints the evaluated value (JSON for objects). Exits non-zero on failure.
"use strict";
const http = require("http");

const ENDPOINT = process.env.CDP_ENDPOINT || "http://127.0.0.1:9222";

function getTargets() {
  return new Promise((resolve, reject) => {
    http
      .get(ENDPOINT + "/json", (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error("bad /json response: " + e.message));
          }
        });
      })
      .on("error", reject);
  });
}

async function main() {
  const expr = process.argv.slice(2).join(" ");
  if (!expr) {
    console.error("usage: node automation/cdp-eval.js <expr>");
    process.exit(2);
  }
  const targets = await getTargets();
  const page = (targets || []).find((t) => t.type === "page" && t.webSocketDebuggerUrl);
  if (!page) {
    console.error("no page target found");
    process.exit(3);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let nextId = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = (e) => reject(new Error("ws error"));
  });
  const send = (method, params) =>
    new Promise((resolve) => {
      const id = ++nextId;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const reply = await send("Runtime.evaluate", {
    expression: expr,
    returnByValue: true,
    awaitPromise: true,
    timeout: 15000,
  });
  ws.close();
  const r = reply.result || {};
  if (r.exceptionDetails) {
    console.error("EXCEPTION: " + JSON.stringify(r.exceptionDetails, null, 2));
    process.exit(1);
  }
  const v = r.result ? r.result.value : undefined;
  console.log(typeof v === "string" ? v : JSON.stringify(v, null, 2));
}

main().catch((e) => {
  console.error(String(e && e.message ? e.message : e));
  process.exit(1);
});
