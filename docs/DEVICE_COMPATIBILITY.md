# Device & Android Version Compatibility — Dhanvanth Drawing

**All testing was simulated (emulators + headless browser). No physical devices were tested.**
Emulators run Google's generic Android (AOSP + Google APIs); they do **not** reproduce OxygenOS, HyperOS, One UI,
Funtouch/OriginOS, ColorOS, realme UI or My UX, nor real cameras, speakers, touch panels or OEM battery/RAM policies.
Results per emulator: see `releases/<version>/DEVICE_COMPATIBILITY.html` and `PROJECT_AUDIT/device-compatibility/`.

## Android versions (checked 2026-12-13 against developer.android.com and the SDK Manager catalogue)
| Android | API | Status (Dec 2026) | Emulator image used (x86_64) | Google APIs | Play image exists | App support |
|---|---|---|---|---|---|---|
| 18 | — | **Preview** (Beta 1, 4 Dec 2026) — not tested as stable | — | — | — | not targeted |
| 17 | 37 | **Latest stable** (released 16 Jun 2026; QPR images 37.1/37.2 also listed) | android-37.0 google_apis | yes | yes | supported (minSdk 26) |
| 16 | 36 | Stable | android-36 google_apis | yes | yes | supported — target SDK |
| 15 | 35 | Stable | android-35 google_apis | yes | yes | supported |
| 14 | 34 | Stable | android-34 google_apis | yes | yes | supported |
| 13 | 33 | Stable | android-33 google_apis | yes | yes | supported |
| 12 | 31 | Stable | android-31 google_apis | yes | yes | supported |
| 11 | 30 | Stable | android-30 google_apis | yes | yes | supported |
| 10 | 29 | Stable | android-29 google_apis | yes | yes | supported |
| 8.0–9 | 26–28 | Stable (old) | not tested | — | — | supported by minSdk 26, untested |

minSdk (26) and targetSdk (36) were **not** changed. Targeting API 37 later would make large-screen resizability mandatory (the app's WebView layout already adapts) — re-test before raising.

## Priority devices (simulated)
| Device | Display | Size | ~Density | Aspect | Android (verified) | Emulator profile |
|---|---|---|---|---|---|---|
| **OnePlus 15** | 2772 × 1272 (1.5K LTPO, up to 165 Hz) | 6.78″ | ~450 ppi → emulator 480 dpi | ~19.6:9 (≈20:9) | Android 16 / OxygenOS 16 at launch (GSMArena; OnePlus product page) | `DD_API36_OnePlus15`: 1272×2772, 480 dpi, API 36 |
| **Xiaomi 12** | 2400 × 1080 | 6.28″ | ~419 ppi → emulator 440 dpi | 20:9 | Launched Android 12 (MIUI 13); latest HyperOS 3 on Android 15 (Gizmochina/GSMArena reports, 2026) | `DD_API35_Xiaomi12`: 1080×2400, 440 dpi, API 35 |

## Representative devices (specs approximate, from public spec sheets; not individually re-verified in this session)
| Brand / series | Example model | Resolution | Size | Approx. Android | Covered by emulator profile |
|---|---|---|---|---|---|
| Samsung Galaxy S | Galaxy S25 | 2340 × 1080 | 6.2″ | 15–16 (One UI 7/8) | DD_API36 / DD_API35_Xiaomi12 (20:9, ~420 dpi) |
| Samsung Galaxy A | Galaxy A56 | 2340 × 1080 | 6.7″ | 15–16 | DD_API35_Xiaomi12 / DD_API33_Pixel7 |
| Google Pixel | Pixel 10 | 2424 × 1080 | 6.3″ | 16–17 | DD_API37_Pixel10 (exact device profile) |
| OnePlus Nord | Nord 5 | 2800 × 1272 | 6.83″ | 15–16 | DD_API36_OnePlus15 |
| Xiaomi flagship | Xiaomi 15 | 2670 × 1200 | 6.36″ | 15–16 | DD_API36_OnePlus15 (1.5K class) |
| Redmi | Redmi Note 14 Pro | 2712 × 1220 | 6.67″ | 14–15 | DD_API36_OnePlus15 / DD_API34 |
| POCO | POCO F7 | 2772 × 1280 | 6.83″ | 15 | DD_API36_OnePlus15 |
| Motorola | Edge 60 | 2712 × 1220 | 6.67″ | 15 | DD_API36_OnePlus15 |
| vivo | V50 | 2392 × 1080 | 6.77″ | 15 | DD_API35_Xiaomi12 |
| OPPO | Reno 14 | 2760 × 1256 | 6.59″ | 15 | DD_API36_OnePlus15 |
| realme | 14 Pro+ | 2800 × 1272 | 6.83″ | 15 | DD_API36_OnePlus15 |
| Small / budget phone | (generic 5″ 720p) | 1280 × 720 | 5″ | 11 | DD_API30_SmallPhone |
| Tablet | Pixel Tablet class | 2560 × 1600 | 10.95″ | 14 | DD_API34_Tablet |
| Foldable | Pixel 9 Pro Fold class | inner 2152 × 2076 | 8″ | 16 | DD_API36_Fold |
