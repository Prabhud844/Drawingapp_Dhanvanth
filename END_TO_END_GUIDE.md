# DoodleCoach — End-to-End Technical & Product Guide

Version: 1.1.0  
Platform: Android (native Kotlin host + offline HTML/JavaScript drawing experience)  
Minimum Android: 8.0 / API 26  
Compile/target SDK in this source: 36

## 1. Product goal

DoodleCoach teaches children to draw simple pictures in small, friendly steps. A child can either:

- Watch the app draw one line at a time, listen to the spoken instruction, then draw with a finger on the phone; or
- Draw on paper, photograph the paper, compare it with the blue guide, and use the spoken prompts plus Yes/Almost choices to decide what to practise again.

The experience should encourage practice. It should not tell a child that their art is “wrong”, and it should never block a child from continuing because a computer-vision guess was uncertain.

## 2. End-to-end child journey

### A. Pick a lesson
1. The home screen shows the built-in lesson categories and levels.
2. The child selects a picture, for example Happy Cat.
3. The lesson screen shows the current step, a short sentence, progress dots and a vector drawing area.

### B. Watch and listen
1. The app displays only the current step's new lines plus the previously completed lines.
2. A pencil animation traces the new lines.
3. Android Text-to-Speech reads the same short sentence shown on screen.
4. The child can tap Again, Slow or Show Me.

### C. Draw on the phone
1. The child taps My Turn.
2. A faint/dotted guide and a green start cue are shown.
3. The child draws with a finger or stylus.
4. The coach compares the touch strokes with the expected vector geometry.
5. It returns a single main suggestion: draw bigger/smaller, move towards the guide, close the loop, add a missing line/part, or try the expected basic shape.
6. The app gives praise before the correction and allows another try. After repeated tries it slows down and offers more help or a skip.

### D. Draw on paper and compare
1. The child finishes the lesson and chooses Check My Paper Drawing.
2. Android opens the camera or gallery picker. No camera permission is requested because the phone's own camera application is used.
3. The selected photo is resized locally before analysis.
4. The photo helper checks basic quality (dark, too bright, blurry, blank or shadow-heavy), estimates the paper/ink region and tries to align the guide with the drawing.
5. The child sees the photo with a blue guide overlay or sees the photo and reference side by side.
6. Three simple questions are shown for lesson-specific parts. A coverage estimate may appear as a robot guess.
7. Yes praises the child. Almost returns to the linked lesson step so the child can practise that part again.
8. The photo is saved locally when the analysis accepts the photo. The parent can back up or delete saved pictures.

### E. Keep progress
- Completed lessons, stars, settings and custom lessons are stored locally.
- Photos are stored as compressed Blobs in IndexedDB.
- A parent can export a backup to a location they choose and restore it later.
- There is no account or automatic cross-phone sync. Manual backup/restore is the transfer path.

## 3. Technical architecture

```text
Android Activity (Kotlin)
  ├─ WebViewAssetLoader: serves bundled app assets on a local HTTPS origin
  ├─ WebViewClient: blocks external navigation and non-local requests
  ├─ WebChromeClient: routes camera/gallery file selection to Android intents
  └─ JavaScript bridge (window.DC)
       ├─ Android TextToSpeech
       ├─ device free-space / RAM / WebView diagnostics
       ├─ haptic feedback
       └─ chunked file export through Android Storage Access Framework

Bundled HTML / CSS / JavaScript
  ├─ lessons.js: lesson data (40 lessons, 200 steps)
  ├─ shapes.js: vector shape grammar, SVG drawing, path sampling
  ├─ voice.js: native TTS bridge + browser fallback + watchdog
  ├─ ai.js: touch-stroke coach, prototype classifier, photo vision
  ├─ store.js: IndexedDB, progress mirror, image compression, quota handling
  └─ app.js: screens, lesson flow, parent tools, backup/restore
```

### Why use a WebView inside a native Android app?
The lesson library and drawing logic can be maintained as HTML/JavaScript, while Android handles the platform-specific parts that are unreliable in WebView alone: offline TTS, camera/gallery intents, file saving, haptics and renderer recovery. All assets are bundled in the APK.

## 4. Local AI / feedback logic

