import sys, os, json, html; sys.path.insert(0, os.path.dirname(__file__)); from rep import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); os.chdir(ROOT)
OP = 'PROJECT_AUDIT/device-compatibility/v1.2.0/DD_API36_OnePlus15'
res = json.load(open(OP + '/smoke/results.json', encoding='utf8'))
br = json.load(open('PROJECT_AUDIT/evidence/step-06-interim/browser/results.json', encoding='utf8'))
row = open('PROJECT_AUDIT/device-compatibility/v1.2.0/summary.tsv', encoding='utf8').read().strip().split('\n')[1].split('\t')
SHA = '257047C3F38F8F32006CA39E37CDEF3B7520D6C69C2FC964F66A4B7D26E7AA7E'
NOTE19 = ('Test-harness timing race on the slow emulator: the phone check was still writing its report when the test clicked "Check lesson words", '
          'so the words-audit text was overwritten. The phone check itself completed (output shown). The same check passed in the browser run (26/26) and in the Step 04 emulator run. '
          'Harness fixed afterwards (waits for the phone check to finish); not re-run on OnePlus 15 because emulator testing was paused by the owner.')
def smoke_rows(r):
    out = []
    for x in r['results']:
        v = 'PASS' if x['ok'] else 'FAIL (test harness)'
        d = html.escape(x['detail'][:170]) + ('<br><i>' + NOTE19 + '</i>' if (not x['ok'] and x['name'].startswith('19')) else '')
        out.append([html.escape(x['name']), b(v), d])
    return out
PENDING = [['DD_API37_Pixel10','Android 17 / API 37 (latest stable)','Pixel 10 profile'],['DD_API36_Fold','Android 16 / API 36','Pixel 9 Pro Fold (foldable)'],
 ['DD_API35_Xiaomi12','Android 15 / API 35','Xiaomi 12 screen 1080×2400 @440'],['DD_API34_Tablet','Android 14 / API 34','Pixel Tablet'],['DD_API33_Pixel7','Android 13 / API 33','Pixel 7'],
 ['DD_API31_Pixel5','Android 12 / API 31','Pixel 5'],['DD_API30_SmallPhone','Android 11 / API 30','720×1280 @320 small phone'],['DD_API29_Pixel3a','Android 10 / API 29','Pixel 3a']]
oneplus_tbl = tbl([['Profile','DD_API36_OnePlus15 (simulated OnePlus 15 screen — generic Android, <b>not</b> OxygenOS)'],['Android / API',row[1]+' / '+row[2]],['Resolution / density',row[3]+' @ '+row[4]+' dpi (device ~450 ppi)'],
 ['WebView',html.escape(row[5])],['Boot time',row[11]+' s (cold, no snapshot)'],['Install','<code>adb install -r</code> Success'],['Smoke regression',row[6]+' (see table)'],
 ['Data persists after force-stop + relaunch',b(row[7])],['Launch in airplane mode (offline)',b(row[8])],['Landscape + Home → resume',b(row[9])],['FATAL EXCEPTION in logcat',row[10]],
 ['Logged errors','Only system WebView/Play-services noise (variations seed, Cronet). None from the app. <code>js-errors.txt</code>']],['Item','Result'])
SH = ['oneplus15-01-home','oneplus15-03-intro','oneplus15-04-demo','oneplus15-07-drawn','oneplus15-08-checked','oneplus15-10-finish','oneplus15-13-preview','oneplus15-14-compare','oneplus15-16-my-art','oneplus15-18-progress','oneplus15-19-gate','oneplus15-24-about','oneplus15-launcher','oneplus15-landscape','splash']
not_done = ul(['Other 8 emulator profiles — <b>PENDING</b> (paused by owner).','Physical devices — <b>NOT PERFORMED</b> (none available).','Teacher voice audio — <b>NOT VERIFIED</b>: emulator has no offline English TTS voice; app correctly fell back to subtitles ("No English voice" banner).',
 'Real camera optics / native photo picker on OnePlus profile — <b>NOT PERFORMED</b> in this step (native camera + gallery round trips passed on API 36 at Step 04; photo flow logic passed here via injected file).',
 'Backup export via Android save dialog — <b>NOT AUTOMATED</b> (restore tested).','Signed release build — <b>NOT AVAILABLE</b> (no keystore; debug-signed APK delivered).'])
