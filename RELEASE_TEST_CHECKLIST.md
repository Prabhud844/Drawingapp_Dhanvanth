# DoodleCoach 1.1.0 — Release Test Checklist

## Build gate
- [ ] `node tools/validate.js` passes.
- [ ] `node --check` passes for all files in `app/src/main/assets/www`.
- [ ] Android Studio Gradle sync completes.
- [ ] `assembleDebug` completes without Kotlin/manifest errors.
- [ ] APK installs on a clean Android 8+ device.
- [ ] App launches in airplane mode.

## Learning flow
- [ ] Every lesson opens and each step animation completes.
- [ ] Voice and subtitles match.
- [ ] Again, Slow, Show Me, My Turn, Check, Undo and Clear work.
- [ ] Wrong-size, off-centre, open-loop and missing-part feedback is understandable.
- [ ] A child can skip or ask a grown-up without being shamed.

## Paper photo flow
- [ ] Camera intent opens and returns a full-resolution image.
- [ ] Gallery picker opens and returns an image.
- [ ] Compression works for portrait and landscape images.
- [ ] Dark, blurry, blank and shadow-heavy images show retake advice.
- [ ] Guide overlay and side-by-side modes work.
- [ ] Yes and Almost buttons speak the correct response.
- [ ] Photo is saved once, not duplicated.

## Storage and recovery
- [ ] 50 photo writes do not crash or freeze the UI.
- [ ] Oldest-first pruning respects both count and byte caps.
- [ ] Low-space refusal is friendly and does not corrupt existing art.
- [ ] Close/reopen and device reboot preserve IndexedDB data.
- [ ] Backup without photos restores settings/progress/custom lessons.
- [ ] Backup with photos restores the included newest 40 images.
- [ ] Cancelled or failed export removes temporary cache files.
- [ ] Renderer crash/recreation restores the current lesson when possible.

## Device coverage
- [ ] Low-RAM Android device.
- [ ] Samsung device.
- [ ] Another Android manufacturer.
- [ ] Tablet and landscape layout.
- [ ] English TTS installed and not installed.
- [ ] Camera app available and camera app unavailable.
- [ ] Android System WebView updated and older supported WebView.

## Child / parent validation
- [ ] 3–5 children in the target age range can start a lesson without help.
- [ ] Parent gate cannot be trivially bypassed by a child.
- [ ] No ads, analytics, external network requests or account prompts.
- [ ] Parent understands manual backup is required before uninstall or phone transfer.
