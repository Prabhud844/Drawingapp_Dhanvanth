import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from rep import *
os.chdir(os.path.join(os.path.dirname(__file__), '..', '..', 'PROJECT_AUDIT'))
S='screenshots/'
page('Step_06_Branding_and_Project_Audit_Report.html','Step 06 — Branding and Project Audit','PASS','2026-12-13',[
('Objective','Audit the project state, then change every customer-facing name from DoodleCoach to <b>Dhanvanth Drawing</b> with original icon and splash, without changing the package id, content or approved UI.'),
('Audit findings (before changes)',tbl([
 ['Version','1.2.0 / versionCode 3 (from <code>app/build.gradle.kts</code>)'],['applicationId','<code>com.doodlecoach.app</code> (kept)'],['Display name','DoodleCoach (<code>res/values/strings.xml</code>)'],
 ['SDK','minSdk 26 · targetSdk 36 · compileSdk 36'],['Toolchain','Gradle 8.14.3 · AGP 8.11.1 · Kotlin plugin 2.1.21 · Java 17 target · JDK 21'],
 ['Dependencies','androidx.core:core-ktx 1.16.0 · activity-ktx 1.10.1 · webkit 1.14.0 (no others)'],
 ['Test folders','<code>app/src/test</code> and <code>app/src/androidTest</code> do not exist; regression is <code>tools/smoke.js</code> (CDP) + <code>tools/validate.js</code>'],
 ['Source vs APK','1.2.0 APK (78DF94AB…) matched source at Step 04; working tree clean at <code>aca9f77</code>'],
 ['Content','40 lessons / 200 steps / 120 photo questions / 377 codes (validator PASS)'],
 ['Open items','No physical-device test; TTS audio unverified; debug signing only; 5 lint warnings (dependency versions)'],
],['Item','Observed'])),
('Branding changes',tbl([
 ['Launcher name','<code>app_name</code> = "Dhanvanth Drawing" (manifest label uses it)'],
 ['Launcher icon','New original adaptive icon: yellow tile, white card, rainbow arcs, purple pencil, star; monochrome layer for themed icons'],
 ['Splash','Android 12+ system splash (<code>values-v31/themes.xml</code>) then an in-app splash: logo + "Dhanvanth Drawing / Let\'s draw together!"'],
 ['Home','Wordmark "DHANVANTH DRAWING" above the greeting (approved layout unchanged)'],
 ['Parent area','New ℹ️ About: name, version from APK (<code>DC.appVersion()</code>), lesson count; privacy note uses the new name'],
 ['Files','Backups <code>Dhanvanth-Drawing-backup-YYYY-MM-DD.json</code> (app id "DhanvanthDrawing"); worksheets/saved art <code>Dhanvanth-Drawing-…</code>; old DoodleCoach backups still accepted'],
 ['Version','1.2.1 / versionCode 4 — 1.2.0 already existed as a built, tested APK, and a changed APK needs a new unique version'],
 ['Not changed','applicationId, Kotlin package, IndexedDB name, theme resource name (internal only)'],
],['Area','Change'])),
('Files modified',ul(['<code>res/values/strings.xml</code>, <code>values/colors.xml</code>, new <code>values-v31/themes.xml</code>','<code>res/drawable/ic_launcher_foreground.xml</code>, new <code>ic_launcher_background.xml</code>, <code>ic_launcher_monochrome.xml</code>; <code>mipmap-anydpi/ic_launcher*.xml</code>','<code>assets/www/index.html</code>, <code>app.js</code>, <code>styles.css</code> (incl. <code>inset</code> fallbacks for old WebViews)','<code>Bridge.kt</code> (appVersion, default save name), <code>MainActivity.kt</code> (log tag)','<code>app/build.gradle.kts</code> (1.2.1 / 4)','<code>tools/smoke.js</code> (checks 24–26), new <code>tools/release/*</code>, <code>tools/emulator-matrix.sh</code>, <code>docs/*</code>, <code>CHANGELOG.md</code>, <code>LICENSE</code>, README header, <code>.gitignore</code> (track <code>releases/**/*.apk</code>)'])),
('Commands & actual results',tbl([
 ['<code>gradlew clean assembleDebug lintDebug</code>','BUILD SUCCESSFUL · lint 0 errors / 5 warnings'],
 ['<code>node tools/smoke.js --all-lessons</code> (headless Edge)','26/26 incl. 40 lessons / 200 steps rendered'],
 ['<code>tools/release/verify-apk.ps1</code>','label "Dhanvanth Drawing", package com.doodlecoach.app, 1.2.1/4, no INTERNET, DEBUG signer'],
 ['Upgrade 1.2.0 → 1.2.1 (emulator API 36)','progress "bee" stars 3 and a My Art item survived; title changed (<code>logs/upgrade-1.2.0-to-1.2.1.txt</code>)'],
 ['Security scan (grep)','no secrets/API keys, no network APIs in web code, no uses-permission, no analytics/ads libs, no keystores tracked'],
],['Command','Actual result'])),
('Screenshots',shots([S+'splash-inapp-api36.png',S+'home-branded-api36.png',S+'launcher-drawer-api36.png',S+'splash-system-api36.png'],'.')),
('Defects / limitations',ul(['Pixel launcher shortens the label to "Dhanvanth…" (grid width). Full name shows in App info, Recents, splash and home. The official name was kept.','Dependency vulnerability database scan not run (no scanner available offline); only 3 AndroidX libraries are used.'])),
])
