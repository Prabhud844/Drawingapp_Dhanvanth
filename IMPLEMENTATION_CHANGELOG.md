# DoodleCoach - Implementation Changelog

Project: DoodleCoach Android (`com.doodlecoach.app`)
Version: 1.1.0 (versionCode 2)
Session date: 2026-12-13

This file records every significant source or build change made during the
release-hardening pass. Rollback is available from the preserved checkpoint
`_checkpoint_before_changes_20261213-021527` (the project is not a Git repo).

---

## 1. Camera picker state cleanup (functional fix)

- File: `app/src/main/java/com/doodlecoach/app/MainActivity.kt`
- Function: `pickFile(...)` callback
- Change: after the file-picker result is handled, explicitly reset
  `cameraFile = null` and `cameraUri = null`.
- Reason: stale pending camera references could survive a cancelled or
  completed pick, risking reuse of an old image on the next capture.
- Status: DONE. Verified by build + install + launch.

## 2. Save size-mismatch guard (functional fix)

- File: `app/src/main/java/com/doodlecoach/app/Bridge.kt`
- Function: `finishSave(...)`
- Change: treat a negative write result or a written byte count that differs
  from `Pending.bytes` as a failed save (`if (actual < 0L || actual != p.bytes)`),
  report `DCApp.onSaved(false, ...)` and log a warning.
- Reason: prevents reporting success when the persisted file size does not
  match the expected payload size, so data loss is never silent.
- Status: DONE. Verified by build + install + launch.

## 3. Remove non-existent AppLog references (build blocker fix)

- Files: `MainActivity.kt`, `Bridge.kt`
- Change: removed all `AppLog` references (the class did not exist, causing
  unresolved-reference build errors). Replaced with `android.util.Log`:
  - `MainActivity.kt`: added `import android.os.Build`, `import android.util.Log`;
    `Log.w/Log.e` with `TAG = "DoodleCoach"` for error paths; `Log.d` for the
    WebChromeClient console bridge.
  - `Bridge.kt`: added `import android.os.Build`, `import android.util.Log`;
    `Log.w(MainActivity.TAG, ...)` in `finishSave` size-mismatch path.
- Reason: build failed with unresolved `AppLog`; standard Android logging is
  sufficient and already part of the platform.
- Status: DONE. Build now compiles cleanly.

## 4. Kotlin/JDK deprecation fixes (build warning fix)

- File: `Bridge.kt` (line ~51)
- Change: `Locale("en", "IN")` / `Locale("en", "AU")` style construction replaced
  with `Locale.forLanguageTag("en-IN")` / `Locale.forLanguageTag("en-AU")`.
- File: `MainActivity.kt` (Bundle handling, ~lines 69-84)
- Change: verified already-correct: typed `getParcelable("data", Bitmap::class.java)`
  with `Build.VERSION.SDK_INT >= 33` guard and `@Suppress("DEPRECATION")` on the
  legacy path (the old `Bundle.get` call is now a comment).
- Reason: remove deprecated API usage without changing behavior.
- Status: DONE. No Kotlin deprecation warnings remain.

## 5. Build environment: `local.properties` (build prerequisite)

- File: `local.properties` (created; previously missing)
- Change: `sdk.dir=E\:\\Android\\Sdk`
- Reason: Gradle needs the SDK location; without it `assembleDebug` cannot run.
- Status: DONE.

## 6. Rebuild tooling (new helper)

- File: `FIX_AND_BUILD.ps1` (created)
- Purpose: one-command rebuild. Ensures `local.properties`, checks for leftover
  `AppLog` references, runs `assembleDebug`, prints APK path/size/SHA-256, and
  optionally installs and launches on a connected emulator (`-Install`).
- Status: DONE.

## 7. Documentation / reporting

- File: `BUILD_AND_TEST_REPORT.html` (created) - PASS/FAIL build and test report.
- File: `BUILD_STATUS.txt` (rewritten) - now reflects the real, verified build.
- File: `IMPLEMENTATION_CHANGELOG.md` (this file) - change record.
- Status: DONE.

## 8. Remove unused `ink` color (lint cleanup)

- File: `app/src/main/res/values/colors.xml`
- Change: removed the unused `<color name="ink">` entry; the palette now holds
  only `paper` (`#FFFDF7`) and `sun` (`#FFC93C`).
- Reason: resolves the `UnusedResources` lint warning; no code referenced it.
- Status: DONE. Build + lint re-verified.

## 9. Voice stop semantics (behavior fix)

- File: `app/src/main/assets/www/voice.js`
- Function: `stop(...)` (now `stop(silent)`)
- Change: after `gen++` and clearing `pending`, emit the `"stop"` event only
  when the call is not silent (`if (!silent) emit("stop");`). `say()` calls
  `stop(true)` so restarting speech no longer fires a spurious `stop` event to
  listeners.
- Reason: prevent listeners (play/pause UI state) from receiving a redundant
  stop notification during an internal restart.
- Status: DONE. `node --check` passes.

## 10. Android 12+ data-extraction rules (privacy/lint fix)

- File: `app/src/main/res/xml/data_extraction_rules.xml` (created)
- Change: `<data-extraction-rules>` excluding `root`, `file`, `database`,
  `sharedpref`, and `external` (path `.`) for both `<cloud-backup>` and
  `<device-transfer>`.
