# Grid Weather

Britain's electricity.

**[gridweather.jideagboke.com](https://gridweather.jideagboke.com)**

![Grid Weather showing a live winter afternoon](docs/live.png)

## Why

I work in the electricity industry and most of the public data about the grid ends up as line charts. They're accurate, but they don't give you a feel for what's happening across the country at a given moment.

## What it does

- **Live** shows today so far and checks for new data every five minutes.
- **Replay a day** plays back any past day as a time-lapse, half-hour by half-hour.
- **Tomorrow's forecast** uses NESO's regional forecast and picks out the cleanest three hours of the day.

The map colours each of the 14 DNO regions by carbon intensity. Arrows at the coast show interconnector flows by country, pointing in for imports and out for exports. The ticker along the bottom is generated from the numbers for that half-hour.

## Limitations

- Regional carbon figures are NESO's modelled estimates, not meter readings.
- There's no public forecast for interconnector flows, so the forecast view leaves the arrows out.
- The wind streaks scale with national wind output. They aren't real weather fronts.
- The regional carbon data only goes back a few years, so older dates will show no data.

## Data

Contains BMRS data © Elexon Limited copyright and database right 2026.
Contains data from the National Energy System Operator, licensed under the NESO Open Data Licence.
Region boundaries: NESO, GIS Boundaries for GB DNO Licence Areas.