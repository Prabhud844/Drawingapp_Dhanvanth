# DoodleCoach — Error Audit Report

- **Project:** `E:\Project\DoodleCoach-Android-Project-v1.1.0\DoodleCoach`
- **Version audited:** 1.1.0 (`versionCode 2`, `applicationId com.doodlecoach.app`)
- **Date:** 2026-12-13
- **Scope:** Environment, sources, tooling/LSP, Android SDK/Gradle, build validation, camera/voice design.
- **Excluded from inspection:** `_baseline_original`, `.gradle`, `build`.
- **Mode:** Audit only. No application source was modified, no feature removed, no baseline touched.

---

## 1. Overall Health

**Status: HEALTHY. The project compiles, packages and validates.** No critical (build-breaking) or runtime-fatal source errors were found.

| Item | Result |
|---|---|
| JS syntax (`node --check`, 8 files) | PASS |
| Data/logic validation (`tools/validate.js`) | PASS — 40 lessons, 200 steps, 120 photo questions, 377 shape codes |
| Gradle `assembleDebug` | PASS — APK produced (2,747,923 B) |
| `lintDebug` | **0 errors, 8 warnings** |
| JS LSP diagnostics (8 files) | **0 diagnostics** |
| Kotlin/Gradle-KTS/XML LSP | No server installed (coverage gap, not a code error) |
| Camera/voice design doc | Present, coherent, offline-first; proposal only |

The codebase is internally consistent: cross-file API surfaces (`Store`, `Shapes`, `Voice`, `ShapeAI`, `CATEGORIES`) all resolve, and the Android manifest/config match the JS expectations (no INTERNET permission, minSdk 26 / targetSdk 36).

---

## 2. Critical Issues

**None.** No build-blocking or crash-on-launch defect was confirmed.

Evidence that clears the usual critical categories:
- `assembleDebug` completed successfully and produced `app\build\outputs\apk\debug\app-debug.apk`.
- `classes.dex` + `classes2.dex` + `classes3.dex` present; `AndroidManifest.xml` present; all 8 `assets/www/*` files packaged **uncompressed** (Length == CompressedLength), confirming `noCompress += listOf("js","css","html")` works.
- No `INTERNET` permission is declared (intentional, offline design).

> Note: `BUILD_STATUS.txt` is **stale** and contradicts reality — it claims "Android SDK … NOT INSTALLED", "Gradle/Kotlin Android build: NOT RUN", "APK generated: NO". This is documentation drift, not a code fault (see §4).

---

## 3. Major Issues

**None confirmed.** No functional breakage was found in the JS core, the WebView host, or the bridge.

Items reviewed and cleared (kept out of the defect list on purpose):
- `Shapes.bbox([c])` at `ai.js:175` and `Shapes.bbox(allCodes)` at `ai.js:333` — correct usage (bbox takes an array of shape codes).
- `Shapes.parse().n` array length/indices used by `ShapeAI.expected` (`p.n[3]`, `p.n[2]`, `p.n.length === 6`) — valid.
- `Shapes.measurer()` depends on DOM, but `tools/validate.js` never calls it; `ShapeAI` trains on JS-generated `proto()` points, so the 100% synthetic figure is legitimate (not a hidden test-only shim).
- `Shapes.sample()`/`length()` fail soft (empty array / `0`) outside a DOM — does not throw.
- `androidx.webkit:webkit:1.14.0` is present and used for `WebViewAssetLoader` (offline https origin).

---

## 4. Minor Issues

### 4.1 Stale `BUILD_STATUS.txt`
- **File:** `BUILD_STATUS.txt`
- **Evidence:** Claims "Android SDK in generation workspace: NOT INSTALLED", "Gradle/Kotlin Android build: NOT RUN", "APK generated: NO". Actual build now succeeds and emits an APK.
- **Impact:** Misleads anyone reading status; contradicts verified build.
- **Fix:** Regenerate/update to reflect SDK present and APK built (or delete and rely on build output).

### 4.2 `parse().closed` is `false` for `T`
- **File:** `app\src\main\assets\www\shapes.js` (`CLOSED = { C, E, G, R, S, K }` omits `T`), consumed at `ai.js:202`.
- **Evidence:** `d()` renders `T` as a closed polygon, but `parse()` reports `closed:false` for `T`.
- **Impact:** Only affects the single-shape closed-shape heuristic in `Coach.evaluate` (`ai.js:202`); low severity.
- **Fix:** Add `T` to `CLOSED` (or document why `T` is intentionally open in the parser).

