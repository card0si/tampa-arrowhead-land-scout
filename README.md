# Tampa Arrowhead Land Scout

Mobile-first map for comparing satellite imagery with bare-earth LiDAR and spotting promising terrain. No build step and no API keys.

Live: https://card0si.github.io/tampa-arrowhead-land-scout/

## Use

Open the link in a phone, desktop, or Tesla browser while parked.

- Search an address or place, or tap the location button.
- Jump with the area chips: Tampa Bay / Harney, Flint Creek, Alafia River, Little Manatee, Peace River, Withlacoochee, Myakka.
- Switch **Satellite**, **LiDAR**, **Blend**, or **Swipe**.
  - Satellite is Esri World Imagery.
  - LiDAR is USGS 3DEP multidirectional hillshade, which strips tree cover so ridges, creek banks, and terraces stand out.
  - Blend lays LiDAR over satellite. Use the slider.
  - Swipe drags a vertical curtain: satellite on the left, LiDAR on the right.
- **Slope** overlays the USGS 3DEP slope map. **Labels** keeps road and place names readable.
- **Scan Area** samples a 5×5 grid of live USGS 3DEP elevations in the current view (zoom 12 or closer) and marks the top spots. Each card shows a score out of 100, elevation in feet, height above nearby low ground, and a short terrain reason, plus Save Pin and Directions.
- Tap the map to inspect elevation at that point, then save a pin or open it in Maps.
- Saved pins stay in this browser. Open the star button to fly to a pin, edit its note, delete it, or share coordinates.

A score is a landform hint, not evidence of artifacts. Use private land only with the owner's permission.

## Files

- `index.html`
- `styles.css`
- `app.js`

Leaflet 1.9.4 is loaded from the pinned unpkg CDN.

## Data

- Elevation samples: `https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples` with `identify` as fallback.
- Hillshade and slope tiles: the same 3DEP ImageServer `exportImage`, rendering rules `Hillshade Multidirectional` and `Slope Map`.
- Satellite: Esri World Imagery, with automatic per-tile fallback to USGS The National Map imagery (scaled up above zoom 16), then the alternate Esri host.
- Labels: Esri World Boundaries and Places.
- Search: Esri World Geocoding, then OpenStreetMap Nominatim.

## Local

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.
