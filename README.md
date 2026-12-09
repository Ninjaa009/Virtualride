# Virtual Ride

Single-file web app for indoor riding on a virtual route, recorded as a Strava **Virtual Ride** with a map.

- Load a GPX route, connect a smart trainer over Bluetooth (FTMS, or Cycling Power as fallback) and an optional HR strap.
- Speed comes from a physics model (power, rider + bike weight, grade, CdA, Crr); position moves along the route each second.
- Sim mode sends the route grade to FTMS trainers (scaled by the "difficulty" %).
- Finish saves a FIT file (sport cycling, sub-sport virtual_activity) with GPS points, power, HR and cadence. Upload it on strava.com → + → Upload activity.

## Use on iPad
Web Bluetooth needs HTTPS and a browser that supports it. Open the GitHub Pages URL in **Bluefy** (Safari does not support Web Bluetooth). Keep the screen on while riding; leaving the app can drop the Bluetooth link.

## Auto-upload (Strava / intervals.icu)
Keys are entered in the app's settings and stored only in that browser (localStorage), never in this repo.
- **Strava:** create an API app at strava.com/settings/api with Authorization Callback Domain `ninjaa009.github.io`, paste Client ID + Secret, tap "เชื่อมต่อ Strava" once.
- **intervals.icu:** paste Athlete ID and API key from intervals.icu Settings → Developer Settings.
If intervals.icu already syncs from Strava, upload to Strava only to avoid duplicates.