### 4.3 `voice.js` `stop(silent)` ignores its parameter
- **File:** `app\src\main\assets\www\voice.js`
- **Evidence:** `stop(silent)` increments `gen` and clears timers but never branches on `silent`.
- **Impact:** No functional bug observed; misleading signature only.
- **Fix:** Either honor `silent` or drop the parameter and update call sites.

### 4.4 `Bridge.Pending.bytes` tracked but unused for final verification
- **File:** `app\src\main\java\com\doodlecoach\app\Bridge.kt` (chunked save, 32 MB cap)
- **Evidence:** Byte count is accumulated but the finished file's size is not verified against it.
- **Impact:** A truncated/partial write would not be detected at the bridge layer.
- **Fix:** Compare final `File.length()` to accumulated `bytes` and report mismatch to JS if they differ.

### 4.5 Stale camera URI edge case
- **File:** `app\src\main\java\com\doodlecoach\app\MainActivity.kt` (`cameraFile`/`cameraUri` never cleared)
- **Evidence:** Fields persist across picker invocations; not reset after handling.
- **Impact:** Possible stale-URI behavior if a camera flow is cancelled/re-entered.
- **Fix:** Null out `cameraFile`/`cameraUri` after the result is consumed.

### 4.6 Dead code in validator
- **File:** `tools\validate.js:67`
- **Evidence:** `function path(points) { return points; }` is defined but never meaningfully used (not a DOM shim).
- **Impact:** Cosmetic only.
- **Fix:** Remove the dead helper.

### 4.7 Lint warnings (8, non-blocking)
Captured verbatim from `app\build\reports\lint-results-debug.txt`:

1. `gradle\wrapper\gradle-wrapper.properties:3` — Gradle `8.14.3` newer `8.14.9` available `[AndroidGradlePluginVersion]`
2. `app\build.gradle.kts:51` — `androidx.core:core-ktx` `1.16.0` → `1.19.1` `[GradleDependency]`
3. `app\build.gradle.kts:52` — `androidx.activity:activity-ktx` `1.10.1` → `1.13.0` `[GradleDependency]`
4. `app\build.gradle.kts:53` — `androidx.webkit:webkit` `1.14.0` → `1.18.0` `[GradleDependency]`
5. `app\src\main\AndroidManifest.xml:21` — `android:allowBackup` deprecated on API 31+; add `android:dataExtractionRules` `[DataExtractionRules]`
6. `app\src\main\res\mipmap-anydpi-v26` — unnecessary `-v26` qualifier (minSdk 26) `[ObsoleteSdkInt]`
7. `app\src\main\res\values\colors.xml:4` — `R.color.ink` appears unused `[UnusedResources]`
8. `app\src\main\java\com\doodlecoach\app\Bridge.kt:135` — prefer `StorageManager#getAllocatableBytes`/`allocateBytes` over `usableSpace` `[UsableSpace]`

**Impact:** None block the build; all are optional quality upgrades.
**Fix:** Bump deps/Gradle when convenient; add `dataExtractionRules`; move `mipmap-anydpi-v26` → `mipmap-anydpi`; remove/justify `ink`; consider `UsableSpace` API for the free-space check.

### 4.8 Kotlin compiler deprecation warnings
- **File:** `app\src\main\java\com\doodlecoach\app\Bridge.kt:50:55` and `50:75` — `Locale(String, String)` constructor deprecated.
- **File:** `app\src\main\java\com\doodlecoach\app\MainActivity.kt:74:54` — `Bundle.get(p0: String!): Any?` deprecated.
- **Impact:** Warnings only; builds and runs.
- **Fix:** Use `Locale.Builder()`/`Locale.forLanguageTag("en-IN")`; use `bundle.get("data")` typed accessor (`getParcelable`/`getSerializable` with API guard).

### 4.9 Tooling deprecation (not app code)
- `[DEP0190]` Node deprecation warning emitted by the LSP harness (`shell:true` to resolve `.cmd`). Tooling-only, does not affect the app.

