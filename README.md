# Virtual Ride

Indoor riding web app: GPX route on a real map, smart trainer or power meter over Web Bluetooth, recorded as a Strava **Virtual Ride** (FIT, sub-sport virtual_activity).
Open https://ninjaa009.github.io/Virtualride/ in **Bluefy** on iPad (Safari has no Web Bluetooth).

## Files
- `index.html` — layout and styles (instrument-panel UI)
- `core.js` — pure functions: route/physics, NP/TSS/IF, zones, DFA α1, FIT encoder, BLE parsers, intervals.icu workout parser (node-testable)
- `app.js` — controller: Bluetooth, ride loop, workouts, uploads, history, diagnostics
- `tiles.js` — tiles view
- `vo2.js` — VO₂max estimate, trend, chart and intervals.icu backfill. Treadmill Control (`Ninjaa009/treadmil`) carries an exact copy; both apps share the log `vo2_log` / settings `vo2_cfg` in localStorage (same origin). Change it here first, then copy

## Features
- **Power source:** connect a smart trainer through FTMS (ERG + Sim with grade, Crr, wind) or a standalone power meter through the standard Bluetooth Cycling Power service; built-in trainer test (ERG 150 W / Sim 5%)
- **ERG that lets the legs recover:** cadence under 50 rpm for 2.5 s, a pause or the start asks the trainer for easy watts (40 % FTP); once cadence is back at 60 rpm the target returns over 15 s. Can be switched off under Recording. Logic: `VR.ergEase`, test: `node --test test/erg.test.cjs`
- **Reconnect:** a lost trainer, power meter or strap is retried 40 times (about 5 minutes), and again on START or when the app comes back to the front
- **Pedal balance:** when the power meter sends it (Cycling Power Measurement, flag bit 0): 10 s and ride average under the watts, per lap in the summary, and in the FIT file per second, lap and session. `?` means the meter does not say which leg its number is. Pedal smoothness and torque effectiveness have no field in that Bluetooth profile. เมนู → ตรวจระบบ lists what the connected meter really sends. The M5 bridge does not pass balance on
- **Tiles view (TILES in the header):** big numbers in the manner of a bike computer, three pages (swipe or tap). − and + show fewer or more of the page's list, so the numbers grow or shrink. แก้ไข or a long press: drag to reorder, tap to swap, × to take off. Metrics, layout and settings (`vr_tiles`) are in `tiles.js`; a new metric is one line in `M`. Test: `node --test test/tiles.test.cjs`
- **Everything the power meter sends:** all fields of the Cycling Power Measurement packet are read (torque, largest and smallest force, torque and angle, dead spots, energy) and the battery level. They are recorded each second and written to the FIT file as named developer fields (`VR.EXT`), only when the meter sends them
- **HR strap:** HR + RR intervals → live DFA α1 (2-min window); RR written to FIT (HRV messages)
- **Speed model:** m·1.03·dv/dt = 0.976·P/v − m·g·(sinθ + Crr·cosθ) − ½·ρ·CdA·v²
- **Routes:** GPX upload, Strava Routes import, on-device library, or ride with no route (no GPS in file); 1 km grade-ahead strip
- **Workouts:** intervals.icu planned rides (ERG, ±5%, skip), auto-lap per step, 3-2-1 beeps, HR-cap alert parsed from the plan
- **Recording:** auto-pause, manual laps (button / L key), crash backup + restore, every finished ride kept on device (IndexedDB)
- **Summary:** NP, IF, TSS, best 5 s/1/5/20 min, power + HR zones, α1-vs-HR fit with HR at α1 = 0.75, lap table
- **Upload:** Strava (OAuth, then set to VirtualRide) and intervals.icu (API key), with retry from history

## Setup for uploads
Keys are stored only in that browser (localStorage), never in this repo.
- **Strava:** strava.com/settings/api → Authorization Callback Domain `ninjaa009.github.io`; paste Client ID + Secret; tap "เชื่อมต่อ Strava" (scope read, read_all, activity:write).
- **intervals.icu:** Athlete ID + API key from Settings → Developer Settings. "ดึง FTP · LTHR · น้ำหนัก" syncs ride settings.
If intervals.icu already syncs from Strava, upload to Strava only to avoid duplicates.

## Apple Watch through an M5Stack Atom Lite
`m5/` holds a small bridge: power meter or smart trainer -> board -> Apple Watch and Virtualride. Both see a Bluetooth power meter with power, cadence and a speed that the board works out with the formula of `VR.step` on a flat road (weights, CdA and Crr are set on `m5/ui.html`). Heart rate is not sent.