- File: `AndroidManifest.xml`
- Change: added `android:dataExtractionRules="@xml/data_extraction_rules"`.
- Reason: resolves the `DataExtractionRules` lint warning and keeps this
  strictly-offline app's local data out of cloud/device backups, matching the
  existing `allowBackup="false"` intent.
- Status: DONE. Lint warning cleared.

## 11. Pre-Android-12 backup parity (privacy fix)

- File: `app/src/main/res/xml/backup_rules.xml` (created)
- Change: `<full-backup-content>` excluding `root`, `file`, `database`,
  `sharedpref`, and `external` (path `.`), with a comment noting this gives
  API 26–30 the same privacy posture the data-extraction rules give API 31+.
- File: `AndroidManifest.xml`
- Change: added `android:fullBackupContent="@xml/backup_rules"`.
- Reason: `allowBackup="false"` alone is not honoured consistently across all
  OEMs/framework versions; explicit exclude rules guarantee no local artwork or
  progress is auto-backed-up on older targets.
- Status: DONE.

## 12. Obsolete mipmap qualifier merge (lint cleanup)

- Directory: `res/mipmap-anydpi-v26` → `res/mipmap-anydpi`
- Change: renamed the qualifier folder since `minSdk` is already 26 (the
  `-v26` qualifier is redundant). `ic_launcher.xml` / `ic_launcher_round.xml`
  unchanged (adaptive icon: `@color/sun` background + `@drawable/ic_launcher_foreground`,
  with `foreground`/`monochrome` layers).
- Reason: resolves the `ObsoleteSdkInt` lint warning.
- Note: renaming a resource-qualifier directory leaves `mergeDebugResources`
  stale; a `.\gradlew.bat :app:clean assembleDebug` is required or AAPT reports
  `resource mipmap/ic_launcher not found`.
- Status: DONE. Clean rebuild succeeds.

## 13. Validate.js dead-helper removal (tooling cleanup)

- File: `tools/validate.js`
- Change: removed the unused `function path(points)` helper (0 references).
- Reason: dead code; keeps the static validator tidy without behavior change.
- Status: DONE. `node tools/validate.js` still reports
  40 lessons / 200 steps / 120 photo questions / 377 shape codes and the
  synthetic prototype at 100%.

---

## Shape `T` classification (reviewed, docs-only)

- File: `assets/www/shapes.js`
- Finding: `d()` maps `case "P": case "G": case "T":` to a polyline where `P`
  is open and `G`/`T` are closed (`+ " Z"`); the difficulty table lists `T:6`.
- Decision: **no code change.** The `T` code is not referenced anywhere in
  `lessons.js`, so its behavior is inert. Documented here for completeness.

---

## Verified build evidence (post-audit)

- `assembleDebug` (`.\gradlew.bat :app:clean assembleDebug`): BUILD SUCCESSFUL in 19s
- `lintDebug` (`.\gradlew.bat lintDebug`): BUILD SUCCESSFUL in 17s — 0 errors, 5 warnings
- Static JS: `node --check` on `app.js`, `ai.js`, `shapes.js`, `lessons.js`,
  `voice.js`, `store.js` — all pass
- Content: `node tools/validate.js` — 40 lessons / 200 steps / 120 photo
  questions / 377 shape codes; minSdk 26 / targetSdk 36 / no INTERNET permission;
  synthetic prototype 100%
- APK: `app/build/outputs/apk/debug/app-debug.apk`
  - Size: 2,749,468 bytes
  - SHA-256: `D570CADAB56FA6F13F16A3DA278B8B08FEACF9FE9F5DE14AA6E576F9E2003FD1`
- Install (`adb install -r` on `emulator-5554`): Success
- Launch (`am start -n com.doodlecoach.app/.MainActivity`): Starting OK
- Runtime crash on launch: none observed in logcat (no `FATAL`/`AndroidRuntime`)
- UI render: screenshot `artifacts/after/02-launch-verified.png` (1080x1920)
  pixel sampling confirms paper background `#FFFDF7` + ink text `#1B2A4A` +
  blue/red accents — UI renders, not blank

---

## Remaining lint warnings (5, all accepted — not defects)

These were deliberately left unchanged to avoid blind dependency/Kotlin changes:

- `gradle-wrapper.properties`: newer Gradle 8.14.9 available (pinned 8.14.3).
- `build.gradle.kts`: core-ktx 1.19.1 available (pinned 1.16.0).
- `build.gradle.kts`: activity-ktx 1.13.0 available (pinned 1.10.1).
- `build.gradle.kts`: webkit 1.18.0 available (pinned 1.14.0).
- `Bridge.kt:136` `freeBytes()`: `usableSpace` over `StorageManager.allocate`
  [UsableSpace] — acceptable for a rough free-space readout; documented as an
  accepted informational warning, not suppressed.

## Outcome of previously-outstanding audit follow-ups

- shapes.js `T` classification — RESOLVED (docs-only; see above).
- voice.js `stop(silent)` — RESOLVED (entry 9).
- validate.js unused helper — RESOLVED (entry 13).
- Manifest backup/dataExtraction warnings — RESOLVED (entries 10 & 11).
- Obsolete `mipmap-anydpi-v26` qualifier — RESOLVED (entry 12).
- Unused `R.color.ink` — RESOLVED (entry 8).
- Lint warning count reduced from 8 to 5 (all accepted).
- UI/UX redesign and before/after screenshots: **pending (next phase)**.
