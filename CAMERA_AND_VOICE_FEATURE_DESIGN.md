# DoodleCoach — Camera, Voice, and Combined Learning Feature Design

Status: design proposal based on the current v1.1.0 source. No application source files were changed for this document.

Scope: add child-friendly camera-based drawing recognition, a friendly English voice drawing teacher, and combined voice + camera + drawing lessons while preserving the existing app.

---

## 1. Existing Functionality

### 1.1 Application shell

- Native Android app hosts a WebView loaded from `app/src/main/assets/www` through `WebViewAssetLoader` (`MainActivity.kt`).
- UI, lessons, drawing canvas, checking, and local storage are implemented in HTML/CSS/JavaScript.
- `Bridge.kt` exposes a `window.DC` bridge for native TTS, saving/exporting files, haptics, and device information.
- `AndroidManifest.xml` declares no `INTERNET` permission and no `CAMERA` permission. Photos are taken by the phone’s camera app through `ACTION_IMAGE_CAPTURE`.
- Manifest queries include `IMAGE_CAPTURE`, `TTS_SERVICE`, and `GET_CONTENT`. WebView metrics opt-out is enabled and Safe Browsing is disabled.
- There are no Android layout XML screens; `res/` contains only drawable, mipmap, values, and `xml/file_paths.xml` resources. All screens are HTML.

### 1.2 Lessons and drawing

- `lessons.js` defines 40 lessons, 200 steps, 120 photo-check questions, and 40 cheer strings across 8 categories: Animals (9), Nature (6), Space (4), Food (5), Vehicles (5), Faces (2), Fun (6), ABC 123 (3).
- Lessons use a compact shape language on a 200×200 coordinate space: `C` circle, `E` oval, `L` line, `P` open polyline, `G` closed polygon, `R` box, `Q` quadratic curve, `B` cubic curve, `A` arc, `S` star, `K` cloud, `D` raw SVG path, and `*` to fill the preceding shape.
- `shapes.js` is the single shape-to-SVG compiler used for on-screen drawing, animation, checking, and worksheets.
- Lessons include short sentences, step shape codes, and optional photo-check questions stored as `q: [question, stepIndex]`. An “Almost” answer jumps back to that step.
- Lesson sentences follow child-friendly rules: at most 9 words, no “and”, “then”, or “also”.
- The home screen supports category, level, and text filtering (`homeF` in `app.js`).
- The Lesson Maker (`SCREENS.maker`, `app.js` ~797–816) lets a grown-up create custom lessons with name, emoji, spoken sentence, and drawn steps.

### 1.3 Camera and gallery capture (already present)

- `index.html` lines 23–25 contain hidden file inputs:
  - `#filePhoto` with `accept="image/*" capture="environment"`
  - `#fileGallery` with `accept="image/*"`
  - `#fileJson` for backup import
- `MainActivity.kt` implements a `WebChromeClient` file chooser, creates a camera output file through `FileProvider` using `res/xml/file_paths.xml`, and passes camera or gallery results back to the WebView.
- `app.js` ~463–483 implements the photo screen:
  - `ACT.photo` opens `SCREENS.photo`.
  - `P = { id, lesson, url, res, answers, rec }` holds the current photo session.
  - The screen offers “📸 Take a photo” (`ACT.shoot`) and “🖼️ Choose a photo” (`ACT.gallery`).
  - Guidance says to put the paper flat, near a window, and fill the photo with the paper.
  - The reference drawing is shown beside a paper emoji before a photo exists.
- The completion screen also offers “📸 Check my paper drawing”, so photo checking is already part of the lesson loop.
- Captured photos are stored locally through `store.js`; there is no upload path.

### 1.4 Local photo analysis (already present)

`ai.js` contains `PhotoAI`, a classical computer-vision pipeline for paper drawings:

- Downscales the long edge to 480 px.
- Converts to grayscale luma and computes mean brightness, standard deviation, and mean absolute Laplacian.
- Rejects very dark (`mean < 55`), very bright and flat (`mean > 248 && sd < 6`), and blurry (`lap < 1.2`) photos with child-friendly reshoot messages.
- Uses an integral-image box blur for shadow-resistant local paper brightness.
- Finds ink with a distance-transform/chamfer pass.
- Estimates photo pixels per reference unit, searches a small scale/shift alignment against the lesson strokes, and maps the result back to the original photo for an overlay.
- Finds the largest bright connected region as the paper, falling back to the whole photo.
- Exports `{ analyze, reshoot }`.

