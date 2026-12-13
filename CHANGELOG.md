# Changelog — Dhanvanth Drawing

All notable changes. Versions follow semantic versioning; every release has a higher `versionCode`.

## [1.2.0] — versionCode 4 — 2026-12-13 — first public release as **Dhanvanth Drawing**
Version name set to 1.2.0 at the owner's request; versionCode 4 is higher than the internal build below, so it installs over it and keeps data.
- New app name everywhere users see it: launcher, splash, home wordmark, Grown-ups → About, exported file names (`Dhanvanth-Drawing-…`).
- New original launcher icon (pencil drawing a rainbow, adaptive + themed/monochrome) and splash screens (Android 12+ system splash + in-app splash).
- About section shows the installed version; backups now say `DhanvanthDrawing` and old DoodleCoach backups still restore.
- Older-WebView layout fallback for the drawing canvas.
- Package id unchanged (`com.doodlecoach.app`): installing over the internal DoodleCoach build keeps all progress and art (verified on emulator).
- Tests: 26-check regression incl. all 40 lessons / 200 steps (headless browser); OnePlus 15 emulator profile (Android 16). Other emulator profiles pending.

## 1.2.0-internal — versionCode 3 — 2026-12-13 (internal build, "DoodleCoach" branding, never published)
- Guided lessons A–E (intro, Pip demo, photo intro, camera staging, photo preview), drawing tools (6 colours, 3 sizes, eraser, undo/redo), confirm-before-save photos, Progress tab with achievements, number-word parent gate, subtitles toggle, full UI redesign.

## [1.1.0] — versionCode 2 — original delivery
- 40 lessons, finger drawing coach, paper photo helper, My Art, backup/restore, Lesson Maker.
