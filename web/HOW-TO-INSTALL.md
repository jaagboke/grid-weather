# Grid Weather web app: full install

This zip is the complete `web` folder (package.json included). It does NOT include
the map boundaries file; you generate that from your own data in step 3.

## 1. Put the old folder aside (don't delete it yet)

    cd ~/Projects/grid-weather
    mv web web-old

## 2. Unzip and install

    cd ~/Projects/grid-weather
    unzip ~/Downloads/grid-weather-web.zip -d web
    cd web
    npm install

## 3. Make the map file

    cd ~/Projects/grid-weather
    npx mapshaper data/interim/regions_tagged.geojson -simplify 2% keep-shapes \
      -o web/public/regions.geojson precision=10 format=geojson

## 4. Run

    cd ~/Projects/grid-weather/web
    npm run dev

- http://localhost:5173/                    Live (today so far, refreshes every 5 minutes)
- http://localhost:5173/?date=2025-01-24    Replay any day

When it works: `rm -rf ~/Projects/grid-weather/web-old`

## Files

- package.json, tsconfig.json   project setup (Vite + TypeScript + D3)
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

If you see "Couldn't reach the data APIs from this browser", the API is refusing requests
from web pages (CORS). The fix is a small Cloudflare Worker that forwards the request;
then put its address in `web/.env`:

    VITE_ELEXON_API=https://<your-worker>.workers.dev
