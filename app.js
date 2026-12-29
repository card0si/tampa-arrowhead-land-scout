'use strict';

const DEM = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer';
const SAT_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const USGS_SAT_URL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}';
const ESRI_ALT_SAT_URL = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const LABEL_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
const ESRI_GEO = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const STORE = 'tampa-arrowhead-land-scout:v3-pins';
const M_TO_FT = 3.28084;
const HARNEY = { lat: 28.0152975, lon: -82.3748151, zoom: 14 };

const AREAS = [
  { id: 'harney', name: 'Tampa Bay / Harney', lat: 28.0152975, lon: -82.3748151, zoom: 14 },
  { id: 'flint', name: 'Flint Creek', lat: 28.075, lon: -82.280, zoom: 13 },
  { id: 'alafia', name: 'Alafia River', lat: 27.850, lon: -82.180, zoom: 13 },
  { id: 'little', name: 'Little Manatee', lat: 27.700, lon: -82.300, zoom: 13 },
  { id: 'peace', name: 'Peace River', lat: 27.550, lon: -81.800, zoom: 13 },
  { id: 'withla', name: 'Withlacoochee', lat: 28.510, lon: -82.200, zoom: 13 },
  { id: 'myakka', name: 'Myakka', lat: 27.300, lon: -82.250, zoom: 13 }
];

const $ = (id) => document.getElementById(id);
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

let map = null;
let satLayer = null;
let lidarLayer = null;
let slopeLayer = null;
let labelsLayer = null;
let mode = 'sat';
let blend = 0.55;
let slopeOn = false;
let labelsOn = true;
let swipeFrac = 0.5;
let pins = [];
let spotLayer = null;
let savedLayer = null;
let inspectMarker = null;
let scanToken = 0;
let spots = [];
let selectedSpot = -1;
let toastTimer = 0;
let inspectPoint = null;

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}

function qs(obj) {
  return new URLSearchParams(obj).toString();
}

function tileBounds(c) {
  const n = 2 ** c.z;
  if (c.y < 0 || c.y >= n) return null;
  const x = ((c.x % n) + n) % n;
  const R = 20037508.342789244;
  const S = 2 * R / n;
  const xmin = -R + x * S;
  const xmax = xmin + S;
  const ymax = R - c.y * S;
  const ymin = ymax - S;
  return [xmin, ymin, xmax, ymax].join(',');
}

function dynamicURL(c, raster) {
  const bbox = tileBounds(c);
  if (!bbox) return null;
  return DEM + '/exportImage?' + qs({
    bbox,
    bboxSR: 3857,
    imageSR: 3857,
    size: '256,256',
    format: 'png32',
    transparent: true,
    f: 'image',
    renderingRule: JSON.stringify({ rasterFunction: raster })
  });
}

function imageURL(template, z, x, y) {
  const n = 2 ** z;
  return template.replace('{z}', z).replace('{x}', ((x % n) + n) % n).replace('{y}', y);
}

let esriFailures = 0;
let preferUsgsUntil = 0;

