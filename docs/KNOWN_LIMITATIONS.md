# Known Limitations

1. **No physical-device testing** has been done. All Android tests ran on emulators (Google APIs x86_64 images) and in headless Microsoft Edge. Emulators do not reproduce OxygenOS, HyperOS, One UI or other manufacturer firmware, real cameras, touch hardware or speakers.
2. **Teacher voice not heard.** The emulator images have no offline English TTS voice installed, so the app ran in its subtitle fallback. Voice output is NOT VERIFIED.
3. **Debug-signed APK.** Fine for sideloading; not for the Play Store. A later release-signed APK cannot update it without uninstalling (back up first).
4. **Photo check is a heuristic** (light, focus, line coverage). It does not recognise drawings and can be fooled (it accepted the emulator's synthetic camera scene).
5. **Launcher label** may be shortened to "Dhanvanth…" on launchers with narrow grids.
6. **Old WebView versions** (e.g. emulator images for Android 10/11 that cannot update WebView) may show simpler styling (`color-mix()` tints need WebView 111+). Real phones normally update WebView through Google Play.
7. **Backup export** opens the Android save dialog; it was not automated in tests (restore was).
8. **Data lives on the phone only.** Uninstalling or *Clear storage* deletes it — make a backup first.