`ai.js` also contains `Coach.evaluate` for geometric checking of on-screen strokes and `ShapeAI`, a k-nearest-neighbour classifier trained on generated shapes. These are useful for drawn strokes but are not a semantic object classifier for photographs.

### 1.5 Voice output (already present)

- `voice.js` provides a single voice queue with:
  - Native Android TTS through `window.DC`.
  - Browser `speechSynthesis` fallback.
  - A subtitles-only mode when no English voice exists.
  - One sentence at a time, completion callbacks, and watchdogs.
  - Pending sequence/generation tracking to avoid overlapping speech.
  - Settings for rate, pitch, repeat, and on/off.
- `Bridge.kt` reports TTS states `init | ready | no-english | none` and prefers English locales in the order US, UK, India, Australia, and others.
- `app.js` applies settings through `Voice.set({ rate, pitch, twice, on })`.
- The app already speaks welcome/step/cheer text and supports “Again”, “Slow”, and “Show me” controls.

### 1.6 Local storage and offline behavior

- `store.js` uses IndexedDB as the primary store with a localStorage mirror for small settings/progress.
- JPEG blobs are compressed; caps are `MAX_PHOTOS = 120`, `MAX_ART_BYTES = 20 MB`, memory fallback for 8 photos, and `MIN_FREE = 12 MB`.
- Quota errors evict oldest art and retry once.
- `store.js` exposes `mode/photos/bytes/free/cap/maxBytes/persisted/localStorage` and `limits()`.
- Backup/restore uses JSON export/import through `#fileJson`.
- The app performs no network requests and has no internet permission.
- The self-test (`app.js` ~780–795) checks storage sanity, persistence, canvas export, device info, checker speed, and explicitly reports that the app has no internet permission.

### 1.7 Existing art and grown-up flows

- Completed drawings are rendered to a 600×600 JPEG and saved locally (`saveDrawingToArt`, `app.js` ~430–441).
- The art gallery lists saved drawings and photos, supports lazy image loading, and opens a modal preview (`app.js` ~565–593).
- Deleting art requires a second tap (“Tap again to delete”).
- The grown-ups area is protected by a 3-second press-and-hold gate that grants access for 5 minutes (`SCREENS.gate`, `app.js` ~602–614).

---

## 2. Missing Functionality

The current app already captures photos, checks paper drawings against lesson strokes, stores art locally, and speaks instructions. The following capabilities do **not** exist yet:

1. **Semantic object recognition from a photo.** `PhotoAI` compares ink coverage and alignment with a known lesson. It does not identify “this is a cat / bird / apple / bus / flower / letter A / number 3” in the general case.
2. **A child-drawing object classifier.** `ShapeAI` classifies generated geometric shapes from stroke points; it is not trained on photographs of paper drawings or on the requested object categories.
3. **Confidence-aware recognition dialogue.** There is no flow for “I’m not sure — is it a cat or a dog?” or for asking the child to show the drawing again.
4. **Voice input / speech recognition.** No microphone permission exists in the inspected manifest, and no speech-recognition code was found. The app only speaks; it does not listen.
5. **A structured voice teacher.** Existing voice output is per-screen text. There is no teacher state machine for welcome, one-step-at-a-time instruction, hints, camera feedback, retry, and celebration across a full session.
6. **Pause/resume/mute controls dedicated to a teacher session.** Voice on/off exists, but there is no session-level pause/resume and no “repeat that” conversation control beyond per-screen buttons.
7. **Combined learning modes.** There is no listen-and-draw mode, no spoken object-identification game, and no spoken-answer mode that uses camera results.
8. **Parent-facing controls for camera, microphone, model, and data.** The grown-ups gate exists, but there are no toggles for recognition, voice input, or photo retention policy.
9. **On-device model packaging and evaluation.** No TensorFlow Lite / MediaPipe model, labels, or test corpus is present.
10. **Accessibility and low-end-device validation for the new features.** Existing large-text/left-handed/reduced-motion settings exist, but camera and voice flows have not been designed for them.

---

## 3. Recommended Architecture

### 3.1 Guiding principles

- Keep the existing WebView UI, lesson format, checker, storage, and TTS queue.
- Add capabilities behind the existing `window.DC` bridge rather than replacing the app shell.
- Keep the app offline-first and permission-minimal.
- Never assert recognition without a confidence check.
- Treat the camera and microphone as child-triggered, parent-controlled tools.
- Preserve the current “no internet permission” property.

### 3.2 Layered design