function makeSatelliteLayer() {
  const Layer = L.GridLayer.extend({
    createTile(coords, done) {
      const box = document.createElement('div');
      box.className = 'satellite-tile';
      box.style.width = '256px';
      box.style.height = '256px';
      const n = 2 ** coords.z;
      if (coords.y < 0 || coords.y >= n) {
        setTimeout(() => done(null, box), 0);
        return box;
      }
      const x = ((coords.x % n) + n) % n;
      const fallbackZoom = Math.min(coords.z, 16);
      const diff = coords.z - fallbackZoom;
      const scale = 2 ** diff;
      const fx = Math.floor(x / scale);
      const fy = Math.floor(coords.y / scale);
      const esri = { source: 'esri', url: imageURL(SAT_URL, coords.z, x, coords.y), scale: 1 };
      const usgs = { source: 'usgs', url: imageURL(USGS_SAT_URL, fallbackZoom, fx, fy), scale };
      const alternate = { source: 'esri-alt', url: imageURL(ESRI_ALT_SAT_URL, coords.z, x, coords.y), scale: 1 };
      const candidates = Date.now() < preferUsgsUntil ? [usgs, esri, alternate] : [esri, usgs, alternate];
      let attempt = 0;
      let timer = 0;
      let current = null;
      let finished = false;

      function stop() {
        clearTimeout(timer);
        if (current) {
          current.onload = null;
          current.onerror = null;
        }
      }
      box._cancelLoad = () => {
        finished = true;
        stop();
        if (current && !current.complete) current.removeAttribute('src');
        box._cancelLoad = null;
      };
      const layer = this;
      function next() {
        if (finished) return;
        stop();
        box.textContent = '';
        current = null;
        if (attempt >= candidates.length) {
          finished = true;
          box._cancelLoad = null;
          done(new Error('Satellite imagery unavailable'), box);
          return;
        }
        const choice = candidates[attempt++];
        const img = document.createElement('img');
        current = img;
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.className = 'satellite-image';
        img.style.width = (256 * choice.scale) + 'px';
        img.style.height = (256 * choice.scale) + 'px';
        img.style.left = choice.source === 'usgs' ? (-(x - fx * scale) * 256) + 'px' : '0px';
        img.style.top = choice.source === 'usgs' ? (-(coords.y - fy * scale) * 256) + 'px' : '0px';
        let settled = false;
        function fail() {
          if (finished || settled) return;
          settled = true;
          if (choice.source === 'esri') {
            esriFailures++;
            if (esriFailures >= 3) preferUsgsUntil = Date.now() + 60000;
          }
          next();
        }
        img.onload = () => {
          if (finished || settled) return;
          if (!img.naturalWidth) { fail(); return; }
          settled = true;
          finished = true;
          clearTimeout(timer);
          box._cancelLoad = null;
          box.dataset.source = choice.source;
          if (choice.source === 'esri') esriFailures = 0;
          done(null, box);
        };
        img.onerror = () => {
          if (choice.source === 'esri' && !finished && !settled) layer.fire('tileerror', { tile: box, coords });
          fail();
        };
        timer = setTimeout(fail, 8000);
        box.appendChild(img);
        img.src = choice.url;
      }
      next();
      return box;
    }
  });
  const layer = new Layer({
    pane: 'satPane',
    minZoom: 0,
    maxZoom: 20,
    tileSize: 256,
    opacity: 1,
    updateWhenIdle: false,
    updateWhenZooming: false,
    keepBuffer: 2,
    attribution: 'Esri, Maxar, Earthstar Geographics; fallback USGS The National Map'
  });
  layer.on('tileunload', (e) => { if (e.tile && e.tile._cancelLoad) e.tile._cancelLoad(); });
  return layer;
}

function makeDynamicLayer(pane, raster, attribution) {
  const Layer = L.GridLayer.extend({
    createTile(coords, done) {
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      const url = dynamicURL(coords, raster);
      if (!url) {
        setTimeout(() => done(null, img), 0);
        return img;
      }
      let attempt = 0;
      let timer = 0;
      let finished = false;
      img._cancelLoad = () => {
        finished = true;
        clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
        img._cancelLoad = null;
      };
      function load() {
        if (finished) return;
        attempt++;
        const thisAttempt = attempt;
        function fail() {
          if (finished || thisAttempt !== attempt) return;
          clearTimeout(timer);
          img.onload = null;
          img.onerror = null;
          if (attempt < 3) {
            timer = setTimeout(load, 500 * attempt);
          } else {
            finished = true;
            img._cancelLoad = null;
            done(new Error('tile'), img);
          }
        }
        img.onload = () => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          img._cancelLoad = null;
          done(null, img);
        };
        img.onerror = fail;
        timer = setTimeout(fail, 15000);
        img.src = attempt === 1 ? url : url + '&retry=' + attempt + '-' + Date.now();
      }
      load();
      return img;
    }
  });
  const layer = new Layer({ pane, attribution, maxZoom: 20, maxNativeZoom: 16, tileSize: 256, updateWhenIdle: true, keepBuffer: 1 });
  layer.on('tileunload', (e) => { if (e.tile && e.tile._cancelLoad) e.tile._cancelLoad(); });
  return layer;
}

function loadPins() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || '[]');
    pins = Array.isArray(raw) ? raw.filter((p) => finite(p.lat) && finite(p.lon)) : [];
  } catch {
    pins = [];
  }
}

function savePins() {
  localStorage.setItem(STORE, JSON.stringify(pins));
  updateBadge();
  renderSavedMarkers();
  if (!$('drawer').hidden) renderDrawer();
}

function updateBadge() {
  const b = $('pin-count');
  b.textContent = String(pins.length);
  b.hidden = pins.length === 0;
}

