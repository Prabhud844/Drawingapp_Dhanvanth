# Privacy and Security

* **No internet:** the manifest declares no `INTERNET` permission; the WebView additionally blocks all network loads, intercepts any non-local request with HTTP 403 and uses CSP `connect-src 'none'`.
* **No other dangerous permissions:** no CAMERA (the phone's camera app takes the photo via an intent), no microphone, no storage, no location. The only manifest entry added by AndroidX is the app-private signature permission `com.doodlecoach.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`.
* **No ads, analytics, tracking, crash reporting, accounts or cloud recognition.** Dependencies: androidx core-ktx, activity-ktx, webkit only.
* **Photos & art** stay in the app's private IndexedDB (JPEG, max 720 px edge). Caps: 120 pictures / 20 MB. The camera hand-off file in `cache/camera` is deleted right after the photo is read and on *Erase everything*.
* **Backups** are written only where the parent chooses (Android save dialog). Cloud backup / device transfer of app data are disabled (`allowBackup=false`, data-extraction and backup rules exclude everything).
* **WebView**: file access off, Safe Browsing and metrics opt-out off/opted out, remote debugging only in debug builds.
* **Restore input is validated** (custom lessons must use known shape codes; emoji field rejects markup).
* **Secrets:** none in the source. Keystores, `keystore.properties` and `local.properties` are git-ignored.
* **Repository visibility:** the GitHub repository is public — source code and commit metadata are readable by anyone.