### 4.1 Finger-drawing coach
The coach samples the lesson's vector lines and the child's touch strokes. It estimates:
- Coverage: how much of the expected guide line is near a child's stroke.
- Precision: how much of the child's ink is near the guide.
- Size ratio: child's bounding box relative to the target.
- Centre offset: child's drawing centre relative to the target centre.
- Closure: whether the ends of a one-stroke closed shape meet.
- Missing parts: which expected line groups have little nearby ink.
- Shape family: whether a single stroke resembles a circle, line, triangle, box or star.

It then chooses one correction. The score is a heuristic for practice, not a formal assessment of drawing ability.

### 4.2 Shape prototype classifier
The classifier builds synthetic examples for basic geometric families and uses nearest-neighbour voting over hand-crafted stroke features. It runs on the device and does not require a model download. The reported self-test score is calculated on generated synthetic strokes. It must not be described as “100% accurate on children's drawings”.

### 4.3 Paper photo helper
The photo pipeline:
1. Resizes the image for predictable memory use.
2. Converts pixels to grayscale.
3. Measures brightness, contrast and a simple sharpness score.
4. Estimates the paper region from bright connected pixels.
5. Uses a local background estimate to identify darker pencil/ink pixels.
6. Removes isolated specks.
7. Computes a distance transform.
8. Searches a small range of scales and offsets to align the lesson reference with the photo.
9. Estimates coverage for each lesson step.

It is classical computer vision, not a deep neural network. It can be wrong when the photo has strong shadows, low contrast, patterned paper, coloured pencils, perspective distortion, a cropped drawing or extra marks. The UI correctly leaves the final decision to the child or parent.

## 5. Storage model and data safety

### Primary database
IndexedDB database: `doodlecoach`, version 2.

| Store | Purpose |
|---|---|
| `kv` | Settings, progress, custom lessons, ink strokes and schema version |
| `art` | Photo/drawing records, stored as Blobs where supported |

### Recovery copy
Only small `settings` and `progress` objects are mirrored to localStorage. Photos are not mirrored there because base64 photos can fill localStorage quotas and cause failures.

### 1.1.0 limits
- Photo input is reduced to a maximum 720-pixel long edge, JPEG quality 0.58.
- Art library: maximum 120 records and maximum 20 MB estimated art payload.
- Memory-only fallback: maximum 8 records, with a visible warning that data is temporary.
- Low available storage: a new photo is refused rather than risking a write crash.
- IndexedDB quota error: delete up to 10 oldest art records and retry once.
- Backup with photos: includes up to 20 newest images or 8 MB to limit peak memory use.
- Native save bridge: exports in 128 KB raw chunks and refuses a single export larger than 32 MB.

### What parents must understand
- These safeguards reduce storage pressure; they cannot guarantee against every Android vendor bug, OS cleanup policy, damaged storage or app uninstall.
- Clearing app storage or uninstalling removes the app's private database.
- Before changing phones, clearing app data or uninstalling, create a backup and copy it somewhere safe.
- A backup without photos is much smaller. Use Backup + photos when pictures need to move too.

## 6. Android compatibility

| Item | Current setting |
|---|---|
| Minimum SDK | 26 (Android 8.0) |
| Compile SDK | 36 |
| Target SDK | 36 |
| Java/Kotlin target | Java 17 / Kotlin JVM 17 |
| Web content | Bundled local assets through WebViewAssetLoader |
| Internet permission | Not declared |
| Camera permission | Not declared; camera app intent is used |
| Storage permission | Not requested; Android document picker is used for exports |

The app depends on Android System WebView and the phone's Text-to-Speech engine. These are updated separately from the app on many Android devices. A minimum SDK does not mean every device has identical behaviour.

## 7. Build, install and sign

### Debug build
1. Install Android Studio and open the extracted `DoodleCoach` project folder.
2. Wait for Gradle sync.
3. Connect a phone with USB debugging enabled, or start an emulator.
4. Press Run, or run:

```bash
# Windows
gradlew.bat assembleDebug

# macOS / Linux
./gradlew assembleDebug
```

Output:

```text
app/build/outputs/apk/debug/app-debug.apk
```

### Release signing
Create a private key:

```bash
keytool -genkeypair -v -keystore doodlecoach-upload.jks -alias doodlecoach -keyalg RSA -keysize 2048 -validity 10000
```

Create `keystore.properties` in the project root:

```properties
storeFile=doodlecoach-upload.jks
storePassword=YOUR_PASSWORD
keyAlias=doodlecoach
keyPassword=YOUR_PASSWORD
```