function uid() {
  return (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(16).slice(2);
}

function mapsUrl(lat, lon) {
  return 'https://www.google.com/maps/dir/?api=1&destination=' + lat.toFixed(6) + ',' + lon.toFixed(6);
}

function coordText(lat, lon) {
  return lat.toFixed(5) + ', ' + lon.toFixed(5);
}

function initMap() {
  if (!window.L) {
    toast('Map library did not load. Check the connection and reload.');
    return;
  }
  map = L.map('map', {
    center: [HARNEY.lat, HARNEY.lon],
    zoom: HARNEY.zoom,
    zoomControl: false,
    attributionControl: true,
    maxZoom: 20,
    minZoom: 5
  });

  map.createPane('satPane').style.zIndex = '200';
  map.createPane('lidarPane').style.zIndex = '300';
  map.createPane('slopePane').style.zIndex = '340';
  map.createPane('labelPane').style.zIndex = '450';
  ['satPane', 'lidarPane', 'slopePane', 'labelPane'].forEach((name) => {
    map.getPane(name).style.pointerEvents = 'none';
  });

  satLayer = makeSatelliteLayer().addTo(map);

  lidarLayer = makeDynamicLayer('lidarPane', 'Hillshade Multidirectional', 'USGS 3DEP');
  slopeLayer = makeDynamicLayer('slopePane', 'Slope Map', 'USGS 3DEP slope');
  labelsLayer = L.tileLayer(LABEL_URL, {
    pane: 'labelPane',
    maxNativeZoom: 18,
    maxZoom: 18,
    attribution: 'Esri'
  }).addTo(map);

  spotLayer = L.layerGroup().addTo(map);
  savedLayer = L.layerGroup().addTo(map);

  map.on('click', onMapClick);
  map.on('move zoom resize viewreset zoomend moveend', syncSwipe);
  lidarLayer.on('tileload load', syncSwipe);
  applyMode();
  renderSavedMarkers();

  const refreshMap = () => {
    if (!map || document.visibilityState === 'hidden') return;
    map.invalidateSize({ pan: false });
    syncSwipe();
  };
  window.addEventListener('pageshow', refreshMap);
  window.addEventListener('orientationchange', () => setTimeout(refreshMap, 200));
  document.addEventListener('visibilitychange', refreshMap);
  if (window.ResizeObserver) {
    let last = '';
    new ResizeObserver(() => {
      const el = map.getContainer();
      const size = el.clientWidth + 'x' + el.clientHeight;
      if (size !== last) {
        last = size;
        refreshMap();
      }
    }).observe(map.getContainer());
  }
}

function setLayerVisible(layer, on) {
  if (!map || !layer) return;
  if (on && !map.hasLayer(layer)) layer.addTo(map);
  if (!on && map.hasLayer(layer)) map.removeLayer(layer);
}

function applyMode() {
  if (!map) return;
  const lidarPane = map.getPane('lidarPane');
  if (mode !== 'swipe') clearTileClips();
  setLayerVisible(satLayer, mode !== 'lidar');
  setLayerVisible(lidarLayer, mode !== 'sat');
  satLayer.setOpacity(1);
  map.getPane('satPane').style.display = mode === 'lidar' ? 'none' : '';
  lidarPane.style.display = mode === 'sat' ? 'none' : '';
  if (mode === 'sat') lidarLayer.setOpacity(0);
  if (mode === 'lidar') lidarLayer.setOpacity(1);
  if (mode === 'blend') lidarLayer.setOpacity(blend);
  if (mode === 'swipe') lidarLayer.setOpacity(1);
  if (mode !== 'swipe') clearTileClips();
  setLayerVisible(slopeLayer, slopeOn);
  if (slopeOn) slopeLayer.setOpacity(0.55);
  setLayerVisible(labelsLayer, labelsOn);

  document.querySelectorAll('.mode').forEach((b) => {
    const on = b.dataset.mode === mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $('blend-row').hidden = mode !== 'blend';
  $('swipe').hidden = mode !== 'swipe';
  $('blend').value = String(Math.round(blend * 100));
  syncSwipe();
}

function paneShift() {
  const mapPane = map.getPane('mapPane');
  const pos = L.DomUtil.getPosition(mapPane);
  return pos || L.point(0, 0);
}

function setClip(node, value) {
  node.style.webkitClipPath = value;
  node.style.clipPath = value;
}

function clearTileClips() {
  if (!map) return;
  const pane = map.getPane('lidarPane');
  if (!pane) return;
  pane.style.clipPath = '';
  pane.style.webkitClipPath = '';
  pane.querySelectorAll('img.leaflet-tile').forEach((img) => { setClip(img, ''); });
}

function syncSwipe() {
  if (!map) return;
  if (mode !== 'swipe') {
    clearTileClips();
    return;
  }
  const container = map.getContainer();
  const mapRect = container.getBoundingClientRect();
  const x = mapRect.width * swipeFrac;
  const split = mapRect.left + x;
  const pane = map.getPane('lidarPane');
  // Leaflet panes have no box of their own, so clip each loaded tile.
  pane.style.clipPath = '';
  pane.style.webkitClipPath = '';
  pane.querySelectorAll('img.leaflet-tile').forEach((img) => {
    const r = img.getBoundingClientRect();
    const cut = split - r.left;
    if (cut <= 0) setClip(img, '');
    else if (cut >= r.width) setClip(img, 'inset(0px 0px 0px 100%)');
    else setClip(img, 'inset(0px 0px 0px ' + cut + 'px)');
  });
  const line = document.querySelector('.swipe-line');
  const handle = $('swipe-handle');
  line.style.left = x + 'px';
  handle.style.left = x + 'px';
}

function bindSwipe() {
  const handle = $('swipe-handle');
  let dragging = false;
  const moveTo = (clientX) => {
    const rect = $('map').getBoundingClientRect();
    swipeFrac = clamp((clientX - rect.left) / rect.width, 0.04, 0.96);
    syncSwipe();
  };
  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    moveTo(e.clientX);
    e.preventDefault();
  });
  const end = (e) => {
    dragging = false;
    try { handle.releasePointerCapture(e.pointerId); } catch {}
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

async function fetchJSON(url, timeout = 14000) {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), timeout);
  try {
    const r = await fetch(url, { signal: c.signal, credentials: 'omit' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    if (data && data.error) throw new Error(data.error.message || 'Service error');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function parseElev(v) {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < -100 || n > 5000) return null;
  return n;
}

async function samplePoints(points) {
  const url = DEM + '/getSamples?' + qs({
    geometry: JSON.stringify({
      points: points.map((p) => [p.lon, p.lat]),
      spatialReference: { wkid: 4326 }
    }),
    geometryType: 'esriGeometryMultipoint',
    returnFirstValueOnly: true,
    f: 'json'
  });
  try {
    const data = await fetchJSON(url, 16000);
    if (!Array.isArray(data.samples)) throw new Error('no samples');
    const out = points.map(() => null);
    for (const s of data.samples) {
      const i = Number(s.locationId);
      if (i >= 0 && i < out.length) out[i] = parseElev(s.value);
    }
    if (out.some((v) => v !== null)) return out;
  } catch {
    // fall through to per-point identify
  }
  const out = points.map(() => null);
  let next = 0;
  async function worker() {
    while (next < points.length) {
      const i = next++;
      out[i] = await identify(points[i].lat, points[i].lon);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker(), worker()]);
  return out;
}

async function identify(lat, lon) {
  const url = DEM + '/identify?' + qs({
    geometry: JSON.stringify({ x: lon, y: lat, spatialReference: { wkid: 4326 } }),
    geometryType: 'esriGeometryPoint',
    returnGeometry: false,
    returnCatalogItems: false,
    f: 'json'
  });
  try {
    const j = await fetchJSON(url, 12000);
    return parseElev(j.value);
  } catch {
    return null;
  }
}

function metersBetween(a, b) {
  const latm = 110540;
  const lonm = 111320 * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180);
  const dy = (b.lat - a.lat) * latm;
  const dx = (b.lon - a.lon) * lonm;
  return Math.hypot(dx, dy);
}

function reliefScore(ft) {
  if (ft < 1) return 0.08;
  if (ft < 4) return 0.28 + ((ft - 1) / 3) * 0.5;
  if (ft <= 25) return 1;
  if (ft <= 40) return 1 - ((ft - 25) / 15) * 0.4;
  return 0.45;
}

function slopeScore(deg) {
  if (!finite(deg)) return 0.55;
  if (deg <= 6) return 1;
  if (deg <= 12) return 1 - ((deg - 6) / 6) * 0.5;
  if (deg <= 20) return 0.32;
  return 0.08;
}

function reasonFor(reliefFt, slopeDeg, dropFt) {
  const r = Math.round(reliefFt);
  if (reliefFt < 3 && slopeDeg < 2) return 'Low, flat ground near the local waterline';
  if (slopeDeg >= 12) return 'Steep slope, less like a gentle terrace';
  if (reliefFt >= 4 && reliefFt <= 25 && dropFt >= 2) {
    return 'Dry ridge +' + r + ' ft above nearby low ground, gentle terrace edge';
  }
  if (reliefFt >= 4 && reliefFt <= 25) {
    return 'Raised ground +' + r + ' ft above nearby low ground, gentle top';
  }
  if (reliefFt > 25) return 'High ground +' + r + ' ft above nearby low ground';
  return 'Slight rise +' + r + ' ft above nearby low ground';
}

function analyzeGrid(points, elevs) {
  const valid = elevs.filter((v) => finite(v));
  if (valid.length < 8) return [];
  const low = Math.min(...valid);
  const n = 5;
  const cells = points.map((p, i) => ({ ...p, elev: elevs[i], i, row: Math.floor(i / n), col: i % n }));

  function neighbor(row, col) {
    if (row < 0 || col < 0 || row >= n || col >= n) return null;
    const c = cells[row * n + col];
    return finite(c.elev) ? c : null;
  }

  const scored = [];
  for (const c of cells) {
    if (!finite(c.elev)) continue;
    const E = neighbor(c.row, c.col + 1);
    const W = neighbor(c.row, c.col - 1);
    const N = neighbor(c.row - 1, c.col);
    const S = neighbor(c.row + 1, c.col);
    let slope = null;
    const dxPair = E && W ? [W, E] : E ? [c, E] : W ? [W, c] : null;
    const dyPair = N && S ? [S, N] : N ? [c, N] : S ? [S, c] : null;
    if (dxPair || dyPair) {
      let gx = 0;
      let gy = 0;
      if (dxPair) {
        const dist = metersBetween(dxPair[0], dxPair[1]) || 1;
        gx = (dxPair[1].elev - dxPair[0].elev) / dist;
      }
      if (dyPair) {
        const dist = metersBetween(dyPair[0], dyPair[1]) || 1;
        gy = (dyPair[1].elev - dyPair[0].elev) / dist;
      }
      slope = Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI;
    }
    const around = [E, W, N, S].filter(Boolean);
    let dropM = 0;
    for (const nb of around) dropM = Math.max(dropM, c.elev - nb.elev);
    const reliefFt = (c.elev - low) * M_TO_FT;
    const dropFt = dropM * M_TO_FT;
    const edge = dropFt >= 3 ? 1 : dropFt >= 1.5 ? 0.7 : dropFt >= 0.6 ? 0.45 : 0.22;
    let score = 100 * (0.46 * reliefScore(reliefFt) + 0.28 * slopeScore(slope) + 0.26 * edge);
    if (reliefFt < 2.5 && (slope === null || slope < 1.5)) score *= 0.55;
    scored.push({
      lat: c.lat,
      lon: c.lon,
      row: c.row,
      col: c.col,
      elevFt: c.elev * M_TO_FT,
      reliefFt,
      slopeDeg: slope,
      dropFt,
      score: Math.round(clamp(score, 0, 100)),
      reason: reasonFor(reliefFt, slope || 0, dropFt)
    });
  }
  scored.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const s of scored) {
    const close = picked.some((p) => Math.abs(p.row - s.row) <= 1 && Math.abs(p.col - s.col) <= 1);
    if (close) continue;
    picked.push(s);
    if (picked.length >= 6) break;
  }
  if (picked.length < 5) {
    for (const s of scored) {
      if (picked.includes(s)) continue;
      picked.push(s);
      if (picked.length >= 5) break;
    }
  }
  return picked;
}

function gridForBounds(bounds) {
  const south = bounds.getSouth();
  const north = bounds.getNorth();
  const west = bounds.getWest();
  const east = bounds.getEast();
  const pts = [];
  for (let r = 0; r < 5; r++) {
    const lat = north - ((r + 0.5) / 5) * (north - south);
    for (let c = 0; c < 5; c++) {
      const lon = west + ((c + 0.5) / 5) * (east - west);
      pts.push({ lat, lon });
    }
  }
  return pts;
}

function setProgress(pct, text) {
  $('scan-progress').hidden = false;
  $('progress-fill').style.width = clamp(pct, 4, 100) + '%';
  $('progress-text').textContent = text;
}

async function scanArea() {
  if (!map) return;
  $('zoom-prompt').hidden = true;
  if (map.getZoom() < 12) {
    $('zoom-prompt').hidden = false;
    return;
  }
  const token = ++scanToken;
  $('scan').disabled = true;
  setProgress(12, 'Sampling 25 terrain points…');
  const pts = gridForBounds(map.getBounds());
  let tick = 12;
  const pulse = setInterval(() => {
    tick = Math.min(86, tick + 7);
    if (token === scanToken) setProgress(tick, 'Reading bare-earth elevation…');
  }, 400);
  try {
    const elevs = await samplePoints(pts);
    if (token !== scanToken) return;
    setProgress(92, 'Scoring ridges and terraces…');
    const found = analyzeGrid(pts, elevs);
    spots = found;
    selectedSpot = found.length ? 0 : -1;
    renderSpots();
    if (!found.length) toast('Terrain samples were incomplete. Try again in a moment.');
    else toast(found.length + ' promising spots on this view');
  } catch {
    if (token === scanToken) toast('Terrain service did not answer. Try Scan Area again.');
  } finally {
    clearInterval(pulse);
    if (token === scanToken) {
      $('scan').disabled = false;
      $('scan-progress').hidden = true;
    }
  }
}

function renderSpots() {
  spotLayer.clearLayers();
  const box = $('results');
  box.replaceChildren();
  if (!spots.length) {
    box.hidden = true;
    $('dock').classList.remove('lifted');
    document.body.classList.remove('results-open');
    return;
  }
  spots.forEach((s, i) => {
    const icon = L.divIcon({
      className: 'spot-marker',
      html: '<div class="spot-dot' + (i === selectedSpot ? ' sel' : '') + '">' + (i + 1) + '</div>',
      iconSize: [34, 34],
      iconAnchor: [17, 17]
    });
    const m = L.marker([s.lat, s.lon], { icon, keyboard: false });
    m.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      selectSpot(i, true);
    });
    spotLayer.addLayer(m);
  });
  spots.forEach((s, i) => box.append(spotCard(s, i)));
  box.hidden = false;
  $('dock').classList.add('lifted');
  document.body.classList.add('results-open');
  hideInspect();
}