Choose the source once on `m5/ui.html` (Web Bluetooth, or Web Serial over the cable; the board needs no Wi-Fi); it is remembered. The board feeds the watch without the app. With a smart trainer it also shows itself as one: in Virtualride pick **VRide M5** under Smart Trainer and ERG and slope commands are passed on. If the app leaves, the trainer is reset after 8 s. Hold the button for 5 s to forget the trainer. `test/sim.cpp` runs the real `main.cpp` against a pretend radio (`g++ -std=c++17 -Itest/fake test/sim.cpp`). Install it from `m5/` on the live site with Chrome or Edge on a computer (ESP Web Tools, Apache-2.0, copy in `m5/ewt`). Source: `m5/firmware` (`pio run`; packet test: `g++ -std=c++17 test/test.cpp`). After a build, merge bootloader 0x1000, partitions 0x8000, boot_app0 0xe000 and firmware 0x10000 into `m5/vride-atom-lite.bin` with `esptool merge_bin`, and raise the version in `m5/manifest.json`.

### The board's screen as an Android app
`android/` is VRide M5, a small native app (Android 6 or later, plain Java, no libraries) with a black-on-white screen for e-ink readers. It connects to the board, shows power, cadence and speed, and has the settings of `m5/ui.html` (same JSON lines and commands). It is no sensor itself: the board feeds the watch and the iPad with or without it. Up to 1.3 it was a bridge of its own; that is in the git history. Build with `android/build.sh`; raise `VC` and `VN` for every release and sign with the same key, which is not in this repository. `android/test` runs it in Robolectric.

## 3D view
The **3D** button in the header opens a full-screen world built from the loaded route (or an invented loop when riding without one; that scenery is never written to the file). Use the bike menu to switch between Road, TT, Triathlon and Canyon TT. The original three bikes support seated, standing and automatic posture. The optional 3D view downloads about 13 MB on first use. `view3d.js` only reads ride state, so recording, ERG/SIM and uploads do not depend on it. If the device cannot keep up it lowers quality in steps and finally returns to the dashboard.

### Demo
Press **DEMO** in the 3D view, or open the page with `?demo`. The rider goes through ten scenes by itself (foot down, start, seated, oncoming traffic, standing, drone, group, overtaking, coasting, braking); the camera follows the scenes until you pick one, and the time of day changes on every lap. It shows the frame rate, keeps its own speed and distance, and never records. Starting a real ride ends it.

### Canyon TT
Open **3D → จักรยาน → Canyon TT**. Choose **กล้อง: ข้าง** for a drivetrain view. The bike choice is saved on the device. Canyon TT is ridden in the aero tuck; when you stop, the rider sits up, takes the lower bar and puts a foot down. Switch to another bike to restore the previous posture control.

- `3d/assets2/TT_Bike.glb` loads on first selection (about 1.3 MB). The rider is the app's own, fitted to this bike's saddle, pedals and bars by `FIT` in `3d/src/canyon.js`; `TT_Rider.glb` is no longer loaded. If a download fails, you can keep riding and retry from the menu.
- The bike's `Pedal_Loop` clip and the rider's legs follow one crank angle. Live cadence controls leg speed. Zero rpm stops the cranks. When cadence data is unavailable and power exceeds 5 W the display animates at 80 rpm. Wheel rotation follows simulated speed independently, including while coasting.
- Run `cd 3d && npm install && node --test test/canyon.test.mjs` with Node 24 to check the shipped models, pedal alignment, coasting and loading retries.

If the picture stays black (a GPU driver that dislikes ambient occlusion), the view notices within a second, switches to a safe mode and remembers it (`safe` in the `vr_3d` setting). The terrain shader uses 14 of the 16 textures a phone or tablet allows; pack new maps into the `ground_n` array instead of adding samplers. When files in `3d/assets2` change, rename the folder: Bluefy keeps old copies.

Source is in `3d/src`; rebuild with `cd 3d && npm install && npm run build`.

Credits: three.js (MIT) · human mesh, skin, eyes and brows from MakeHuman (CC0) · skies, trees, bushes, rocks, walls and roadside props built from Poly Haven scans (CC0) · asphalt, ground, limestone, foliage and fabric photos from ambientCG (CC0) · bird by pistachio, OpenGameArt (CC0) · cattle, people, tuk-tuk, motorcycles, pickup, food stalls and temple from Mint, mint.gg (CC0, AI-generated, simplified here). Terrain, houses, road signs and the original three bikes are generated in code. The Canyon TT bike is a custom model built from the supplied reference images.

### Room temperature and humidity with Atom Lite
Firmware 1.4 reads a Grove SHT3x or SHT4x at 0x44/0x45 on SDA 32 and SCL 26. Use a Grove module rated for the port’s 5 V supply, or power a bare sensor according to its datasheet. It detects the measurement protocol, checks both CRCs, and notifies °C and %RH every five seconds via Environmental Sensing (181A). In Devices select **เชื่อมต่อ M5 · SHT**, then long-press a tile and select ROOM TEMP or HUMIDITY. The climate connection works independently of trainer selection. Fresh measurements are also saved during coasting and exported in FIT developer fields. After 15 seconds without updates the tiles and recordings mark values missing.
