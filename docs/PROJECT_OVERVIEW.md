# Dhanvanth Drawing — Project Overview

**Dhanvanth Drawing** is an offline Android app that teaches children aged 3–8 to draw, one simple step at a time.
(Development name: *DoodleCoach*. The Android package id stays `com.doodlecoach.app` so updates keep each child's data.)

| Item | Value |
|---|---|
| Current version | see `app/build.gradle.kts` (`versionName` / `versionCode`) and `CHANGELOG.md` |
| Platform | Android 8.0+ (minSdk 26), targetSdk 36, compileSdk 36 |
| Architecture | One Kotlin `Activity` hosting a WebView; the app itself is local HTML/CSS/JavaScript in `app/src/main/assets/www` |
| Content | 40 lessons · 8 categories · 200 steps · 120 photo questions · 377 shape codes |
| Network | None — no INTERNET permission, no ads, analytics, accounts or cloud services |

## What a child does
1. Picks a picture (home grid, categories, Easy/Medium/Tricky).
2. **Intro**: chooses *On the screen* or *On paper*, then watches **Pip** (the pencil mascot) draw it with a spoken, subtitled teacher.
3. Draws each step with a finger (6 colours, 3 sizes, eraser, undo/redo, clear) and taps **Check** for kind, one-tip feedback.
4. Celebrates (stars, confetti), optionally photographs a paper drawing, confirms the photo, and compares it with blue guide lines.
5. Sees pictures in **My Art** and stars/achievements in **Progress**.

## Where things live
| Path | Purpose |
|---|---|
| `app/src/main/assets/www/` | `app.js` (screens/flow), `lessons.js` (content), `shapes.js`, `ai.js` (checker + photo heuristics), `store.js` (IndexedDB), `voice.js` (TTS), `styles.css` |
| `app/src/main/java/com/doodlecoach/app/` | `MainActivity.kt` (WebView host, camera/gallery, file save), `Bridge.kt` (TTS, save, device info) |
| `tools/` | `validate.js` (content), `smoke.js` (26-check regression), `emulator-matrix.sh`, `release/` scripts |
| `releases/vX.Y.Z/` | Every shipped APK with checksum, notes, test and compatibility reports |
| `PROJECT_AUDIT/` | Step-by-step audit reports, evidence, screenshots, logs |
