# Grid Weather

Britain's electricity.

**[gridweather.jideagboke.com](https://gridweather.jideagboke.com)**

![Grid Weather showing a live winter afternoon](docs/live.png)

## Why

I work in the electricity industry and most of the public data about the grid ends up as line charts. They're accurate, but they don't give you a feel for what's happening across the country at a given moment. I wanted something closer to the TV weather: a map of Britain, a clock, and a sentence telling you what's going on.

It turned out to be a good way to see things that are hard to spot in a chart. On a windy winter day Scotland sits at almost zero carbon while South Wales is the dirtiest part of the country, and Britain can be exporting power to France while burning gas.

## What it does

- **Live** shows today so far and checks for new data every five minutes.
- **Replay a day** plays back any past day as a time-lapse, half-hour by half-hour.
- **Tomorrow's forecast** uses NESO's regional forecast and picks out the cleanest three hours of the day.

The map colours each of the 14 DNO regions by carbon intensity. Arrows at the coast show interconnector flows by country, pointing in for imports and out for exports. The ticker along the bottom is generated from the numbers for that half-hour.

![A replay of Storm Éowyn, 24 January 2025](docs/storm.gif)

## How it works

There's no backend. When you open a day, the browser calls two public APIs:

- the [NESO Carbon Intensity API](https://carbonintensity.org.uk) for regional carbon intensity and fuel mix, actual and forecast
- [Elexon Insights](https://developer.data.elexon.co.uk) (the FUELHH dataset) for generation by fuel type and interconnector flows

It joins them on timestamp, groups the fuels into plain categories, merges the three French interconnectors into one arrow, and builds a frame for every half-hour. The map is drawn with D3 using NESO's DNO licence area boundaries. They're already in British National Grid coordinates, so no map projection is needed. The data just gets scaled to fit.

The front end is TypeScript and Vite, hosted on Cloudflare Pages.

The `pipeline/` folder is the Python version I built first. It pulls the same data into DuckDB, which is still useful for analysis, but the site doesn't depend on it.

## Things that were harder than they looked

**Days aren't always 48 half-hours.** A UK day is 46 half-hours when the clocks go forward and 50 when they go back. In summer it also starts at 23:00 UTC the night before. Elexon works in UK settlement days and the carbon API works in UTC, so everything has to be converted to UK midnight first.

**The carbon API returns one half-hour too many.** Ask it for a day and you also get the half-hour that ends at midnight, so the first frame would be 23:30 the night before. Easy to fix once you notice it.

**Elexon's wind and solar numbers aren't the whole picture.** FUELHH only covers generation metered on the transmission network. Wind and solar farms connected to the local distribution networks aren't in it, which is why the panel shows solar as a percentage from NESO's estimate rather than a GW figure.

**Region names don't match between datasets.** NESO's boundaries say "North Wales, Merseyside and Cheshire" and the carbon API says "North Wales & Merseyside". I joined them on licence area ID instead (the first two digits of an MPAN), which is safer anyway.

**The newest half-hour on a live day.** NESO publishes a little before Elexon, so for a few minutes the latest half-hour has carbon data but no generation figures. Live mode waits for both rather than showing an empty panel.

## Limitations

- Regional carbon figures are NESO's modelled estimates, not meter readings.
- There's no public forecast for interconnector flows, so the forecast view leaves the arrows out.
- The wind streaks scale with national wind output. They aren't real weather fronts.
- The regional carbon data only goes back a few years, so older dates will show no data.

## Running it locally

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:5173. Add `?date=2025-01-24` to replay a day, or `?forecast` for tomorrow.

The map file `web/public/regions.geojson` is built from NESO's DNO licence area boundaries:

```bash
python pipeline/prepare_boundaries.py
npx mapshaper data/interim/regions_tagged.geojson -simplify 2% keep-shapes \
  -o web/public/regions.geojson precision=10 format=geojson
```

![The site on a phone](docs/mobile.png)

## Data

Contains BMRS data © Elexon Limited copyright and database right 2026.
Contains data from the National Energy System Operator, licensed under the NESO Open Data Licence.
Region boundaries: NESO, GIS Boundaries for GB DNO Licence Areas.