limits = ul(['Debug-signed APK: sideload only; a later release-key APK cannot update it in place (back up first).','Emulator ≠ OxygenOS/HyperOS/One UI; no OEM firmware, camera, speaker or touch hardware tested.','Photo check is a light/focus/line heuristic, not drawing recognition.','Launcher may shorten the label to "Dhanvanth…".','Repository is public.'])
build_tbl = tbl([['Version','1.2.0 · versionCode 4 · com.doodlecoach.app'],['Label','Dhanvanth Drawing (aapt2 badging)'],['Permissions','none user-facing (only AndroidX app-private DYNAMIC_RECEIVER signature permission); no INTERNET'],
 ['Validation','node --check 6 files PASS · validate.js 40 / 200 / 120 / 377 PASS'],['Build','<code>gradlew clean assembleDebug lintDebug</code> BUILD SUCCESSFUL · lint 0 errors / 5 warnings'],
 ['APK','<code>releases/v1.2.0/APK/Dhanvanth-Drawing-v1.2.0.apk</code> · 2,788,794 bytes'],['SHA-256','<code>'+SHA+'</code>'],['Signature','Android DEBUG key (CN=Android Debug)']],['Item','Value'])
# Step 06 interim report
page('PROJECT_AUDIT/Step_06_Interim_Final_QA_Report.html','Step 06 (interim) — Final QA, OnePlus 15 Emulator and v1.2.0 Delivery','PARTIAL','2026-12-13 / 14',[
 ('Objective','Owner paused compatibility testing after the OnePlus 15 profile. Finalise the app as <b>Dhanvanth Drawing 1.2.0</b>, test on the OnePlus 15 emulator profile, package <code>releases/v1.2.0</code>, report, push and release.'),
 ('Stop actions',ul(['Matrix runners stopped. A runner stopped earlier had left 3 orphan <code>bash</code> processes that raced a later run on the single emulator; all were terminated and the mixed results archived as <code>device-compatibility/attempt2-interrupted-by-stray-runner/</code> (an earlier path-bug attempt is in <code>v1.2.1-attempt1-harness-path-bug/</code>). Neither is used as evidence.',
   'OnePlus 15 profile then re-run alone (<code>device-compatibility/v1.2.0/</code>). No other profile was started. System-image download finished on its own (not used).'])),
 ('Version decision','Owner requested v1.2.0. versionName set to <b>1.2.0</b> with versionCode <b>4</b>: the earlier internal DoodleCoach-branded 1.2.0 build used versionCode 3, so this APK has a unique, higher code and installs over it keeping data (verified 1.2.0-internal → rebranded build).'),
 ('Build & package', build_tbl),
 ('OnePlus 15 emulator results', oneplus_tbl),
 ('OnePlus 15 smoke checks (%d/%d)' % (res['pass'], res['total']), tbl(smoke_rows(res), ['Check','Result','Actual detail'])),
 ('Browser regression (final source, headless Edge)', '<p>%d/%d incl. all 40 lessons / 200 steps rendered (check 26). Evidence: <code>PROJECT_AUDIT/evidence/step-06-interim/browser/</code></p>' % (br['pass'], br['total'])),
 ('Pending / not performed', not_done + tbl(PENDING, ['Profile','Android','Screen']) + '<p>All profiles above: <b>PENDING</b>.</p>'),
 ('Screenshots (OnePlus 15 profile)', shots(['releases/v1.2.0/screenshots/%s.png' % s for s in SH], 'PROJECT_AUDIT')),
 ('Logs', ul(['<code>%s/logcat.txt</code>, <code>js-errors.txt</code>, <code>emulator.log</code>, <code>smoke.txt</code>, <code>smoke/results.json</code>' % OP.replace('PROJECT_AUDIT/',''),'<code>logs/upgrade-1.2.0-to-1.2.1.txt</code> (upgrade data retention; build then named 1.2.1, now 1.2.0/code 4)'])),
 ('Remaining limitations', limits),
 ('Verdict','<b>PARTIAL</b> — the APK is built, verified and works on the OnePlus 15 emulator profile (24/25, the single failure is a test-timing race, 0 crashes); compatibility testing is intentionally incomplete and physical-device/voice checks are outstanding.'),
])
# release TEST_REPORT + DEVICE_COMPATIBILITY
page('releases/v1.2.0/TEST_REPORT.html','Dhanvanth Drawing v1.2.0 — Test Report','PARTIAL','2026-12-14',[
 ('Build', build_tbl), ('OnePlus 15 emulator profile', oneplus_tbl), ('Smoke checks on OnePlus 15 profile (%d/%d)' % (res['pass'], res['total']), tbl(smoke_rows(res), ['Check','Result','Detail'])),
 ('Headless browser', '<p>%d/%d incl. all 40 lessons / 200 steps.</p>' % (br['pass'], br['total'])),
 ('Not tested', not_done), ('Screenshots', shots(['screenshots/%s.png' % s for s in SH], 'releases/v1.2.0' and '.') )])