```text
HTML/CSS screens (app.js, index.html)
        |
        +-- Lesson data (lessons.js) and shape compiler (shapes.js)
        |
        +-- Local checking and photo geometry (ai.js: Coach, ShapeAI, PhotoAI)
        |
        +-- Voice session controller (new js/teacher.js on top of voice.js)
        |
        +-- window.DC bridge (Bridge.kt)
                |
                +-- TTS (existing)
                +-- Camera/gallery file chooser (existing)
                +-- Save/export (existing)
                +-- Vision (new: bundled on-device classifier)
                +-- Speech input (new, optional)
```

### 3.3 New native modules

1. **`VisionBridge` (Kotlin)**
   - Accepts a local image URI or byte array from JS.
   - Runs paper/ink normalization and a bundled classifier.
   - Returns a small JSON result: `{ label, confidence, alternatives, features, coverage, quality }`.
   - Runs off the UI thread.
   - Never uploads the image.

2. **`SpeechInputBridge` (Kotlin, optional phase)**
   - Uses Android `SpeechRecognizer` with `EXTRA_PREFER_OFFLINE` when available.
   - Requires `RECORD_AUDIO` only if this feature is enabled.
   - Returns text plus an explicit `offline | online | unavailable` status.
   - Releases the recognizer after each utterance.
   - Falls back to tap/choice UI when unavailable.

3. **`TeacherSession` (JavaScript)**
   - Owns the lesson script, current step, hint level, and voice state.
   - Calls `Voice.say()` one sentence at a time.
   - Coordinates camera checks and recognition results.
   - Provides `start`, `pause`, `resume`, `repeat`, `mute`, `stop`, and `onCameraResult`.

### 3.4 Recognition strategy

Use a two-stage pipeline:

**Stage A — paper and ink normalization (reuse/extend `PhotoAI`)**
- Detect the paper region and correct perspective when possible.
- Normalize brightness and contrast.
- Extract the ink mask.
- Produce a clean line-art crop on a fixed canvas (for example 224×224 or 256×256).
- Reuse the existing quality checks so bad photos are rejected before inference.

**Stage B — semantic classification (new, bundled model)**
- A small CNN classifier trained on:
  - Child-like line drawings.
  - Photos of paper drawings under varied lighting, rotation, crop, and paper color.
  - The target label set: animals, birds, fruits, vehicles, flowers, basic shapes, uppercase letters, and digits.
- Recommended model family: MobileNetV3-Small or EfficientNet-Lite0, quantized to int8 or float16, bundled in `assets/`.
- Input: normalized line-art crop, optionally plus a thin-stroke/color channel.
- Output: label probabilities over the supported set.
- Confidence policy:
  - High confidence and margin: say the likely object.
  - Medium confidence: offer two choices (“Is it a cat or a dog?”).
  - Low confidence: do not guess; ask for a clearer photo or more detail.
- Use the existing lesson step codes as a secondary signal when the photo was taken inside a known lesson. For example, if the lesson is “Draw a cat” and the visual features match the lesson’s circle/ears/whiskers, the app can give lesson-specific feedback even when the general classifier is uncertain.

**Stage C — child-friendly feedback**
- Combine classifier confidence, paper quality, ink coverage, and lesson objectives.
- Give one observation and one suggestion, never a grade.
- Prefer “I can see a big round head!” over “Correct” or “Wrong”.

### 3.5 Why native inference rather than pure JavaScript

- TFLite/MediaPipe native inference is faster and more power-efficient on low-end Android devices.
- The WebView already handles UI and light CV; heavy inference belongs off the UI thread.
- Native code can access the model file from `assets/` without network access.
- The JS layer can still own all child-facing wording and lesson logic.

### 3.6 Data flow for a camera check

```text
Child taps “Check my paper”
  -> existing file chooser / camera intent
  -> image URI returned to WebView
  -> JS asks DC.vision.analyze(uri, lessonId)
  -> native decodes, normalizes paper/ink, runs classifier
  -> JSON result returns to JS
  -> TeacherSession chooses one sentence + optional question
  -> Voice.say(sentence) and show overlay/feedback
  -> result stored locally only if the parent allows retention
```

---

## 4. Android Libraries and Dependencies

The project currently has no Android SDK configured (`local.properties`, `ANDROID_HOME`, and `ANDROID_SDK_ROOT` are absent), so versions below must be pinned and verified when the SDK is available.

### 4.1 Required for the recommended design

