# UK Nature Markets Map

A free, independent map of UK nature market projects, built from official public registers. Live at [naturemarketsmap.co.uk](https://naturemarketsmap.co.uk).

## What it does
- **For developers:** shows every registered biodiversity gain site in England. Enter a postcode to see each site's spatial risk multiplier under the statutory biodiversity metric. Area and hedgerow units use planning authorities and National Character Areas, and watercourse units use river catchments.
- **For corporate buyers:** shows every UK Woodland Carbon Code project that is validated or verified, and when each is scheduled for verification. Buyers can search near several sites or within a river catchment, then shortlist projects and export them.
- **Market overview:** official Woodland Carbon Code, Peatland Code and biodiversity net gain statistics in one place.

## Data sources
- **Woodland Carbon Code projects:** Forestry Commission, read live (Open Government Licence). Contains, or is based on, information supplied by the Forestry Commission. © Crown copyright and database right 2026 Ordnance Survey AC0000814847.
- **Biodiversity gain sites:** Natural England biodiversity gain site register (Open Government Licence, © Natural England).
- **Local planning authorities:** ONS (Open Government Licence).
- **National Character Areas:** Natural England (Open Government Licence).
- **River catchments:** Environment Agency WFD catchments, cycle 2, published by Defra (Open Government Licence).
- **Postcodes:** postcodes.io, using ONS, OS and Royal Mail open data.
- **Base maps:** Esri.

## Principles
- The colours show official register status only. They are not a rating of any project or organisation.
- The site holds no personal data and no prices.
- It is not advice.

## How it's built
- A single static page using [Leaflet](https://leafletjs.com).
- The page queries the official ArcGIS services directly.
- The gain site data was prepared in Python.

Built by Ed Burges Watson, 2026.