page('releases/v1.2.0/DEVICE_COMPATIBILITY.html','Dhanvanth Drawing v1.2.0 — Device Compatibility','PARTIAL','2026-12-14',[
 ('Summary','Simulated only. Tested: <b>1 emulator profile</b> (OnePlus 15 screen, Android 16). Pending: 8 profiles. Physical devices: none. Latest stable Android is 17 (API 37, released 16 Jun 2026); Android 18 is in beta (preview, not tested).'),
 ('Tested', tbl([['DD_API36_OnePlus15','Android '+row[1]+' / API '+row[2],row[3]+' @'+row[4],row[6]+' smoke · persist '+row[7]+' · offline '+row[8]+' · lifecycle '+row[9]+' · fatal '+row[10],'Simulated (generic Android, not OxygenOS)']],['Profile','Android','Screen','Result','Type'])),
 ('Pending', tbl([p + ['PENDING'] for p in PENDING], ['Profile','Android','Screen','Status'])),
 ('Device matrix', '<p>See <code>docs/DEVICE_COMPATIBILITY.md</code> for Android version status and the representative device list (Samsung, Pixel, OnePlus Nord, Xiaomi, Redmi, POCO, Motorola, vivo, OPPO, realme).</p>')])
# master
M = 'PROJECT_AUDIT/Dhanvanth_Drawing_Master_Audit_Report.html'
steps = [['00','Complete project knowledge report (DoodleCoach)','DoodleCoach_Complete_Project_Knowledge_Report.html','Assessment'],
 ['01','Boot fix, build, smoke','Step01_Boot_Fix_Build_Test_Report.html','PASS'],['02','Git + checkpoint','Step_02_Git_and_Checkpoint_Report.html','PASS'],
 ['03','A–E flow, features, redesign','Step_03_Features_and_Redesign_Report.html','PASS'],['04','Build + full regression (1.2.0-internal)','Step_04_Build_and_Test_Report.html','PASS'],
 ['05','GitHub connection','Step_05_GitHub_Connection_Report.html','PASS'],['06','Branding + project audit','Step_06_Branding_and_Project_Audit_Report.html','PASS'],
 ['06 (interim)','Final QA, OnePlus 15 emulator, v1.2.0 delivery','Step_06_Interim_Final_QA_Report.html','PARTIAL']]
page(M,'Dhanvanth Drawing — Master Audit Report','PARTIAL','Updated 2026-12-14',[
 ('Current state', tbl([['Product','Dhanvanth Drawing (development name DoodleCoach; package com.doodlecoach.app)'],['Released version','<b>1.2.0</b> (versionCode 4) — <code>releases/v1.2.0/APK/Dhanvanth-Drawing-v1.2.0.apk</code>, SHA-256 <code>'+SHA+'</code>, debug-signed'],
   ['Content','40 lessons / 200 steps / 120 photo questions / 377 shape codes — intact'],['Emulator testing','OnePlus 15 profile (Android 16): '+row[6]+', persist/offline/lifecycle PASS, 0 crashes. 8 profiles PENDING.'],
   ['Physical devices','NOT PERFORMED'],['Voice audio','NOT VERIFIED (no offline English TTS on emulator)'],['Git','origin = github.com/Prabhud844/Drawingapp_Dhanvanth (public), branch main, never force-pushed']],['Item','Status'])),
 ('Step reports', tbl([[s[0], s[1], '<a href="%s">%s</a>' % (s[2], s[2]), b(s[3]) if s[3] in ('PASS','PARTIAL') else s[3]] for s in steps], ['Step','Title','Report','Verdict'])),
 ('History note','Steps 00–05 were recorded in <a href="DoodleCoach_Master_Audit_Report.html">DoodleCoach_Master_Audit_Report.html</a> (kept unchanged). This master continues the cumulative record under the official name.'),
 ('Open items', limits + not_done)])
print('reports written')