| Purpose | Candidate | Notes |
|---|---|---|
| On-device inference | TensorFlow Lite (`org.tensorflow:tensorflow-lite`, plus `tensorflow-lite-support` if useful) | Bundle the `.tflite` model in `assets/`; no network. Pin a version compatible with the project’s compile SDK. |
| Optional GPU acceleration | `tensorflow-lite-gpu` | Only if testing shows a benefit; keep a CPU fallback. |
| Image decode/rotation | Android `BitmapFactory`, `ExifInterface` | Avoid adding a large image library. |
| Optional in-app camera preview | AndroidX CameraX (`camera-core`, `camera-camera2`, `camera-lifecycle`, `camera-view`) | Only needed if replacing the system camera intent with a custom preview. The existing intent flow can remain. |
| Existing file sharing | AndroidX `FileProvider` | Already configured in `res/xml/file_paths.xml`. |
| Existing TTS | Android `TextToSpeech` | Already implemented in `Bridge.kt`. |
| Optional speech input | Android `SpeechRecognizer` / `RecognizerIntent` | Requires `RECORD_AUDIO` only when enabled; offline availability is device-dependent. |
| Testing | JUnit, AndroidX Test, Espresso | For bridge, model, and permission tests. |

### 4.2 Alternatives considered

- **ML Kit Image Labeling / Object Detection:** convenient but some configurations depend on Google Play services and model downloads. That conflicts with the offline-first, no-internet design unless a bundled-model variant is proven to work fully offline.
- **MediaPipe Tasks (Vision):** viable for bundled `.task` models and image classification; adds a larger dependency and model packaging work.
- **Cloud vision APIs:** rejected. They require internet permission and upload children’s photos.
- **Pure JavaScript model runtime:** possible, but slower and harder to keep within WebView memory limits on low-end devices.

### 4.3 Manifest and packaging constraints

- Keep `INTERNET` absent unless a future, explicit parent-approved online feature is added.
- Add `RECORD_AUDIO` only in the phase that actually enables speech input.
- Do not add advertising, analytics, crash-reporting, or account SDKs that can create network traffic or collect identifiers.
- Verify the merged manifest after adding dependencies to ensure no library silently adds `INTERNET` or unnecessary permissions.
- Model assets increase APK size. A quantized MobileNetV3-Small model should be in the single-digit-to-low-teens MB range; confirm the final size before release.

---

## 5. Camera Workflow

### 5.1 Child-facing flow

1. Child finishes or pauses a lesson and taps **“📸 Check my paper drawing”**.
2. The photo screen shows:
   - The lesson reference drawing.
   - “Take a photo of your paper!”
   - A short tip: paper flat, near a window, fill the frame.
3. Child taps **“📸 Take a photo”** or **“🖼️ Choose a photo”**.
4. The phone camera or gallery opens. This is already implemented through the WebView file chooser and `FileProvider`.
5. After selection, the app shows a preview and a simple quality state:
   - “Great photo!”
   - “It’s a bit dark. Try near a window.”
   - “I can’t see the lines. Move a little closer.”
6. The child taps **“Check it”**.
7. The app shows a side-by-side view: the lesson reference and the child’s photo with an optional ink overlay.
8. The voice teacher gives one observation and one next step.

### 5.2 Parent-facing controls

In the grown-ups area:

- Camera checks: on/off.
- Keep photos after checking: on/off (default off or “ask each time”).
- Delete all photos.
- Voice input: on/off (only if speech input is implemented).
- Voice speed and repeat: already present in settings.

### 5.3 Quality and failure handling

Reuse `PhotoAI`’s existing thresholds and add explicit states:

| Condition | Child-facing message | Action |
|---|---|---|
| Too dark | “It’s a bit dark. Try near a window.” | Retake |
| Too bright/flat | “The paper is very bright. Try another spot.” | Retake |
| Blurry | “Let’s try again. Hold still!” | Retake |
| No paper/ink found | “I can’t see the drawing. Fill the photo with your paper.” | Retake or use gallery |
| Very low recognition confidence | “I’m not sure yet. Can you show me again?” | Retake or answer a choice question |
| Camera unavailable | “The camera isn’t open. A grown-up can help.” | Fall back to gallery or on-screen drawing |
| Storage full | “Phone storage is full. A grown-up can make space.” | Keep the drawing on screen; do not lose work |

### 5.4 Camera implementation options

- **Keep the current system-camera intent (recommended for v1).** It is already working, avoids a new permission, and respects the child’s device camera app. Add preview, quality feedback, and retake.
- **Add CameraX preview later.** Useful for a guided frame, live paper detection, and a more consistent UI. It requires `CAMERA` permission and more code; treat it as a later enhancement, not a prerequisite.

