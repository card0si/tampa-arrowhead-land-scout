# Tampa Arrowhead Land Scout

A static, private-use scouting workspace for Tampa Bay, Florida, with satellite, terrain and hydrography overlays; point-based landform estimates; a local-property watchlist; import/export; official county links; and editable landowner permission drafts.

## Deploy to GitHub Pages

1. Create a GitHub repository and upload these four files (`index.html`, `app.js`, `styles.css`, and `README.md`) directly to its root.
2. Open the repository's Settings → Pages. Under Build and deployment, select Deploy from a branch, choose `main` and `/ (root)`, then Save.
3. Open the published Pages URL after the deployment completes, typically `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`.

GitHub Pages for private repositories depends on your GitHub plan. A published site may still be publicly viewable even if the source repository is private. Never commit exported watchlists, landowner contact details, or private notes. The application code contains no user-specific data.

## Run locally

Extract the ZIP. Open `index.html` in a modern browser, or (recommended for browser storage, clipboard and service CORS behavior) run a local static server from the extracted directory:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. No build step, API keys, backend, analytics or accounts are needed. An Internet connection is needed for Leaflet and live map/data services. Geolocation requires a compatible secure context and explicit permission.

## Workflow

- Choose imagery/terrain layers and independent opacity settings. Zoom to a river corridor or use location while parked.
- Inspect a point for live point-based terrain and water estimates, or drop a property pin. Drag saved pins to correct them; automatic terrain values are cleared when moved.
- Find listings with direct county pages and keyword search links. Import a URL, coordinates, address, acreage, price, parcel ID and notes, or a CSV. Address geocoding is submitted only, never autocomplete. Confirm matches. Manual pinning is always available.
- Analyze a property to obtain suggested GIS scores; adjust any criterion and save notes. Missing data remains unknown; the total is the sum of known criteria, not rescaled. The watchlist is ordered by known score then known-criterion count, then oldest entry; price/acreage sorts put missing data last.
- Verify parcel ownership and boundaries using the official county portals. Outreach is disabled for public land; uncertain ownership must be confirmed before opening an SMS/email or printing permission materials. The app never sends automatically.
- JSON export contains the complete versioned watchlist including scores, notes, owner details, outreach drafts and preferences. Keep it private. Import restores it after confirmation. CSV export is a spreadsheet-friendly summary; the header-only CSV template is available in the import panel.

## Data sources and attribution

- Leaflet 1.9.4 from unpkg (BSD-2-Clause).
- Esri World Imagery and World Boundaries and Places (Esri, Maxar, Earthstar Geographics and GIS User Community).
- USGS The National Map: USGSImageryOnly, USGSTopo, USGSShadedReliefOnly, and the 3DEP Elevation ImageServer. Dynamic elevation raster requests use EPSG:3857 tile bounds; identify geometry uses WGS84 longitude/latitude (EPSG:4326).
- USGS National Hydrography Dataset (NHD): vector GeoJSON queries to layers 0, 4, 6, 9, 12 and optional image export. Springs use FTYPE 458; canals/ditches FTYPE 336 are styled separately and excluded from scoring. Natural water candidates are estimates; verify freshwater status and naturalness.
- OpenStreetMap contributors; OpenTopoMap (CC-BY-SA); OSM Nominatim submitted address queries (one per second, no autocomplete); U.S. FCC Census Area API for county lookup.
- County Property Appraiser and GIS websites for Hillsborough, Pasco, Polk, Manatee, Hernando and Sarasota.
- Listing launchers: LandWatch, Land.com, Zillow and Redfin. No listings are scraped and no live inventory is fabricated. Keyword searches are not guaranteed exact filters.

Public endpoint availability and coverage vary. Services may time out, return incomplete results, change behavior, or rate-limit requests; the app provides retries and manual alternatives. A live terrain analysis samples the center, four points at 30 m, eight points at approximately 150 m, and the nearest mapped eligible water location when available. Slope and downhill aspect use central differences, relative height compares the point to the lower quartile of nearby samples, and proximity uses distance to line segments, polygon boundaries, or spring points. Confluence and bend detections are approximate geometry-based signals. No ancient site records are loaded. LiDAR does not detect buried arrowheads; a point cannot characterize a whole parcel.

## Privacy and responsible use

Watchlist data stays in browser localStorage, keyed by origin. It is not synced across devices or browsers. Export JSON before clearing site data, switching devices, or importing a replacement. Map providers receive tile requests and the coordinates queried for inspection; address geocoding sends the entered address to Nominatim; county lookup sends coordinates to FCC. No watchlist or owner details are uploaded by the app. Opening external listing/parcel searches or mail/SMS apps transfers the relevant URL or draft only on user action.

Use this only on private land with the landowner's written permission. Florida prohibits excavating or removing archaeological artifacts on state-owned or other public lands without the required permit (Florida Statutes, Chapter 267). Rivers, riverbeds, and submerged lands may be state-owned even beside private property. Do not disturb burial sites or human remains; stop and contact authorities. Confirm boundaries and ownership before visiting. This is general information, not legal advice.

Florida Division of Historical Resources: https://dos.fl.gov/historical/archaeology/

Never target mounds, shell deposits or possible burials. If human remains are encountered, stop activity and notify law enforcement or the district medical examiner immediately. Consider contacting a local archaeological society for guidance. Use the application only while parked.
