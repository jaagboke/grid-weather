# Grid Weather front end (live + any day)

The browser now fetches each day straight from the NESO Carbon Intensity API and
Elexon, and builds the frames itself. No backfill, no frame files, nothing left running on your Mac.

## Install

    cd ~/Projects/grid-weather/web
    unzip -o ~/Downloads/grid-weather-web.zip
    npm run dev

- http://localhost:5173/                    Live (today so far, refreshes every 5 minutes)
- http://localhost:5173/?date=2025-01-24    Replay any day

`public/regions.geojson` must still be there (it is if you followed the earlier steps).
`public/frames/` is no longer used by the site; you can delete it.

## Files

- index.html        page layout
- src/data.ts       fetches both APIs, works out UK days (46/48/50 half-hours), builds frames
- src/main.ts       live vs replay, playback, live refresh
- src/map.ts        regions, interconnector arrows, wind streaks
- src/panel.ts      "Right now" panel and 3-hourly strip
- src/ticker.ts     rules that write the ticker sentence
- src/colours.ts    carbon colour scale
- src/types.ts      shape of a day and a frame
- src/style.css     styling
- public/famous.json  the "Famous days" shortcuts (edit freely)

## If the browser blocks Elexon

If a day fails with "Couldn't reach the data APIs from this browser", the API is refusing
requests from web pages (CORS). The fix is a tiny Cloudflare Worker that forwards the request;
then put its address in `web/.env`:

    VITE_ELEXON_API=https://<your-worker>.workers.dev
