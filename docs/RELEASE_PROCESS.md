# Release Process (semantic versioning)

`MAJOR.MINOR.PATCH` — PATCH = fixes/branding, MINOR = new features, MAJOR = breaking changes. **Every release gets a higher `versionCode`.** Released folders are never overwritten.

1. Edit `app/build.gradle.kts`: bump `versionName` and `versionCode`; add a `CHANGELOG.md` section.
2. `.\tools\release\build-release.ps1` — validates content, clean build, lint (and release build when a keystore exists).
3. Run tests: `node tools/smoke.js --out ...` and the emulator matrix `bash tools/emulator-matrix.sh <apk> PROJECT_AUDIT/device-compatibility/vX.Y.Z`.
4. `.\tools\release\package-release.ps1` — creates `releases\vX.Y.Z\` (APK renamed `Dhanvanth-Drawing-vX.Y.Z.apk`, `CHECKSUM\SHA256SUM.txt`, `BUILD_INFORMATION.md`). **Refuses** if the folder exists or the versionCode is not higher.
5. Add `RELEASE_NOTES.md`, `TEST_REPORT.html`, `DEVICE_COMPATIBILITY.html`, `screenshots/`. Commit.
6. `.\tools\release\publish-github.ps1` — pushes `main` (no force), creates tag `vX.Y.Z`, creates the GitHub Release, uploads APK + checksum, then downloads the APK and verifies its SHA-256. Refuses if the tag already exists.

## Release signing (optional, recommended before Play Store)
Debug-signed APKs are fine for sideloading. To create your own release key **on your machine** (choose your own strong password; never commit it):
```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -keystore $HOME\keys\dhanvanth-release.jks -alias dhanvanth -keyalg RSA -keysize 4096 -validity 10000
```
Then create `keystore.properties` next to `settings.gradle.kts` (git-ignored):
```
storeFile=C:/Users/<you>/keys/dhanvanth-release.jks
storePassword=<your password>
keyAlias=dhanvanth
keyPassword=<your password>
```
Back up the `.jks` and passwords safely (password manager + offline copy) — losing them means you can never update apps signed with that key.
**Switching signing keys:** a release-signed APK cannot update a debug-signed install. Families must back up, uninstall, install, restore (see INSTALLATION_GUIDE).