function spotCard(s, i) {
  const card = document.createElement('article');
  card.className = 'card';
  card.dataset.i = String(i);
  const head = document.createElement('header');
  const h = document.createElement('h3');
  h.textContent = 'Spot ' + (i + 1);
  const sc = document.createElement('span');
  sc.className = 'score';
  sc.textContent = s.score + ' / 100';
  head.append(h, sc);
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = Math.round(s.elevFt) + ' ft elevation · +' + Math.round(s.reliefFt) + ' ft above nearby low ground';
  const p = document.createElement('p');
  p.textContent = s.reason;
  const actions = document.createElement('div');
  actions.className = 'card-actions';
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'primary';
  save.textContent = 'Save Pin';
  save.addEventListener('click', () => addPin(s.lat, s.lon, s.reason, s.score));
  const dir = document.createElement('a');
  dir.href = mapsUrl(s.lat, s.lon);
  dir.target = '_blank';
  dir.rel = 'noopener noreferrer';
  dir.textContent = 'Directions';
  actions.append(save, dir);
  card.append(head, meta, p, actions);
  card.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    selectSpot(i, false);
  });
  return card;
}

function selectSpot(i, scroll) {
  selectedSpot = i;
  renderSpots();
  const s = spots[i];
  if (s && map) map.panTo([s.lat, s.lon], { animate: true });
  if (scroll) {
    const card = $('results').querySelector('[data-i="' + i + '"]');
    if (card) card.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  }
}