---

## 5. Missing Dependencies

**Application dependencies:** none missing. All declared modules resolve and the APK links successfully:
- `androidx.core:core-ktx:1.16.0`, `androidx.activity:activity-ktx:1.10.1`, `androidx.webkit:webkit:1.14.0`.

**Tooling/LSP dependencies missing (diagnostic coverage gaps, not app faults):**

| Tool | Status | Evidence |
|---|---|---|
| `typescript-language-server` | FOUND (6.1.0) | npm global |
| `kotlin-language-server` / `kotlin-lsp` | NOT FOUND | PATH search empty |
| `lemminx` / `xml-language-server` / `vscode-xml` | NOT FOUND | PATH search empty |
| `gradle-language-server` | NOT FOUND | PATH search empty |
| `jdtls` | NOT FOUND | PATH search empty |
| `clangd` | NOT FOUND | PATH search empty |

`opencode.json` only sets `"lsp": true` with no explicit server definitions; `%USERPROFILE%\AppData\Local\opencode` cache is empty (no auto-downloads).

---

## 6. LSP Status by Language

| Language | Files | Server | Result |
|---|---|---|---|
| JavaScript | `app.js`, `ai.js`, `lessons.js`, `shapes.js`, `store.js`, `voice.js`, `tools/validate.js`, `tools/export-lesson-catalog.js` | `typescript-language-server 6.1.0` | **Server started (`INIT_OK`), 0 diagnostics on all 8 files** |
| Kotlin | `MainActivity.kt`, `Bridge.kt` | none installed | **Not LSP-analyzed** — manual review only |
| Gradle Kotlin DSL | `build.gradle.kts`, `settings.gradle.kts`, `app\build.gradle.kts` | none installed | **Not LSP-analyzed** — manual review only |
| XML | `AndroidManifest.xml`, `res\**\*.xml` | none installed | **Not LSP-analyzed** — manual review only |

**Coverage note:** The JS LSP run used a raw stdio client (`initialize` → `didOpen` → collect `publishDiagnostics`). Kotlin/KTS/XML had no server to launch, so those languages were validated only by the successful Gradle build, `lintDebug`, and manual reading. This is a tooling gap, not evidence of cleanliness.

---

## 7. Android SDK / Gradle Status

- **`ANDROID_HOME` / `ANDROID_SDK_ROOT`:** NULL in the current process; set only at **User** level to `E:\Android\Sdk`; Machine level empty; no `local.properties`. Build works when the env vars are set inline:
  `$env:ANDROID_HOME="E:\Android\Sdk"; $env:ANDROID_SDK_ROOT="E:\Android\Sdk"`.
- **SDK contents:** build-tools `36.0.0` and (auto-installed) `35.0.0`; platforms `android-36`; `platform-tools`; `cmdline-tools\latest`; licenses accepted.
- **Build toolchain:** Gradle `8.14.3` (wrapper), AGP `8.11.1`, Kotlin `2.1.21`, Java 17 target (JDK 21 Temurin).
- **`ADB` on PATH:** resolves to `E:\Project\Tools\Android\platform-tools\adb.exe` (v1.0.41, build 37.0.3), **not** the SDK's platform-tools — harmless for building, note for device automation.
- **Build warnings:**
  - `SDK XML version 4 encountered … tooling only understands up to 3` — Android Studio vs cmdline-tools version skew; benign.
  - AGP auto-installed Build-Tools `35.0.0` on first build (license auto-accepted).
  - Gradle 9.0 deprecation notice (problems report: `build\reports\problems\problems-report.html`).

---

## 8. Build / Validation Results

**JavaScript**
- `node --check` PASS on all 8 files.
- `node tools/validate.js` PASS:
  - `Lessons: 40 | Steps: 200 | Photo questions: 120 | Shape codes: 377`
  - `Android config: minSdk 26 / targetSdk 36 / no INTERNET permission`
  - `Synthetic prototype validation: 100% (not real-child field accuracy)`

