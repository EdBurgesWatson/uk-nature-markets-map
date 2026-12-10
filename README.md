# UK Nature Markets Map

A free, independent map of UK nature market projects, built from official public registers. Live at [naturemarketsmap.co.uk](https://naturemarketsmap.co.uk).

## What it does
- **For developers:** shows every registered biodiversity gain site in England. Enter a postcode to see each site's spatial risk multiplier under the statutory biodiversity metric. Area and hedgerow units use planning authorities and National Character Areas, and watercourse units use river catchments. Search up to 10 postcodes at once, filter gain sites by the habitat they are creating or enhancing, and see each site's allocations to developments.
- **For corporate buyers:** shows every UK Woodland Carbon Code project that is validated or verified, and when each is scheduled for verification. Buyers can search near several sites or within a river catchment, then shortlist projects and export them.
- **Market overview:** official Woodland Carbon Code, Peatland Code and biodiversity net gain statistics in one place.

## Data sources
- **Woodland Carbon Code projects:** Forestry Commission, read live (Open Government Licence). Contains, or is based on, information supplied by the Forestry Commission. © Crown copyright and database right 2026 Ordnance Survey AC0000814847.
- **Biodiversity gain sites:** Natural England biodiversity gain site register. © Natural England 2024. © Crown Copyright and database rights 2026, Ordnance Survey AC0000851168. Open Government Licence. Site list collected 9 December 2026; habitats and allocations from each site's register record, 10 December 2026. Personal data and planning project names are not reproduced.
- **Local planning authorities:** ONS (Open Government Licence).
- **National Character Areas:** Natural England (Open Government Licence).
- **River catchments:** Environment Agency WFD catchments, cycle 2, published by Defra (Open Government Licence).
- **Postcodes:** postcodes.io, using ONS, OS and Royal Mail open data.
- **Base maps:** OpenFreeMap (© OpenMapTiles, data © OpenStreetMap contributors, ODbL). Satellite: EOxCloudless 2025 by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2025), CC BY-NC-SA 4.0.

## Principles
- The colours show official register status only. They are not a rating of any project or organisation.
- The site holds no personal data and no prices.
- It is not advice.
- No cookies or analytics are used. See the privacy section on the site.

## How it's built
- A single static page using [Leaflet](https://leafletjs.com) and [MapLibre](https://maplibre.org). Libraries and fonts (Inter, Instrument Serif, SIL Open Font Licence) are self-hosted.
- The page queries the official ArcGIS services directly.
- The gain site data was prepared in Python.

Built by Ed Burges Watson, 2026.

## Data refresh

A GitHub Action (`.github/workflows/refresh.yml`) runs `scripts/refresh.mjs` every Monday at 06:23 UTC, and can be run by hand from the Actions tab. It reads Natural England's biodiversity gain site register and each site's record, writes `data/bng.json` (which the site loads), adds a summary row to `data/history.json`, and saves a dated copy in `data/snapshots/`. If the register returns far fewer sites than last time, or more than 10% of records fail, it saves nothing and the site keeps the last good data. Planning project names, planning references and land boundaries are not copied, and an unrecognised responsible body that doesn't look like an organisation is shown as "Responsible body named on the register". Woodland carbon projects are read live by the page; the job only records their counts by status for the history.