---

## 6. Image Recognition Workflow

### 6.1 Preprocessing

1. Decode the image with orientation correction.
2. Downscale for analysis while preserving aspect ratio.
3. Detect the paper region; if detection is weak, use the central region.
4. Correct brightness using a local background estimate (integral-image blur, as `PhotoAI` already does).
5. Extract the ink mask with adaptive thresholding and morphological cleanup.
6. Optionally correct perspective using the paper quadrilateral.
7. Produce a centered, padded line-art crop on a fixed square canvas.

### 6.2 Feature extraction

Use a combination of:

- **Learned features:** CNN embedding or class probabilities from the bundled model.
- **Geometric features:** contour count, closed regions, line crossings, symmetry, aspect ratio, circularity, corner count.
- **Coverage features:** how much of the expected lesson strokes are present, using the existing alignment/coverage logic.
- **Color features:** only if the lesson or label set uses color meaningfully; do not penalize a child for choosing different colors.

### 6.3 Recognition and confidence policy

- Return the top label and the top alternatives.
- Require both a minimum probability and a margin over the runner-up before asserting a label.
- If the photo is inside a known lesson, combine the general classifier with lesson-objective coverage.
- If the child’s drawing is abstract or unlike any supported label, say so gently and focus on a visible feature rather than forcing a category.
- Never say “that’s wrong”. Use “I can see…”, “Maybe try…”, “Can you show me…”.

### 6.4 Suggested result schema

```json
{
  "label": "cat",
  "confidence": 0.82,
  "alternatives": [
    { "label": "dog", "confidence": 0.11 }
  ],
  "quality": {
    "lighting": "good",
    "sharpness": "good",
    "paperFound": true,
    "inkFound": true
  },
  "lesson": {
    "lessonId": "cat-1",
    "coverage": 0.74,
    "missingSteps": [2]
  },
  "features": {
    "roundHead": true,
    "ears": 2,
    "whiskers": true
  }
}
```

### 6.5 Supported label set

Start narrow and honest:

- Animals: cat, dog, fish, rabbit, bear, elephant.
- Birds: bird, duck, owl.
- Fruits: apple, banana, orange, strawberry.
- Vehicles: car, bus, train, boat, plane.
- Flowers: flower, sunflower, rose.
- Basic shapes: circle, square, triangle, rectangle, star, heart.
- Uppercase letters: A–Z (or a smaller starter set).
- Digits: 0–9.

Expand only after evaluation shows acceptable accuracy. A smaller label set with reliable confidence is better than a large set that guesses.

### 6.6 Accuracy and honesty

- The app must not claim general-purpose recognition accuracy until it has been tested on real child drawings and photos.
- Report per-label precision/recall at the chosen confidence threshold.
- Track false positives separately from “I’m not sure” outcomes.
- If the model is uncertain, the correct behavior is to ask, not to assert.
- Keep a simple feedback path for a grown-up to mark a result as wrong during testing; do not collect this silently in production.

---

## 7. Voice Interaction Design

### 7.1 Teacher personality

- Warm, calm, patient, and specific.
- Short sentences, one instruction at a time.
- Simple English for ages 3–8.
- Never rushed, never scolding, never sarcastic.
- Praise effort and visible features, not just correctness.
- Use the child’s lesson name and the current step.

### 7.2 Session structure

```text
Greeting
  -> What we will draw
  -> Step 1 instruction
  -> Wait / repeat / show me
  -> Step 2 instruction
  -> ...
  -> Camera check (optional)
  -> Observation + one suggestion
  -> Retry or continue
  -> Celebration
```

### 7.3 Speech rules

- One sentence per utterance.
- Maximum 9 words per sentence, matching the existing lesson-writing rule.
- No “and”, “then”, or “also” in a single instruction.
- Pause naturally between steps.
- Repeat the current instruction on request without restarting the lesson.
- Do not speak over the child or over another utterance.
- If TTS is unavailable, show the same sentence as a subtitle and continue.
- If the child is silent, do not repeatedly prompt; wait, then offer a button.

### 7.4 Controls

- **Repeat** — say the current instruction again.
- **Slow** — use the existing slower rate.
- **Show me** — animate the step.
- **Pause** — stop after the current sentence; do not cut off mid-word.
- **Resume** — continue from the same step.
- **Mute** — silence voice but keep subtitles.
- **Stop** — end the teacher session and return to the lesson.