function addPin(lat, lon, note, score) {
  const exists = pins.find((p) => Math.abs(p.lat - lat) < 1e-5 && Math.abs(p.lon - lon) < 1e-5);
  if (exists) {
    toast('Already saved');
    return;
  }
  pins.unshift({
    id: uid(),
    lat,
    lon,
    note: note || '',
    score: finite(score) ? score : null
  });
  savePins();
  toast('Pin saved');
}

function renderSavedMarkers() {
  if (!savedLayer) return;
  savedLayer.clearLayers();
  for (const p of pins) {
    const icon = L.divIcon({
      className: 'saved-marker',
      html: '<div class="saved-dot"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });
    const m = L.marker([p.lat, p.lon], { icon, keyboard: false });
    m.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      openDrawer();
    });
    savedLayer.addLayer(m);
  }
}

function openDrawer() {
  $('drawer').hidden = false;
  renderDrawer();
}

function renderDrawer() {
  const list = $('saved-list');
  list.replaceChildren();
  if (!pins.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'No saved pins yet. Scan an area or tap the map, then save a pin.';
    list.append(p);
    return;
  }
  for (const pin of pins) {
    const item = document.createElement('div');
    item.className = 'saved-item';
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'linkish';
    const strong = document.createElement('strong');
    strong.textContent = pin.note ? pin.note : 'Saved pin';
    const small = document.createElement('small');
    small.textContent = coordText(pin.lat, pin.lon) + (finite(pin.score) ? ' · ' + pin.score + '/100' : '');
    go.append(strong, small);
    go.addEventListener('click', () => {
      map.setView([pin.lat, pin.lon], Math.max(map.getZoom(), 15));
      $('drawer').hidden = true;
    });
    const note = document.createElement('input');
    note.value = pin.note || '';
    note.placeholder = 'Short note';
    note.setAttribute('aria-label', 'Pin note');
    note.addEventListener('change', () => {
      pin.note = note.value.trim().slice(0, 140);
      savePins();
    });
    const actions = document.createElement('div');
    actions.className = 'saved-actions';
    const dir = document.createElement('a');
    dir.href = mapsUrl(pin.lat, pin.lon);
    dir.target = '_blank';
    dir.rel = 'noopener noreferrer';
    dir.textContent = 'Directions';
    const share = document.createElement('button');
    share.type = 'button';
    share.textContent = 'Share';
    share.addEventListener('click', () => shareText(coordText(pin.lat, pin.lon)));
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = 'Delete';
    del.addEventListener('click', () => {
      pins = pins.filter((x) => x.id !== pin.id);
      savePins();
    });
    actions.append(dir, share, del);
    item.append(go, note, actions);
    list.append(item);
  }
}

