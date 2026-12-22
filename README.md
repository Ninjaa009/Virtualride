# Virtual Ride

Indoor riding web app: GPX route on a real map, smart trainer or power meter over Web Bluetooth, recorded as a Strava **Virtual Ride** (FIT, sub-sport virtual_activity).
Open https://ninjaa009.github.io/Virtualride/ in **Bluefy** on iPad (Safari has no Web Bluetooth).

## Files
- `index.html` — layout and styles (instrument-panel UI)
- `core.js` — pure functions: route/physics, NP/TSS/IF, zones, DFA α1, FIT encoder, BLE parsers, intervals.icu workout parser (node-testable)
- `app.js` — controller: Bluetooth, ride loop, workouts, uploads, history, diagnostics
- `vo2.js` — VO₂max estimate, trend, chart and intervals.icu backfill. Treadmill Control (`Ninjaa009/treadmil`) carries an exact copy; both apps share the log `vo2_log` / settings `vo2_cfg` in localStorage (same origin). Change it here first, then copy

## Features
- **Power source:** connect a smart trainer through FTMS (ERG + Sim with grade, Crr, wind) or a standalone power meter through the standard Bluetooth Cycling Power service; auto-reconnect; built-in trainer test (ERG 150 W / Sim 5%)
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

## 3D view
The **3D** button in the header opens a full-screen world built from the loaded route (or an invented loop when riding without one; that scenery is never written to the file). The rider can use a road or a time-trial bike and rides seated, standing or automatically. It is optional and downloads about 5 MB on first use only. `view3d.js` only reads ride state, so recording, ERG/SIM and uploads do not depend on it. If the device cannot keep up it lowers quality in steps and finally returns to the dashboard.

Source is in `3d/src`; rebuild with `cd 3d && npm install && npm run build`.

Credits: three.js (MIT) · human mesh from MakeHuman (CC0) · ground and rock photos from ambientCG (CC0) · leaf and bark images from ez-tree (MIT). Terrain, trees, bike and buildings are generated in code.