### 7.5 Camera feedback scripts

Use one observation plus one suggestion:

- “I can see a big round head!”
- “Nice long ears!”
- “Maybe add two eyes.”
- “Try a bigger circle.”
- “I’m not sure yet. Can you show me again?”
- “Is it a cat or a dog?”
- “You worked hard on this!”

Avoid:

- “Wrong.”
- “That’s not a cat.”
- “You missed the eyes.”
- “Try again” with no specific hint.

### 7.6 Optional speech input

If enabled:

- Use push-to-talk or a single tap, not always-on listening.
- Prefer offline recognition when the device supports it.
- Accept a small vocabulary: “yes”, “no”, “again”, “done”, “cat”, “dog”, “apple”, colors, and numbers.
- If recognition is uncertain, show the two most likely choices as buttons.
- Never store raw audio.
- If offline recognition is unavailable, disable the feature with a clear parent-facing explanation rather than silently using the network.

---

## 8. Example Conversations

### 8.1 Welcome

> **Teacher:** “Hello! Let’s draw a cat.”
>
> **Teacher:** “First, draw a big circle.”
>
> **Child:** taps **Show me**.
>
> **Teacher:** “Watch. Big circle.”

### 8.2 Step coaching

> **Teacher:** “Now add two triangle ears.”
>
> **Child:** taps **Again**.
>
> **Teacher:** “Two triangle ears.”
>
> **Child:** draws.
>
> **Teacher:** “Nice ears!”

### 8.3 Camera check — good match

> **Teacher:** “Let’s check your paper.”
>
> **Child:** takes a photo.
>
> **Teacher:** “Great photo!”
>
> **Teacher:** “I can see a round head and two ears.”
>
> **Teacher:** “Maybe add whiskers.”
>
> **Child:** draws whiskers and checks again.
>
> **Teacher:** “I can see whiskers! You worked hard.”

### 8.4 Camera check — uncertain

> **Teacher:** “I’m not sure yet.”
>
> **Teacher:** “Is it a cat or a dog?”
>
> **Child:** taps **Cat**.
>
> **Teacher:** “Okay! Let’s add whiskers.”

### 8.5 Camera check — poor photo

> **Teacher:** “It’s a bit dark.”
>
> **Teacher:** “Try near a window.”
>
> **Child:** retakes.
>
> **Teacher:** “Great photo!”

### 8.6 Object identification game

> **Teacher:** “Draw something that says meow.”
>
> **Child:** draws and photographs it.
>
> **Teacher:** “I think it’s a cat!”
>
> **Teacher:** “Can you add a tail?”
>
> **Child:** adds a tail.
>
> **Teacher:** “Now I see a cat with a tail!”

### 8.7 Completion

> **Teacher:** “You finished your cat!”
>
> **Teacher:** “You drew a head, ears, eyes, and whiskers.”
>
> **Teacher:** “I’m proud of you.”

### 8.8 Speech input fallback

> **Teacher:** “Do you want to draw again?”
>
> **Child:** taps **Yes** because listening is unavailable.
>
> **Teacher:** “Okay! Let’s draw a fish.”

---

## 9. Offline Functionality

### 9.1 What works offline today

- All lessons, drawing, checking, storage, art gallery, backup/restore, and the WebView UI.
- Native TTS if an English voice is installed on the device.
- Paper-photo quality checks and lesson-stroke coverage through `PhotoAI`.
- The app has no internet permission and makes no network requests.

### 9.2 What must remain offline in the new design

- The object-recognition model must be bundled in the APK.
- All child-facing text and voice scripts must be local.
- Photos must stay on the device.
- Recognition results and lesson progress must stay local.

### 9.3 Device-dependent limitations

- **TTS:** if no English voice is installed, the app falls back to subtitles. Some devices require a one-time voice-data download in system settings; the app cannot silently download it without network permission.
- **Speech recognition:** Android’s recognizer may require a network connection or a downloaded offline language pack. The feature must detect and disclose this, and must not break the lesson when unavailable.
- **Camera app:** the system camera app varies by manufacturer; preview quality and file behavior are outside the app’s control when using the intent flow.
- **Model performance:** low-end devices may need a smaller model or a longer inference timeout.

### 9.4 Offline acceptance test

- Put the device in airplane mode.
- Complete a lesson, take a photo, run recognition, hear feedback, save art, and restart the app.
- Confirm no network permission exists in the installed manifest.
- Confirm the model loads from `assets/` and not from a remote source.