async function shareText(text) {
  try {
    if (navigator.share) {
      await navigator.share({ text });
      return;
    }
  } catch {
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Coordinates copied');
  } catch {
    toast(text);
  }
}

function hideInspect() {
  $('inspect').hidden = true;
  inspectPoint = null;
  if (inspectMarker && map) {
    map.removeLayer(inspectMarker);
    inspectMarker = null;
  }
}

async function onMapClick(e) {
  if (!map) return;
  const lat = e.latlng.lat;
  const lon = e.latlng.lng;
  inspectPoint = { lat, lon, elevFt: null };
  if (inspectMarker) map.removeLayer(inspectMarker);
  inspectMarker = L.marker([lat, lon], {
    icon: L.divIcon({
      className: 'inspect-marker',
      html: '<div class="inspect-dot"></div>',
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    }),
    keyboard: false,
    interactive: false
  }).addTo(map);
  showInspect('Reading elevation…');
  const elev = await identify(lat, lon);
  if (!inspectPoint || inspectPoint.lat !== lat || inspectPoint.lon !== lon) return;
  inspectPoint.elevFt = finite(elev) ? elev * M_TO_FT : null;
  showInspect(finite(elev) ? Math.round(elev * M_TO_FT) + ' ft elevation' : 'Elevation unavailable here');
}