Keep the keystore and properties file private and out of Git. Then:

```bash
./gradlew assembleRelease
./gradlew bundleRelease
```

Use the signed AAB for Google Play App Signing. Back up the upload key securely.

## 8. Validation and QA

### Automated source checks
Run:

```bash
node tools/validate.js
```

The validator checks:
- 40 lesson IDs are unique.
- Lesson steps and photo questions are present and link to valid steps.
- Shape codes have the expected numeric structure.
- Child-facing instructions are short and avoid compound/banned words.
- Sample shape-classifier examples return their expected class.

It does not validate Android compilation, SVG rendering in WebView, real photo accuracy, TTS voice quality, camera intents or persistence after reboot.

### Required device test matrix

| Device | Minimum test |
|---|---|
| Lower-cost Android phone (2–3 GB RAM if available) | 30+ lessons, drawing, photo, storage, app resume |
| Samsung phone | Camera chooser, offline English TTS, rotation, photo storage |
| Another manufacturer (Xiaomi / OnePlus / Motorola etc.) | Camera/gallery chooser, TTS voice settings, WebView recovery |
| Android tablet | Layout, touch target size, landscape and portrait |

### Test scenarios
- Enable airplane mode before launching; all lessons should remain available.
- Complete a lesson using touch drawing. Confirm the correction is sensible and never gives multiple fixes at once.
- Draw on paper, photograph it in bright and dim conditions, and check that bad photos prompt a retake rather than a false success.
- Test faint pencil, coloured pencil, shadows, angled paper and drawings outside the centre.
- Save 30–50 photos, close the app, reboot, reopen and verify My Art.
- Fill the device nearly full and confirm the app refuses a new save gracefully.
- Export a backup, clear app data only on a test device, restore the backup and verify progress/custom lessons/photos.
- Test English TTS installed and not installed. Subtitles must remain readable in both cases.
- Rotate the phone during a lesson and during a photo check.
- Trigger Android memory pressure and verify the WebView recovers without losing persisted progress.
- Observe 3–5 children in the intended age range without coaching. Record where they hesitate.

## 9. Child safety, privacy and publishing

- Keep the no-internet design unless there is a clear product requirement and a fresh privacy review.
- Do not add ads, analytics, trackers, account login or external links casually to a children's app.
- Keep parent-only controls behind the grown-up gate; test whether a child can bypass it.
- Provide a public privacy policy and complete the current Google Play content-rating, Data Safety and Families declarations accurately.
- Review current Google Play policies at submission time. Policies can change.
- Use original artwork, lesson copy, voice recordings and brand assets. Do not extract or redistribute Simply Draw's proprietary videos or artwork.
- Story mode is a narrated lesson playback for a parent to screen-record; it does not export a rendered MP4 from the app.

## 10. Known limitations and next development priorities

1. **Real-device QA is mandatory.** The current workspace has no Android SDK, so this source has not been compiled into an APK here.
2. **Photo AI is heuristic.** Improve it only after collecting consented, locally stored test examples across pencil types, lighting, paper and camera models. Do not claim automatic grading.
3. **Voice depends on Android TTS.** For a consistent branded voice, consider recording original short audio prompts and packaging them in the APK; keep TTS as a fallback.
4. **Cross-device transfer is manual.** Backup/restore is included; automatic sync is intentionally absent.
5. **Lesson library is a starter catalogue.** Add lessons through the Lesson Maker or `lessons.js`; review each new drawing with children.
6. **Story mode is not video export.** A later release could add a native screen-recording workflow, but that requires clear consent and a child-privacy review.
7. **Accessibility needs field testing.** Test left-handed use, large buttons, colour contrast, reduced motion, captions and hearing-impaired use.

## 11. 1.1.0 changes in this continuation

- IndexedDB schema incremented to version 2.
- Storage limits now enforce both photo count and stored bytes.
- Quota failures prune old art and retry once.
- Memory fallback is limited to eight pictures.
- Storage statistics show count and byte limits.
- Native save uses chunked reads rather than one full base64 copy.
- Native bridge caps exports and can cancel failed temporary saves.
- WebView explicitly blocks network loads and mixed content.
- Voice emoji cleanup uses an ES5-compatible regular expression.
- Lesson sentence audit issue fixed.
- Diagnostics label the shape score as a generated synthetic check, not real-child accuracy.