---

## 10. Privacy and Child Safety

### 10.1 Principles

- On-device by default.
- No accounts, ads, analytics, or tracking.
- No upload of children’s photos without explicit, informed parent approval.
- No identification of children, faces, age, gender, ethnicity, or any sensitive attribute.
- No always-on camera or microphone.
- Minimal retention and easy deletion.

### 10.2 Camera

- Camera opens only after a child action.
- The app explains why it needs the photo: to check the drawing.
- Photos are used for the current check and stored only if the parent allows it.
- A parent can delete all photos from the grown-ups area.
- Do not analyze faces or people; crop/ignore non-paper regions.
- Do not include a child’s photo in backups unless the parent explicitly exports it.

### 10.3 Microphone (if enabled)

- Off by default.
- Requires parent enablement.
- Uses a single tap or push-to-talk, with a visible listening indicator.
- No background listening.
- No raw audio retention.
- No cloud recognition unless a future, explicit, parent-approved online mode is added.
- If offline recognition is unavailable, the feature stays off rather than silently uploading audio.

### 10.4 Data storage

- Keep the existing local-only storage model.
- Show storage usage and a delete-all option in the grown-ups area.
- Respect the existing caps and quota handling.
- Do not log image contents, labels, or child responses to external services.
- If diagnostic logging is added, keep it local and exclude image data.

### 10.5 Permissions

- Keep `INTERNET` absent.
- Add `RECORD_AUDIO` only with the speech-input phase.
- Add `CAMERA` only if switching to an in-app CameraX preview.
- Re-check the merged manifest after every dependency change.
- Explain each permission in the grown-ups area in plain language.

### 10.6 Store and regulatory considerations

- Design for COPPA/GDPR-K expectations: minimal collection, parental control, deletion, and no behavioral advertising.
- Because the app is local-only, the main risks are device access and accidental export, not server-side collection.
- If any online feature is ever added, it requires a separate privacy review and explicit parent consent.

---

## 11. Implementation Phases

### Phase 0 — Baseline and guardrails

- Confirm the current app builds and the existing camera, TTS, storage, and lesson flows work on a test device.
- Record the installed manifest permissions.
- Add a release checklist item: “no new network permission; no new tracking SDK”.
- Keep the design document and test corpus separate from production assets.

### Phase 1 — Voice teacher session layer

- Add `TeacherSession` on top of the existing `Voice` queue.
- Convert lesson text into a one-sentence-at-a-time script.
- Add repeat, pause, resume, mute, and stop.
- Keep subtitles as the fallback.
- No new permissions.
- Test with TTS ready, no-English, and no-TTS states.

### Phase 2 — Camera UX and feedback polish

- Improve the existing photo screen with preview, quality states, and retake.
- Reuse `PhotoAI` thresholds and messages.
- Add a clear side-by-side result view.
- Ensure the flow works with both camera and gallery.
- No new permissions if the system camera intent is kept.

### Phase 3 — On-device object classifier

- Collect and label a child-drawing photo corpus with consent.
- Train and quantize a small classifier.
- Bundle the model and labels in `assets/`.
- Add `VisionBridge` and the JS wrapper.
- Implement confidence gating and the “not sure” path.
- Evaluate per label and per lighting/rotation condition.
- Keep the feature behind a parent-facing toggle until accuracy is acceptable.

### Phase 4 — Combined learning modes

- **Listen-and-draw:** teacher speaks one step; child draws; camera checks; teacher responds.
- **Object identification:** teacher names a category; child draws and photographs; app identifies or asks.
- **Spoken answers (optional):** child says “yes/no/again” or a label; app falls back to buttons when speech is unavailable.
- Connect camera results to the teacher script and lesson progress.

### Phase 5 — Parent controls, accessibility, and release

- Add grown-ups toggles for camera checks, photo retention, voice input, and recognition.
- Add delete-all-photos and storage status.
- Verify large-text, left-handed, and reduced-motion modes in all new screens.
- Run the full test plan, including airplane mode and low-end devices.
- Update the README, lesson guide, and release checklist.

---

## 12. Testing Plan and Limitations

### 12.1 Functional tests

- Lesson open, step navigation, check, redo, completion, next lesson.
- Camera capture and gallery selection on at least two Android versions.
- Permission denial and “don’t ask again” for camera and microphone.
- TTS ready, no-English, none, and engine-failure states.
- Voice queue: no overlapping speech; repeat/pause/resume/mute/stop.
- Photo quality: dark, bright, blurry, no paper, no ink, rotated, cropped.
- Recognition: each supported label, ambiguous drawings, abstract drawings, non-paper photos.
- Storage: save art, quota full, delete art, backup/restore.
- Grown-ups gate and parent toggles.

