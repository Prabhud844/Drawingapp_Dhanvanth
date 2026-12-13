# Dhanvanth Drawing

Offline Android drawing coach for children aged 3–8. Pip the pencil buddy shows each picture step by step, the child draws with a finger (or on paper and takes a photo), and gets kind, one-tip feedback. **No internet, no ads, no tracking.**

* **Download:** [GitHub Releases](https://github.com/Prabhud844/Drawingapp_Dhanvanth/releases) · versioned APKs also in [`releases/`](releases/)
* **Install & use:** [docs/INSTALLATION_GUIDE.md](docs/INSTALLATION_GUIDE.md) · [docs/USER_GUIDE.md](docs/USER_GUIDE.md)
* **Developers:** [docs/BUILD_GUIDE.md](docs/BUILD_GUIDE.md) · [docs/RELEASE_PROCESS.md](docs/RELEASE_PROCESS.md) · [CHANGELOG.md](CHANGELOG.md)
* **Compatibility & limits:** [docs/DEVICE_COMPATIBILITY.md](docs/DEVICE_COMPATIBILITY.md) · [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) · [docs/PRIVACY_AND_SECURITY.md](docs/PRIVACY_AND_SECURITY.md)
* **Audit trail:** [PROJECT_AUDIT/Dhanvanth_Drawing_Master_Audit_Report.html](PROJECT_AUDIT/Dhanvanth_Drawing_Master_Audit_Report.html)

> Development name: *DoodleCoach* (package id `com.doodlecoach.app` is kept so updates preserve each child's data). The historical notes below describe the original 1.1.0 design.

---

## Original design notes (DoodleCoach 1.1.0)

DoodleCoach is an original, offline-first Android drawing-learning app for children. It borrows the broad learning pattern of guided drawing apps, but uses its own lesson text, vector drawings, interface and brand. It does not include Simply Draw's proprietary lesson videos, artwork, branding or source code.

## Included

| Area | Included behaviour |
|---|---|
| Lesson library | 40 original lessons, 8 categories, 3 difficulty levels, 200 steps |
| Guided teaching | Progressive vector line drawing, animated pencil, start dots and direction cues |
| Voice | Android Text-to-Speech, English voice selection, slow mode, repeat mode and on-screen subtitles |
| Finger drawing | Touch drawing over the guide, undo, clear and a step checker |
| Correction coach | Geometry-based checks for size, position, closure, missing parts and approximate shape type; praise plus one correction at a time |
| Paper drawing | Camera or gallery import, photo quality checks, blue guide overlay, side-by-side view and child/parent Yes/Almost questions |
| Local vision | Classical image processing estimates paper/ink regions, aligns the reference and estimates line coverage |
| Local shape classifier | Small k-nearest-neighbour prototype classifier for basic stroke shapes; no downloaded model or network call |
| Family features | My Art, stars, badges, lesson maker, printable SVG worksheet, story/narration mode |
| Backup | Parent-controlled JSON backup and restore; optional photo backup includes up to 20 newest pictures or 8 MB |

## Long-term storage safeguards in 1.1.0

- IndexedDB is the primary store. Photos are saved as compressed JPEG Blobs, not as base64 strings in localStorage.
- Small settings and progress are mirrored to localStorage as a limited recovery copy.
- Photo imports are resized to a maximum 720-pixel edge at JPEG quality 0.58 before analysis and storage.
- The art library enforces both a 120-photo limit and a 20 MB stored-art limit. Oldest art is removed first when either cap is exceeded.
- If IndexedDB reports a quota error, the app removes up to 10 oldest pictures and retries once.
- Memory-only fallback is capped at 8 pictures and visibly warns the grown-up that saving is temporary.
- The native bridge rejects unexpectedly large save chunks and caps a single export at 32 MB.
- Native file export reads and writes 128 KB chunks rather than converting the entire file to one large base64 string.
- WebView network loads are blocked; the app has no `INTERNET` permission.
- The Android host recreates the WebView renderer if Android kills it. The last lesson is restored from local state when possible.

**Important:** No app can guarantee zero data loss on every Android model. Android may clear WebView data, storage may fill, and uninstalling the app removes its private data. Use the parent backup feature before changing phones, clearing app data or uninstalling.

## Local AI: what it does and does not do

The word “AI” in this app describes small on-device recognition and scoring helpers. It is not a cloud model and does not download model weights.

1. **Stroke coach:** compares the child's touch strokes with the current guide using geometry and distance checks. It estimates whether the drawing is too small, too large, off-centre, open or missing parts.
2. **Shape prototype classifier:** compares a stroke with generated geometric prototypes for circles, lines, curves, triangles, boxes, stars and zigzags. Its built-in test score is a synthetic test, not a measured accuracy on children's drawings.
3. **Paper photo helper:** uses grayscale conversion, local contrast/ink thresholding, connected bright-region detection, a distance transform and a small alignment search. It estimates line coverage per lesson step.

The paper helper can be confused by shadows, coloured pencil, patterned paper, very faint pencil, perspective, clutter or drawings that are much larger/smaller than the reference. It should be treated as a hint, never as a grade. The child or grown-up makes the final Yes/Almost choice. The app does not understand a drawing the way a large vision model does.

## Voice and device compatibility

- Minimum Android version: Android 8.0 / API 26.
- Target and compile SDK: API 36 in this project. Check the current Google Play target-API requirement when submitting.
- Voice uses the phone's Android Text-to-Speech engine. An English voice must be installed. Some phones have an English voice but require downloading its offline voice data in Android settings.
- The app keeps subtitles visible if voice is unavailable.
- The app is designed for phones and tablets, but layouts, camera intents, TTS voices, WebView versions and memory behaviour must be tested on physical devices.

## Build and install

1. Install the latest stable Android Studio. Use the JDK bundled with Android Studio (the project targets Java 17).
2. Extract this ZIP.
3. In Android Studio choose **File → Open** and select the `DoodleCoach` folder (the folder containing `settings.gradle.kts`).
4. Allow Gradle sync to download the Android Gradle Plugin and dependencies.
5. Connect an Android phone with USB debugging enabled, or use an Android emulator.
6. Press **Run** to install the debug build.

Command-line build from the project root:

```bash
# Windows
gradlew.bat assembleDebug

# macOS / Linux
./gradlew assembleDebug
```

The debug APK should be created at:

```text
app/build/outputs/apk/debug/app-debug.apk
```

To build a release APK or Google Play App Bundle, first create a private signing key and configure `keystore.properties` as described in `END_TO_END_GUIDE.md`. Never send your keystore or passwords to anyone.

**Build status (1.2.0, 2026-12-13):** debug APK built, lint 0 errors, 23/23 automated emulator checks pass. See BUILD_STATUS.txt and PROJECT_AUDIT/.

## Project documents\n\n- `END_TO_END_GUIDE.md` — product flow, architecture, local AI, storage, Android build and privacy details.\n- `LESSON_CATALOG.md` — all 40 lessons, all step sentences, shape codes and photo-check questions.\n- `RELEASE_TEST_CHECKLIST.md` — device and release test plan.\n\n## Validate the lesson data

Node.js is required only for this optional source check:

```bash
node tools/validate.js
```

This checks the 40-lesson catalogue, step/question links, shape-code structure, child-facing sentence length and sample local shape-classifier outputs. It does not test Android camera, native voice, actual SVG rendering, photo analysis on real photographs or APK compilation.

## Important before publishing

- Choose a final product name and check trademark availability.
- Change `applicationId` in `app/build.gradle.kts` before publishing.
- Test on multiple real Android phones and tablets, including a lower-memory device.
- Prepare a public privacy policy, complete the current Play Console content-rating and Data Safety declarations, and review the current Families policy if targeting children.
- Do not add ads, analytics, external links or data collection without a fresh child-privacy and policy review.
- Story mode narrates the lesson for a parent to screen-record; it does not render a finished MP4 video file.
- The 40 lessons are an original starter library, not a copy of another app's full commercial catalogue.
