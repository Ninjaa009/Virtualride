# Virtual Ride

Single-file web app for indoor riding on a virtual route, recorded as a Strava **Virtual Ride** with a map.

- Load a GPX route, connect a smart trainer over Bluetooth (FTMS, or Cycling Power as fallback) and an optional HR strap.
- Speed comes from a physics model (power, rider + bike weight, grade, CdA, Crr); position moves along the route each second.
- Sim mode sends the route grade to FTMS trainers (scaled by the "difficulty" %).
- Finish saves a FIT file (sport cycling, sub-sport virtual_activity) with GPS points, power, HR and cadence. Upload it on strava.com → + → Upload activity.

## Use on iPad
Web Bluetooth needs HTTPS and a browser that supports it. Open the GitHub Pages URL in **Bluefy** (Safari does not support Web Bluetooth). Keep the screen on while riding; leaving the app can drop the Bluetooth link.