function showInspect(elevText) {
  if (!inspectPoint) return;
  const sheet = $('inspect');
  sheet.hidden = false;
  sheet.classList.toggle('above-results', spots.length > 0);
  sheet.replaceChildren();
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'close';
  close.setAttribute('aria-label', 'Close');
  close.textContent = '×';
  close.addEventListener('click', hideInspect);
  const h = document.createElement('h3');
  h.textContent = 'This spot';
  const p1 = document.createElement('p');
  p1.textContent = coordText(inspectPoint.lat, inspectPoint.lon);
  const p2 = document.createElement('p');
  p2.textContent = elevText;
  const note = document.createElement('input');
  note.placeholder = 'Optional note';
  note.setAttribute('aria-label', 'Optional note');
  const row = document.createElement('div');
  row.className = 'row';
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = 'Save Pin';
  save.addEventListener('click', () => addPin(inspectPoint.lat, inspectPoint.lon, note.value.trim()));
  const dir = document.createElement('a');
  dir.href = mapsUrl(inspectPoint.lat, inspectPoint.lon);
  dir.target = '_blank';
  dir.rel = 'noopener noreferrer';
  dir.textContent = 'Open in Maps';
  row.append(save, dir);
  sheet.append(close, h, p1, p2, note, row);
}

function parseCoords(q) {
  const m = q.trim().match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

function harneyQuery(q) {
  return /\b711\b/.test(q) && /harney/i.test(q);
}

async function geocode(q) {
  const coords = parseCoords(q);
  if (coords) return coords;
  if (harneyQuery(q)) {
    return { lat: HARNEY.lat, lon: HARNEY.lon, label: '711 Harney Road area, Hillsborough River at Harney' };
  }
  try {
    const url = ESRI_GEO + '?' + qs({
      f: 'json',
      SingleLine: q,
      maxLocations: 1,
      outSR: 4326
    });
    const data = await fetchJSON(url, 10000);
    const c = data.candidates && data.candidates[0];
    if (c && c.location && finite(c.location.y) && finite(c.location.x)) {
      return { lat: c.location.y, lon: c.location.x, label: c.address };
    }
  } catch {}
  const url = NOMINATIM + '?' + qs({ q, format: 'jsonv2', limit: 1, countrycodes: 'us' });
  const data = await fetchJSON(url, 12000);
  if (Array.isArray(data) && data[0]) {
    const lat = Number(data[0].lat);
    const lon = Number(data[0].lon);
    if (finite(lat) && finite(lon)) return { lat, lon, label: data[0].display_name };
  }
  return null;
}

async function onSearch(e) {
  e.preventDefault();
  const q = $('search').value.trim();
  if (!q) return;
  toast('Searching…');
  try {
    const hit = await geocode(q);
    if (!hit) {
      toast('No match for that place');
      return;
    }
    map.setView([hit.lat, hit.lon], 14);
    toast(hit.label || 'Found');
  } catch {
    toast('Search is unavailable right now');
  }
}

function locateMe() {
  if (!navigator.geolocation) {
    toast('Location is not available in this browser');
    return;
  }
  toast('Finding your location…');
  navigator.geolocation.getCurrentPosition((pos) => {
    map.setView([pos.coords.latitude, pos.coords.longitude], 15);
    toast('Centered on you');
  }, () => toast('Could not get your location'), { enableHighAccuracy: true, timeout: 10000 });
}

function buildChips() {
  const wrap = $('chips');
  AREAS.forEach((a, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (i === 0 ? ' active' : '');
    b.textContent = a.name;
    b.dataset.id = a.id;
    b.addEventListener('click', () => {
      wrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      b.classList.add('active');
      map.setView([a.lat, a.lon], a.zoom);
    });
    wrap.append(b);
  });
}

function bindUI() {
  $('search-form').addEventListener('submit', onSearch);
  $('gps').addEventListener('click', locateMe);
  $('saved-btn').addEventListener('click', openDrawer);
  $('drawer-close').addEventListener('click', () => { $('drawer').hidden = true; });
  $('export-pins').addEventListener('click', () => {
    if (!pins.length) {
      toast('No saved pins to share');
      return;
    }
    shareText(pins.map((p) => coordText(p.lat, p.lon) + (p.note ? ' · ' + p.note : '')).join('\n'));
  });
  document.querySelectorAll('.mode').forEach((b) => {
    b.addEventListener('click', () => {
      mode = b.dataset.mode;
      applyMode();
    });
  });
  $('blend').addEventListener('input', () => {
    blend = Number($('blend').value) / 100;
    if (mode === 'blend' && lidarLayer) lidarLayer.setOpacity(blend);
  });
  $('slope').addEventListener('click', () => {
    slopeOn = !slopeOn;
    $('slope').classList.toggle('on', slopeOn);
    $('slope').setAttribute('aria-pressed', slopeOn ? 'true' : 'false');
    applyMode();
  });
  $('labels').addEventListener('click', () => {
    labelsOn = !labelsOn;
    $('labels').classList.toggle('on', labelsOn);
    $('labels').setAttribute('aria-pressed', labelsOn ? 'true' : 'false');
    applyMode();
  });
  $('scan').addEventListener('click', scanArea);
  $('zoom-closer').addEventListener('click', () => {
    map.setZoom(Math.max(12, map.getZoom() + 2));
    $('zoom-prompt').hidden = true;
  });
  $('zoom-in').addEventListener('click', () => map.zoomIn());
  $('zoom-out').addEventListener('click', () => map.zoomOut());
  $('chips-toggle').addEventListener('click', () => {
    const chips = $('chips');
    const collapsed = chips.classList.toggle('collapsed');
    $('chips-toggle').setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });
  bindSwipe();
}

function init() {
  loadPins();
  updateBadge();
  buildChips();
  initMap();
  bindUI();
}

init();