### 12.2 Model evaluation

- Build a held-out set of real child drawings photographed on paper.
- Include variation in lighting, paper color, stroke width, rotation, crop, and drawing skill.
- Report per-label precision, recall, and confidence calibration.
- Measure the “I’m not sure” rate separately from wrong assertions.
- Set the confidence threshold from measured results, not intuition.
- Re-evaluate after any model or preprocessing change.

### 12.3 Robustness and performance

- Test on a low-end device with limited RAM and storage.
- Measure inference time and memory for the bundled model.
- Confirm the UI remains responsive during analysis.
- Test airplane mode end to end.
- Confirm the installed manifest has no unexpected permissions.
- Test with large text, left-handed layout, and reduced motion.

### 12.4 Child usability

- Test with a small, consented group of children in the target age range.
- Observe whether instructions are understood after one hearing.
- Check that feedback is encouraging and specific.
- Confirm the child can recover from a bad photo without adult help.
- Confirm no flow pressures the child to keep retrying or to share a photo.

### 12.5 Limitations to state clearly

- Recognition accuracy is not yet demonstrated; it must be measured before release.
- The supported label set is intentionally narrow at first.
- Children’s drawings are highly varied; “not sure” is a valid and expected outcome.
- TTS quality and offline availability depend on the device’s installed voice data.
- Speech recognition may require network or a downloaded offline pack; the feature must degrade gracefully.
- The system camera intent’s preview and behavior vary by manufacturer.
- No Android SDK is configured in this workspace, so Gradle builds and instrumented tests cannot run here yet.
- The app currently has no microphone permission and no speech-recognition code; voice input is a new, optional capability.
- The existing `PhotoAI` checks lesson-stroke coverage, not general object identity; semantic recognition requires the new bundled model.
- No source changes were made for this design; implementation and evaluation remain future work.

---

## Appendix A — Source References

- `app/src/main/java/com/doodlecoach/app/MainActivity.kt` — WebView host, file chooser, camera/gallery, FileProvider, save/export.
- `app/src/main/java/com/doodlecoach/app/Bridge.kt` — `window.DC`, TTS states, English locale priority, haptics, device info.
- `app/src/main/assets/www/voice.js` — TTS queue, native/browser fallback, subtitles, watchdogs.
- `app/src/main/assets/www/ai.js` — `Coach.evaluate`, `ShapeAI`, `PhotoAI` quality/ink/alignment pipeline.
- `app/src/main/assets/www/app.js` — screens, lesson state, photo screen (~463–483), completion/art saving (~430–441), art gallery (~565–593), grown-ups gate (~602–614), Lesson Maker (~797–816).
- `app/src/main/assets/www/lessons.js` — 40 lessons, 200 steps, 120 photo questions, 40 cheers.
- `app/src/main/assets/www/shapes.js` — shape-code to SVG compiler.
- `app/src/main/assets/www/store.js` — IndexedDB/localStorage, caps, quota eviction.
- `app/src/main/assets/www/index.html` — CSP, hidden file inputs, script order.
- `app/src/main/AndroidManifest.xml` — no internet/camera permission; image capture, TTS, and content queries.
- `app/src/main/res/xml/file_paths.xml` — FileProvider paths.
- `README.md`, `LESSON_CATALOG.md`, `END_TO_END_GUIDE.md` — existing product behavior and lesson documentation.

## Appendix B — Existing vs. New Summary

| Capability | Current state | Needed for this design |
|---|---|---|
| Camera photo capture | Implemented via system camera intent | Preview/quality polish, retake, parent controls |
| Gallery import | Implemented | Keep |
| Paper quality checks | Implemented in `PhotoAI` | Reuse and expose child-friendly states |
| Lesson-stroke coverage | Implemented in `PhotoAI` | Reuse as a secondary signal |
| Semantic object recognition | Not implemented | Bundled on-device classifier + confidence policy |
| TTS | Implemented | Add teacher session and camera-feedback scripts |
| Speech input | Not implemented | Optional, parent-controlled, offline-preferred |
| Combined modes | Not implemented | Teacher + camera + lesson integration |
| Local storage/privacy | Implemented, local-only | Add parent retention controls and delete-all |
| Offline operation | Implemented for current features | Keep for model, scripts, and photos |