**Gradle**
- `.\gradlew.bat assembleDebug --console=plain` → **SUCCESS**.
- Artifact: `app\build\outputs\apk\debug\app-debug.apk`, **2,747,923 bytes** (12/13/2026 12:55:24 AM), plus `output-metadata.json`.
- APK contents verified: `classes.dex` (6,814,752 B), `classes2.dex`, `classes3.dex`, `AndroidManifest.xml` (6,772 B), and all 8 `assets/www/*` files stored uncompressed (`ai.js` 25,735; `app.js` 63,037; `index.html` 1,314; `lessons.js` 24,108; `shapes.js` 7,691; `store.js` 12,336; `styles.css` 8,605; `voice.js` 4,662).

**Lint**
- `lintDebug` → **0 errors, 8 warnings** (see §4.7). Reports: `app\build\reports\lint-results-debug.{txt,html,xml}`.

**Cross-file API checks** — all PASS (`Store`, `Shapes`, `Voice`, `ShapeAI`, `CATEGORIES`/`CAT_EMOJI`).

---

## 9. Camera / Voice Design Issues

`CAMERA_AND_VOICE_FEATURE_DESIGN.md` (603 lines) is a coherent, offline-first **proposal**; it changes no source. Findings:

- **Design/implementation gap is expected and documented.** §2 explicitly lists missing capabilities: semantic object recognition, child-drawing object classifier, confidence-aware dialogue, speech input, a structured voice-teacher state machine, session controls, combined modes, parent privacy controls, and on-device model packaging. Current `PhotoAI` only checks paper quality + per-step ink coverage and **never grades the child** — consistent with the doc's intent.
- **Privacy/offline alignment is good.** Design keeps "no INTERNET permission", bundling a local model in `assets/`, local-only photos, and graceful degradation when no English TTS voice or offline recognizer exists (§9.2–§9.4). This matches the shipped manifest (no INTERNET, `MetricsOptOut`, Safe Browsing off).
- **Recommended new native modules** (`VisionBridge`, `SpeechInputBridge`) are additive over `window.DC`; they fit the existing `Bridge.kt` pattern and do not require replacing the WebView shell.
- **Minor doc inconsistency:** the design's shape-language list omits the `T` code that exists in `shapes.js` — cosmetic; keep docs in sync if `T` remains supported.
- **Risk to watch when implemented:** `RECORD_AUDIO` and on-device model size/perf on low-end devices (§9.3); the current build deliberately avoids both permissions today.

---

## 10. Prioritized Fixes

**P1 — Do next (cheap, removes drift/rough edges)**
1. Update or delete stale `BUILD_STATUS.txt`.
2. Clear `cameraFile`/`cameraUri` after the picker result (`MainActivity.kt`).
3. Verify final saved file size against `Pending.bytes` (`Bridge.kt`).
4. Add `T` to `CLOSED` in `shapes.js` (or document intent).

**P2 — Quality/lint cleanup (non-blocking)**
5. Fix Kotlin deprecations: `Locale.Builder`/`forLanguageTag` (`Bridge.kt:50`), typed `Bundle` access (`MainActivity.kt:74`).
6. Address lint: add `android:dataExtractionRules`, merge `mipmap-anydpi-v26` → `mipmap-anydpi`, remove/justify unused `R.color.ink`, consider `StorageManager` free-space API (`Bridge.kt:135`).
7. Drop `stop(silent)` param or honor it (`voice.js`); remove dead `path()` (`tools/validate.js:67`).

**P3 — Maintenance/tooling**
8. Bump deps/Gradle (core-ktx 1.19.1, activity-ktx 1.13.0, webkit 1.18.0, Gradle 8.14.9) in a tested batch.
9. Install Kotlin / Gradle-KTS / XML LSP servers to close language coverage gaps.
10. Align design doc shape list with code (`T`).

---

## Summary

- **Working:** JS syntax + data validation, Gradle `assembleDebug` (APK 2,747,923 B with correct uncompressed assets), `lintDebug` (0 errors), JS LSP (0 diagnostics), cross-file API consistency, offline/no-INTERNET design, camera/voice design doc.
- **Broken:** Nothing confirmed broken. No critical or major defects.
- **Fix first:** Update stale `BUILD_STATUS.txt`, clear stale camera URI, verify saved-file size vs `Pending.bytes`, add `T` to `CLOSED`; then Kotlin deprecations and the 8 lint warnings. Kotlin/KTS/XML have no LSP coverage — treat as a tooling gap, not proven cleanliness.
