# Development Guide

* **Web layer** (`app/src/main/assets/www`): plain ES5 JavaScript, no frameworks, no network. Screens are functions in `SCREENS`, buttons use `data-act="<name>"` mapped to `ACT[name]`. Navigation: `nav(name, args, replace)`.
* **Native layer** (`MainActivity.kt`, `Bridge.kt`): WebView host via `WebViewAssetLoader` (https://appassets.androidplatform.net), network blocked, `window.DC` bridge (TTS, file save, `appVersion`, `clearTemp`), `window.DCApp` callbacks.
* **Content rules**: never remove lessons; keep 40 / 200 / 120 / 377 unless a new lesson is intentionally added. Sentences ≤ 9 words, one instruction each (`node tools/validate.js` enforces).
* **Before every commit**: `node tools/validate.js`, `node --check` on JS, `node tools/smoke.js --out <dir>` (headless Edge, 25 checks; add `--all-lessons` for all 40).
* **On an emulator**: install the debug APK, then `adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>` and `node tools/smoke.js --cdp http://127.0.0.1:9222 --out <dir>`; or run the full matrix `bash tools/emulator-matrix.sh <apk> <outdir>`.
* **Do not** add INTERNET/CAMERA/RECORD_AUDIO permissions, analytics, ads or cloud SDKs.
* **Git**: branch `main`, remote `origin` = GitHub. Never force-push. Keystores and `local.properties` are git-ignored.
