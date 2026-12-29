'use strict';
// ---- Configuration and safe DOM helpers ------------------------------------
const $ = id => document.getElementById(id);
const el = (tag, text='', cls='') => { const n=document.createElement(tag); if(text!==undefined&&text!==null)n.textContent=String(text); if(cls)n.className=cls; return n; };
const append=(parent,...children)=>{for(const c of children.flat())if(c!=null)parent.append(c);return parent};
const btn=(text,fn,cls='')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b};
const link=(text,url,cls='')=>{const a=el('a',text,cls);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
const qs=(obj)=>new URLSearchParams(obj).toString();
const num=v=>v===null||v===undefined||String(v).trim()===''?null:Number(String(v).replace(/[$,\s]/g,''));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const validCoord=(lat,lon)=>finite(lat)&&finite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180;
const coords=p=>validCoord(p.lat,p.lon)?p.lat.toFixed(6)+', '+p.lon.toFixed(6):'Unpinned';
const money=v=>finite(v)?v.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}):'—';
const fmt=(v,d=1)=>finite(v)?v.toFixed(d):'Unknown';
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const safeUrl=v=>{try{const u=new URL(String(v));return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}};
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const COUNTIES={
 Hillsborough:{pa:'https://www.hcpafl.org/',gis:'https://gis.hcpafl.org/'},
 Pasco:{pa:'https://pascopa.com/',note:'Use View Map on the official site.'},
 Polk:{pa:'https://www.polkflpa.gov/MapSearch.aspx',gis:'https://map.polkflpa.gov/'},
 Manatee:{pa:'https://www.manateepao.gov/',note:'Use the mapping link on the official site.'},
 Hernando:{pa:'https://hernandocountypa-florida.us/'},
 Sarasota:{pa:'https://www.sarasotapropertyappraiser.gov/'}
};
const STATUS=['New','Contacted','Permission granted','Declined','Visited'];
const OWNERSHIP=['Unknown','Private — confirmed','Public','Uncertain'];
const RIVERS=[['Hillsborough River',28.10,-82.22],['Alafia River',27.86,-82.15],['Little Manatee River',27.70,-82.30],['Peace River',27.55,-81.80],['Withlacoochee River',28.55,-82.30],['Myakka River',27.30,-82.25]];
const DEM='https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer';
const NHD='https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer';
const BASE='https://basemap.nationalmap.gov/arcgis/rest/services/';
const LEGAL="Use this only on private land with the landowner's written permission. Florida prohibits excavating or removing archaeological artifacts on state-owned or other public lands without the required permit (Florida Statutes, Chapter 267). Rivers, riverbeds, and submerged lands may be state-owned even beside private property. Do not disturb burial sites or human remains; stop and contact authorities. Confirm boundaries and ownership before visiting. This is general information, not legal advice.";
const CRITERIA=[['Waterway proximity',25],['Dry elevated terrace or ridge',25],['Confluence, bend or spring',20],['Undisturbed wooded/pasture ground',20],['Acreage',10]];
const HEADERS=['name','listing_url','address','lat','lon','price','acreage','county','parcel_id','notes'];
const STATE_KEY='tampa-arrowhead-land-scout:v1';
const REFERENCE_ADDRESS='711 Harney Road, Tampa, FL';
const HARNEY_SOURCE='https://waterqualitydata.epa.gov/provider/NWIS/USGS-FL/USGS-02304200/';
const HARNEY_DEFAULT={lat:28.0152975,lon:-82.3748151,source:'proxy',profile:null};
// Broad locality centers, not parcel coordinates or cultural-site locations.
const ZONES=[
 {id:'thonotosassa',name:'Thonotosassa / Flint Creek',county:'Hillsborough',lat:28.075,lon:-82.28,radius:5500,search:'Thonotosassa',reason:'Lake-to-river drainage in the same Hillsborough River watershed; compare nearby upland and lowland relief.',source:'https://hillsborough.wateratlas.usf.edu/waterbodies/rivers/36/flint-creek'},
 {id:'lithia',name:'Lithia / Alafia River',county:'Hillsborough',lat:27.85,lon:-82.18,radius:6500,search:'Lithia',reason:'The Alafia has stream tributaries and contrasting floodplain/upland terrain. Check historic phosphate-mining disturbance.',source:'https://floridadep.gov/sites/default/files/%281%29%20Southwest%20District%20Overview.pdf'},
 {id:'zephyrhills',name:'South Zephyrhills / Upper Hillsborough',county:'Pasco',lat:28.19,lon:-82.17,radius:6500,search:'Zephyrhills',reason:'Upstream segment of the same river basin, with wetlands and adjoining higher terrain. Verify local land use and ownership.',source:'https://www.floridastateparks.org/learn/geology-hillsborough-river'},
 {id:'mulberry',name:'Western Polk / Upper Alafia',county:'Polk',lat:27.86,lon:-82.04,radius:7200,search:'Mulberry',reason:'The Alafia headwaters and tributaries are an inland freshwater comparison; historical mining can substantially alter slopes.',source:'https://floridadep.gov/sites/default/files/%281%29%20Southwest%20District%20Overview.pdf'},
 {id:'parrish',name:'Parrish / Inland Manatee River',county:'Manatee',lat:27.55,lon:-82.34,radius:7000,search:'Parrish',reason:'Inland Manatee River watershed with a network of streams, low ground and adjoining uplands; check local elevation and flooding.',source:'https://manatee.wateratlas.usf.edu/watershed/?wshedid=3100202'},
 {id:'ridge-manor',name:'Ridge Manor / Withlacoochee',county:'Hernando',lat:28.51,lon:-82.20,radius:6500,search:'Ridge Manor',reason:'A freshwater river and floodplain complex in eastern Hernando; river-adjacent low ground contrasts with surrounding uplands.',source:'https://www.hernandocounty.us/public-safety/emergency-management/flooding/floodplain-information/'}
];
let state={version:1,properties:[],prefs:{layers:{},blend:'multiply'},outreachDefaults:{visitor:'Andrew'},reference:{...HARNEY_DEFAULT},comparisonProfiles:{}};

let selectedId=null, currentPage='home', mode='', inspection=null, inspectSeq=0, propEdit=null, csvRows=[], csvBusy=false, csvCancel=false, toastTimer;
function toast(message){$('toast').textContent=message;$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',4500)}
function legalBox(n){n.textContent='';append(n,el('p',LEGAL),link('Florida Division of Historical Resources', 'https://dos.fl.gov/historical/archaeology/'),el('p','If human remains are encountered, cease activity and immediately contact law enforcement or the district medical examiner.'))}
async function copy(text){try{await navigator.clipboard.writeText(text)}catch{const t=el('textarea');t.value=text;document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();if(!ok){toast('Copy unavailable. Select the text manually.');return}}toast('Copied to clipboard.')}
function download(name,content,type){let url=URL.createObjectURL(new Blob([content],{type}));let a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function dialogOpen(id){const d=$(id);if(!d.open)d.showModal()}
function dialogClose(id){const d=$(id);if(d.open)d.close()}
function options(select,values){for(const k of values){const o=el('option',k);o.value=k;select.append(o)}}
function field(label,control){return append(el('label'),el('span',label),control)}
function input(value='',type='text'){const i=el('input');i.type=type;i.value=value??'';return i}
function select(values,value){const s=el('select');options(s,values);s.value=value??values[0];return s}
function area(value='',rows=3){const t=el('textarea');t.rows=rows;t.value=value;return t}
function setPage(page){if(page==='home'&&mode)setMode(mode);currentPage=page;document.querySelectorAll('[data-page]').forEach(n=>n.classList.toggle('hidden',n.dataset.page!==page));document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===page));$('panel-title').textContent={home:'Field Scout',reference:'Reference Spot',areas:'Key Areas',message:'Landowner Message',watchlist:'Watchlist',layers:'Map layers',find:'Properties for sale',guide:'Field guide',inspect:'Terrain inspection',detail:'Property details'}[page];$('panel-body').scrollTop=0;if(document.body.classList.contains('panel-collapsed'))togglePanel(false);if(page==='watchlist')renderList();if(page==='detail')renderDetail();if(page==='inspect')renderInspect();if(page==='home')updateHome();if(page==='areas')renderAreas();if(page==='reference')renderReference();if(page==='message')renderQuickMessage();if(page==='layers')renderLayers()}
function togglePanel(force){const closed=force===undefined?!document.body.classList.contains('panel-collapsed'):force;document.body.classList.toggle('panel-collapsed',closed);$('panel-toggle').textContent=closed?'+':'−';$('panel-toggle').setAttribute('aria-expanded',String(!closed));setTimeout(()=>map?.invalidateSize(),80)}
// ---- Versioned storage and validated property shape ------------------------
function blankProperty(raw={}){
 const p={id:uid(),name:'',listing_url:'',address:'',lat:null,lon:null,price:null,acreage:null,county:'',parcel_id:'',notes:'',ownership:'Unknown',status:'New',owner:'',ownerContact:'',ownerEmail:'',ownerPhone:'',scores:Array.from({length:5},()=>({auto:null,manual:null,note:''})),terrain:null,outreach:{},templates:{},createdAt:Date.now()};
 for(const k of ['name','address','parcel_id','notes','owner','ownerContact','ownerEmail','ownerPhone'])if(raw[k]!=null)p[k]=String(raw[k]).slice(0,30000);
 if(typeof raw.id==='string'&&raw.id.length<200)p.id=raw.id;
 p.listing_url=safeUrl(raw.listing_url);
 const lat=num(raw.lat),lon=num(raw.lon);if(validCoord(lat,lon)){p.lat=lat;p.lon=lon}
 for(const k of ['price','acreage']){const v=num(raw[k]);if(finite(v)&&v>=0)p[k]=v}
 if(Object.hasOwn(COUNTIES,raw.county))p.county=raw.county;
 if(OWNERSHIP.includes(raw.ownership))p.ownership=raw.ownership;
 if(STATUS.includes(raw.status))p.status=raw.status;
 if(Array.isArray(raw.scores))p.scores=p.scores.map((s,i)=>{let r=raw.scores[i]||{};return {auto:finite(r.auto)?clamp(r.auto,0,CRITERIA[i][1]):null,manual:finite(r.manual)?clamp(r.manual,0,CRITERIA[i][1]):null,note:String(r.note||'').slice(0,10000)}});
 // Persist only known terrain fields and never trust stored coordinate identity.
 if(raw.terrain&&validCoord(p.lat,p.lon)&&raw.terrain.key===terrainKey(p.lat,p.lon)){
  const t=raw.terrain; p.terrain={key:t.key,county:Object.hasOwn(COUNTIES,t.county)?t.county:'',sampleCount:finite(t.sampleCount)?t.sampleCount:0,waterType:String(t.waterType||''),feature:String(t.feature||''),warnings:Array.isArray(t.warnings)?t.warnings.map(String).slice(0,12):[],scores:Array.isArray(t.scores)?t.scores.slice(0,3).map((v,i)=>finite(v)?clamp(v,0,CRITERIA[i][1]):null):[null,null,null]};
  for(const k of ['elevation','slope','aspect','relative','waterRelative','waterDistance','featureDistance'])p.terrain[k]=finite(t[k])?t[k]:null;
 }
 for(const k of ['visitor','owner','description','offer','unit','dates','people','contact','activity','finds'])if(raw.outreach&&raw.outreach[k]!=null)p.outreach[k]=String(raw.outreach[k]).slice(0,30000);
 for(const k of ['sms','subject','email','letter'])if(raw.templates&&typeof raw.templates[k]==='string')p.templates[k]=raw.templates[k].slice(0,50000);
 if(finite(raw.createdAt))p.createdAt=raw.createdAt;
 updateAcreage(p);return p
}
function readState(){try{const raw=localStorage.getItem(STATE_KEY);if(!raw)return;const s=JSON.parse(raw);if(s.version!==1||!Array.isArray(s.properties))throw Error('Unsupported data format');const ids=new Set();state.properties=s.properties.filter(x=>x&&typeof x==='object').map(blankProperty).map(p=>{if(ids.has(p.id))p.id=uid();ids.add(p.id);return p});if(s.prefs&&typeof s.prefs==='object'){state.prefs.layers=s.prefs.layers&&typeof s.prefs.layers==='object'?s.prefs.layers:{};state.prefs.blend=['multiply','soft-light','normal'].includes(s.prefs.blend)?s.prefs.blend:'multiply'}if(typeof s.outreachDefaults?.visitor==='string')state.outreachDefaults.visitor=s.outreachDefaults.visitor;restoreComparisonState(s)}catch(e){toast('Saved data could not be read. Starting with an empty watchlist; import a JSON backup.');console.warn('Storage read failed',e)}}
function persist(){try{localStorage.setItem(STATE_KEY,JSON.stringify(state));return true}catch(e){toast('Storage failed. Export JSON now to preserve changes.');return false}}
function findProperty(id){return state.properties.find(p=>p.id===id)}
function score(p){const values=p.scores.map(s=>s.manual??s.auto);return {total:values.reduce((a,b)=>a+(b??0),0),known:values.filter(v=>v!==null).length}}
function updateAcreage(p){const a=p.acreage;p.scores[4].auto=!finite(a)?null:a<1?2:a<5?5:a<10?7:a<40?9:10}
function clearTerrain(p){p.terrain=null;for(let i=0;i<3;i++)p.scores[i].auto=null}
function changed(){persist();renderList();renderPins();if(currentPage==='detail')renderDetail()}
function duplicate(p,items=state.properties){return items.some(q=>q.id!==p.id&&((p.listing_url&&q.listing_url&&urlKey(p.listing_url)===urlKey(q.listing_url))||(validCoord(p.lat,p.lon)&&validCoord(q.lat,q.lon)&&distance(p.lat,p.lon,q.lat,q.lon)<10)))}
function urlKey(u){try{let x=new URL(u);x.hash='';x.search='';return x.host.toLowerCase()+x.pathname.replace(/\/$/,'')}catch{return u}}
// ---- Shared bounded requests, caches, status -------------------------------
class WorkQueue{constructor(limit=5){this.limit=limit;this.active=0;this.wait=[]}run(fn,signal,priority=false){return new Promise((resolve,reject)=>{const job={fn,signal,resolve,reject};if(priority)this.wait.unshift(job);else this.wait.push(job);this.pump()})}pump(){while(this.active<this.limit&&this.wait.length){const j=this.wait.shift();if(j.signal?.aborted){j.reject(new DOMException('Aborted','AbortError'));continue}this.active++;Promise.resolve().then(j.fn).then(j.resolve,j.reject).finally(()=>{this.active--;this.pump()})}}}
const requestQueue=new WorkQueue(5), tileQueue=requestQueue;
class LRU{constructor(n){this.n=n;this.map=new Map()}get(k){if(!this.map.has(k))return undefined;const v=this.map.get(k);this.map.delete(k);this.map.set(k,v);return v}set(k,v){this.map.delete(k);this.map.set(k,v);while(this.map.size>this.n)this.map.delete(this.map.keys().next().value)}}
const jsonCache=new LRU(350),terrainCache=new LRU(60),tileCache=new LRU(140);
function abortError(){return new DOMException('Aborted','AbortError')}
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
async function getJSON(url,{signal,timeout=16000,retries=1,cache=true}={}){
 const cached=cache?jsonCache.get(url):undefined;if(cached!==undefined)return cached;
 return requestQueue.run(async()=>{for(let attempt=0;;attempt++){if(signal?.aborted)throw abortError();const c=new AbortController();const stop=()=>c.abort();signal?.addEventListener('abort',stop,{once:true});const timer=setTimeout(stop,timeout);try{const r=await fetch(url,{signal:c.signal,credentials:'omit'});if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();if(data?.error)throw Error(data.error.message||'ArcGIS service error');if(cache)jsonCache.set(url,data);return data}catch(e){if(signal?.aborted)throw abortError();if(attempt>=retries)throw e;await sleep(300)}finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}}},signal,true)
}
const messages=new Map();function statusMessage(key,msg,retry){messages.set(key,{msg,retry});renderMessages()}function clearMessage(key){if(messages.delete(key))renderMessages()}function renderMessages(){const wrap=$('layer-status');wrap.replaceChildren();for(const [key,v] of messages){const n=el('div','','status');append(n,el('span',v.msg));if(v.retry)append(n,btn('Retry',()=>{clearMessage(key);v.retry()}));append(n,btn('×',()=>clearMessage(key)));wrap.append(n)}}
// ---- Map layers and exact Web Mercator tile math ---------------------------
let map=null, layerDefs=[], layerObjects={}, waterVector=null, waterController=null, waterTimer, waterGeneration=0, pinGroup=null, inspectMarker=null, myMarker=null;
function tileBounds(c){const n=2**c.z;if(c.y<0||c.y>=n)return null;const x=((c.x%n)+n)%n;const R=20037508.342789244,S=2*R/n,xmin=-R+x*S,xmax=xmin+S,ymax=R-c.y*S,ymin=ymax-S;return [xmin,ymin,xmax,ymax].join(',')}
function dynamicURL(c,raster){const bbox=tileBounds(c);return bbox?DEM+'/exportImage?'+qs({bbox,bboxSR:3857,imageSR:3857,size:'256,256',format:'png32',transparent:true,f:'image',renderingRule:JSON.stringify({rasterFunction:raster})}):null}
function hydroImageURL(c){const bbox=tileBounds(c);return bbox?NHD+'/export?'+qs({bbox,bboxSR:3857,imageSR:3857,size:'256,256',format:'png32',transparent:true,f:'image',layers:c.z>=11?'show:0,6,9,12':'show:4'}):null}
function cachedURL(template,c){const n=2**c.z;if(c.y<0||c.y>=n)return null;return template.replace('{z}',c.z).replace('{x}',((c.x%n)+n)%n).replace('{y}',c.y)}
function layerPref(d){const p=state.prefs.layers[d.id];return {on:typeof p?.on==='boolean'?p.on:d.on,opacity:finite(p?.opacity)?clamp(p.opacity,0,1):d.opacity}}
function saveLayer(d,p){state.prefs.layers[d.id]=p;persist()}
function initMap(){
 if(!window.L){$('map').textContent='Leaflet could not load. Check internet access and reload. Other app tools remain available.';return}
 map=L.map('map',{center:[27.95,-82.20],zoom:9,maxZoom:18,minZoom:4,preferCanvas:true,zoomControl:true});
 L.control.scale({imperial:true,metric:true,position:'bottomleft'}).addTo(map);
 const atts={sat:'Esri, Maxar, Earthstar Geographics, GIS User Community',usgs:'USGS The National Map',nhd:'USGS National Hydrography Dataset',dem:'USGS 3DEP',osm:'© OpenStreetMap contributors',otm:'© OpenTopoMap (CC-BY-SA), © OpenStreetMap contributors'};
 layerDefs=[
 {id:'sat',name:'Esri World Imagery',group:'Satellite',on:true,opacity:1,z:210,native:18,att:atts.sat,template:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'},
 {id:'usgs-sat',name:'USGS imagery (fallback)',group:'Satellite',on:false,opacity:1,z:215,native:16,att:atts.usgs,template:BASE+'USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'},
 {id:'labels',name:'Place labels',group:'Satellite',on:true,opacity:.7,z:450,native:18,att:atts.sat,template:'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'},
 {id:'topo',name:'USGS Topo',group:'Topographic',on:false,opacity:1,z:230,native:16,att:atts.usgs,template:BASE+'USGSTopo/MapServer/tile/{z}/{y}/{x}'},
 {id:'opentopo',name:'OpenTopoMap',group:'Topographic',on:false,opacity:1,z:235,native:17,att:atts.otm,template:'https://a.tile.opentopomap.org/{z}/{x}/{y}.png'},
 {id:'osm',name:'OpenStreetMap',group:'Topographic',on:false,opacity:1,z:240,native:19,att:atts.osm,template:'https://tile.openstreetmap.org/{z}/{x}/{y}.png'},
 {id:'hill',name:'Multidirectional hillshade',group:'3DEP · LiDAR-derived terrain',on:false,opacity:.62,z:300,native:18,att:atts.dem,raster:'Hillshade Multidirectional'},
 {id:'slope',name:'Slope map',group:'3DEP · LiDAR-derived terrain',on:false,opacity:.65,z:310,native:18,att:atts.dem,raster:'Slope Map'},
 {id:'elevation',name:'Elevation tinted',group:'3DEP · LiDAR-derived terrain',on:false,opacity:.60,z:320,native:18,att:atts.dem,raster:'Hillshade Elevation Tinted'},
 {id:'aspect',name:'Aspect map',group:'3DEP · LiDAR-derived terrain',on:false,opacity:.55,z:330,native:18,att:atts.dem,raster:'Aspect Map'},
 {id:'contours',name:'Smoothed contours 25',group:'3DEP · LiDAR-derived terrain',on:false,opacity:.8,z:340,native:18,att:atts.dem,raster:'Contour Smoothed 25'},
 {id:'relief',name:'USGS shaded relief (fallback)',group:'3DEP · LiDAR-derived terrain',on:false,opacity:.65,z:350,native:16,att:atts.usgs,template:BASE+'USGSShadedReliefOnly/MapServer/tile/{z}/{y}/{x}'},
 {id:'nhd',name:'NHD waterways · vector',group:'Waterways',on:true,opacity:.85,z:420,att:atts.nhd,vector:true},
 {id:'nhd-image',name:'NHD image export (alternative)',group:'Waterways',on:false,opacity:.65,z:410,native:18,att:atts.nhd,hydro:true}
 ];
 const ImageGrid=L.GridLayer.extend({
  createTile(c,done){const img=document.createElement('img');img.alt='';img.setAttribute('role','presentation');img.decoding='async';const controller=new AbortController();img._tileController=controller;const d=this.options.def;let url=d.raster?dynamicURL(c,d.raster):d.hydro?hydroImageURL(c):cachedURL(d.template,c);if(!url){queueMicrotask(()=>done(null,img));return img}
   const load=()=>new Promise((resolve,reject)=>{if(controller.signal.aborted){reject(abortError());return}let finished=false;const clean=()=>{clearTimeout(timer);img.onload=null;img.onerror=null;controller.signal.removeEventListener('abort',stop)};const finish=e=>{if(finished)return;finished=true;clean();e?reject(e):resolve()};const stop=()=>{finish(abortError());img.removeAttribute('src')};const timer=setTimeout(()=>{finish(Error('Tile timeout'));img.removeAttribute('src')},14000);controller.signal.addEventListener('abort',stop,{once:true});img.onload=()=>finish();img.onerror=()=>finish(Error('Tile could not load'));img.src=url});
   const attempt=async()=>{tileCache.get(url);for(let i=0;i<2;i++){try{await load();tileCache.set(url,true);return}catch(e){if(controller.signal.aborted||i===1)throw e;await sleep(200)}}};
   tileQueue.run(attempt,controller.signal).then(()=>{done(null,img)},e=>{if(!controller.signal.aborted){statusMessage(d.id,d.name+' unavailable. Try again or use an alternate layer.',()=>this.redraw());done(e,img)}});return img
  }
 });
 for(const d of layerDefs){
  map.createPane('pane-'+d.id).style.zIndex=String(d.z);
  if(d.vector){waterVector=L.geoJSON(null,{pane:'pane-'+d.id,attribution:d.att,style:f=>waterStyle(f),pointToLayer:(f,ll)=>L.circleMarker(ll,{pane:'pane-'+d.id,radius:6,color:'#c6fbff',weight:2,fillColor:'#33c5e3',fillOpacity:1}),onEachFeature:(f,l)=>{const t=el('div');append(t,el('strong',f.properties?.GNIS_NAME||((ftype(f)===458)?'Spring / seep':'Mapped waterway')),el('p',ftype(f)===336?'Canal / ditch':'USGS NHD'));l.bindTooltip(t)}});layerObjects[d.id]=waterVector}
  else {const layer=new ImageGrid({def:d,pane:'pane-'+d.id,tileSize:256,maxZoom:18,maxNativeZoom:d.native,attribution:d.att,keepBuffer:1,updateWhenIdle:true,updateWhenZooming:false});layer.on('tileunload',e=>e.tile?._tileController?.abort());layerObjects[d.id]=layer}
  const pref=layerPref(d);if(pref.on)map.addLayer(layerObjects[d.id]);setOpacity(d,pref.opacity)
 }
 $('blend').value=state.prefs.blend;setBlend();
 pinGroup=L.layerGroup().addTo(map);
 map.on('click',onMapClick);
 map.on('moveend',scheduleWater);
 map.on('zoomend',updateMapHint);
 window.addEventListener('resize',()=>map.invalidateSize());
 renderLayers();renderPins();renderScoutZones();scheduleWater();updateHome();
}
function setBlend(){if(map?.getPane('pane-hill'))map.getPane('pane-hill').style.mixBlendMode=state.prefs.blend}
function setOpacity(d,opacity){const l=layerObjects[d.id];if(d.vector){const pane=map?.getPane('pane-'+d.id);if(pane)pane.style.opacity=opacity}else l?.setOpacity(opacity)}
function renderLayers(){const n=$('layers');n.replaceChildren();let last='';for(const d of layerDefs){if(d.group!==last){n.append(el('h3',d.group));last=d.group}const pref=layerPref(d),row=el('div','','layer-row'),check=input('','checkbox');check.checked=pref.on;const title=el('label','','check');append(title,check,el('span',d.name));const range=input('','range');range.min=0;range.max=100;range.step=1;range.value=Math.round(pref.opacity*100);range.setAttribute('aria-label',d.name+' opacity');const value=el('span',range.value+'%');append(row,title,append(el('div','','opacity-row'),el('span','Opacity'),range,value));check.addEventListener('change',()=>{const p=layerPref(d);p.on=check.checked;saveLayer(d,p);if(check.checked){map.addLayer(layerObjects[d.id]);if(d.vector)scheduleWater()}else{map.removeLayer(layerObjects[d.id]);clearMessage(d.id);if(d.vector)waterController?.abort()}updateMapHint();updateHome()});range.addEventListener('input',()=>{let p=layerPref(d);p.opacity=Number(range.value)/100;setOpacity(d,p.opacity);value.textContent=range.value+'%';saveLayer(d,p)});n.append(row)}}
function ftype(f){return Number(f.properties?.FTYPE??f.properties?.ftype??0)}
function waterStyle(f){const isArea=f.geometry?.type?.includes('Polygon');return isArea?{color:'#44bfff',weight:1.4,fillColor:'#147bb8',fillOpacity:.35,opacity:.8}:{color:ftype(f)===336?'#c0a77c':'#54e8f7',weight:ftype(f)===336?1.5:2.3,opacity:.9,dashArray:ftype(f)===336?'4 6':null}}
function envelope(bounds){return [bounds.west,bounds.south,bounds.east,bounds.north].map(v=>Number(v).toFixed(5)).join(',')}
async function queryWater(id,bounds,signal,requestOptions={}){const url=NHD+'/'+id+'/query?'+qs({geometry:envelope(bounds),geometryType:'esriGeometryEnvelope',inSR:4326,spatialRel:'esriSpatialRelIntersects',where:id===0?'FTYPE=458':'1=1',outFields:'GNIS_NAME,FTYPE,FCODE',returnGeometry:true,outSR:4326,resultRecordCount:1000,f:'geojson'});const data=await getJSON(url,{signal,...requestOptions});if(!Array.isArray(data.features))throw Error('Invalid NHD response');return {features:data.features.filter(f=>f?.geometry&&(id!==0||ftype(f)===458)).map(f=>({...f,_layer:id})),truncated:!!(data.exceededTransferLimit||data.properties?.exceededTransferLimit||data.features.length>=1000)}}
function scheduleWater(){clearTimeout(waterTimer);waterController?.abort();if(!map||!map.hasLayer(waterVector))return;waterTimer=setTimeout(loadWater,400)}
async function loadWater(){const gen=++waterGeneration;waterController=new AbortController();const signal=waterController.signal;let b=map.getBounds(),bounds={west:clamp(b.getWest(),-180,180),south:clamp(b.getSouth(),-85,85),east:clamp(b.getEast(),-180,180),north:clamp(b.getNorth(),-85,85)};const ids=map.getZoom()>=11?[0,6,9,12]:[4];const results=await Promise.allSettled(ids.map(id=>queryWater(id,bounds,signal)));if(signal.aborted||gen!==waterGeneration)return;const ok=results.filter(r=>r.status==='fulfilled').map(r=>r.value);waterVector.clearLayers();for(const q of ok)waterVector.addData(q.features);if(ok.length<ids.length)statusMessage('nhd','Some NHD waterways unavailable. Zoom in or retry.',scheduleWater);else clearMessage('nhd');if(ok.some(x=>x.truncated))statusMessage('nhd-limit','NHD result limit reached. Zoom in for complete local detail.');else clearMessage('nhd-limit');updateMapHint()}
function updateMapHint(){if(!map)return;let t=mode==='reference'?'Tap a map point to set the reference coordinate.':mode==='inspect'?'Tap a point to sample elevation and nearby water.':mode==='pin'?'Tap the map to place a property pin.': 'Tap Inspect to sample terrain, or drop a pin to save a property.';if(map.getZoom()<11&&waterVector&&map.hasLayer(waterVector))t+=' Zoom in for creeks and springs.';$('map-hint').textContent=t}
function setMode(next){mode=mode===next?'':next;$('inspect-mode').setAttribute('aria-pressed',String(mode==='inspect'));$('pin-mode').setAttribute('aria-pressed',String(mode==='pin'));if(map)map.getContainer().style.cursor=mode?'crosshair':'';updateMapHint()}
function onMapClick(e){const {lat,lng}=e.latlng;if(mode==='reference'){setMode('');setReference(lat,lng,'user');setPage('reference');toast('Reference updated to your selected coordinate.')}else if(mode==='inspect'){inspectAt(lat,lng)}else if(mode==='pin'){const draft=propEdit?.draft;setMode('');openProperty(propEdit?.id??null,{...draft,lat,lon:lng});}}
// ---- Terrain engine: DEM and local vector geometry -------------------------
const terrainKey=(lat,lon)=>lat.toFixed(6)+','+lon.toFixed(6);
function offset(lat,lon,x,y){return [lat+y/111320,lon+x/(111320*Math.max(.01,Math.cos(lat*Math.PI/180)))]}
function xy(lat,lon,baseLat,baseLon){return [(lon-baseLon)*111320*Math.cos(baseLat*Math.PI/180),(lat-baseLat)*111320]}
function distance(a,b,c,d){return Math.hypot(...xy(c,d,a,b))}
async function elevation(lat,lon){const url=DEM+'/identify?'+qs({geometry:JSON.stringify({x:lon,y:lat,spatialReference:{wkid:4326}}),geometryType:'esriGeometryPoint',returnGeometry:false,returnCatalogItems:false,f:'json'});try{const j=await getJSON(url);const v=num(j.value);return finite(v)?v:null}catch{return null}}
async function detectCounty(lat,lon){try{const j=await getJSON('https://geo.fcc.gov/api/census/area?'+qs({lat,lon,format:'json'}),{timeout:12000});let r=j.results?.[0];if(r?.state_code&&Number(r.state_code)!==12)return '';if(r?.state_name&&r.state_name!=='Florida')return '';const name=String(r?.county_name||'').replace(/ County$/i,'');return Object.hasOwn(COUNTIES,name)?name:''}catch{return ''}}
function geomLines(g){if(!g)return [];switch(g.type){case'LineString':return [g.coordinates];case'MultiLineString':case'Polygon':return g.coordinates;case'MultiPolygon':return g.coordinates.flat();case'GeometryCollection':return g.geometries.flatMap(geomLines);default:return []}}
function isNatural(f){const t=ftype(f);return t===458||t===460||t===390||t===466}
function closestSegment(a,b){const vx=b[0]-a[0],vy=b[1]-a[1];const t=clamp(-(a[0]*vx+a[1]*vy)/(vx*vx+vy*vy||1),0,1);const p=[a[0]+vx*t,a[1]+vy*t];return {d:Math.hypot(...p),p}}
function insideRing(points){let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [xi,yi]=points[i],[xj,yj]=points[j];if((yi>0)!==(yj>0)&&0<(xj-xi)*(-yi)/(yj-yi)+xi)inside=!inside}return inside}
function localWaterGeometry(features,lat,lon){
 const project=c=>xy(c[1],c[0],lat,lon);let best=null,featuresNear=[],endpoints=[];
 const consider=(d,p,kind)=>{if(finite(d)&&(!best||d<best.d))best={d,p,kind}};
 const mark=(p,kind)=>featuresNear.push({d:Math.hypot(...p),p,kind});
 for(let fi=0;fi<features.length;fi++){const f=features[fi];if(!isNatural(f))continue;const g=f.geometry;
  if(g.type==='Point'&&ftype(f)===458){const p=project(g.coordinates);consider(Math.hypot(...p),p,'Spring / seep');mark(p,'Spring / seep');continue}
  if(g.type==='MultiPoint'&&ftype(f)===458){for(const c of g.coordinates){const p=project(c);consider(Math.hypot(...p),p,'Spring / seep');mark(p,'Spring / seep')}continue}
  const lines=geomLines(g),poly=g.type.includes('Polygon');if(poly){const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;for(const rings of polys){if(rings.length&&insideRing(rings[0].map(project))&&!rings.slice(1).some(r=>insideRing(r.map(project))))consider(0,[0,0],'Mapped water area')}}
  for(const line of lines){const points=line.map(project).filter(p=>p.every(finite));for(let i=1;i<points.length;i++){const c=closestSegment(points[i-1],points[i]);consider(c.d,c.p,poly?'Mapped water area':'Natural mapped flowline')}
    if(!poly&&points.length>1&&ftype(f)===460){endpoints.push({p:points[0],fi},{p:points.at(-1),fi});for(let i=1;i<points.length-1;i++){const a=points[i-1],b=points[i],c=points[i+1],u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]],mag=Math.hypot(...u)*Math.hypot(...v);if(mag>10&&Math.acos(clamp((u[0]*v[0]+u[1]*v[1])/mag,-1,1))*180/Math.PI>=35)mark(b,'Possible bend')}}
  }
 }
 // Neighbor-cell lookup prevents quadratic matching in dense extents.
 const buckets=new Map();for(const e of endpoints){const x=Math.floor(e.p[0]/20),y=Math.floor(e.p[1]/20);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){for(const other of buckets.get((x+dx)+','+(y+dy))||[]){if(e.fi!==other.fi&&Math.hypot(e.p[0]-other.p[0],e.p[1]-other.p[1])<=20)mark([(e.p[0]+other.p[0])/2,(e.p[1]+other.p[1])/2],'Possible confluence')}}const key=x+','+y;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(e)}
 featuresNear.sort((a,b)=>a.d-b.d);return {best,feature:featuresNear[0]||null}
}
function aspectLabel(v){return finite(v)?['N','NE','E','SE','S','SW','W','NW'][Math.round(v/45)%8]+' ('+Math.round(v)+'°)':'Unknown / flat'}
async function analyzeTerrain(lat,lon,{force=false}={}){
 const key=terrainKey(lat,lon);if(!force){let c=terrainCache.get(key);if(c)return c}
 const sampleOffsets=[[0,0],[30,0],[-30,0],[0,30],[0,-30],[150,0],[-150,0],[0,150],[0,-150],[106,106],[-106,106],[106,-106],[-106,-106]];
 const a=offset(lat,lon,-1000,-1000),b=offset(lat,lon,1000,1000);const bounds={west:a[1],south:a[0],east:b[1],north:b[0]};
 const [vals,waters,county]=await Promise.all([Promise.all(sampleOffsets.map(([x,y])=>elevation(...offset(lat,lon,x,y)))),Promise.allSettled([0,6,9,12].map(id=>queryWater(id,bounds))),detectCounty(lat,lon)]);
 const good=waters.filter(r=>r.status==='fulfilled').map(r=>r.value),coverage=good.length===4&&!good.some(r=>r.truncated),geom=localWaterGeometry(good.flatMap(r=>r.features),lat,lon);
 const center=vals[0],E=vals[1],W=vals[2],N=vals[3],S=vals[4];let slope=null,aspect=null;if([E,W,N,S].every(finite)){const dx=(E-W)/60,dy=(N-S)/60;slope=Math.atan(Math.hypot(dx,dy))*180/Math.PI;if(slope>.03)aspect=(Math.atan2(-dx,-dy)*180/Math.PI+360)%360}
 const near=vals.slice(5).filter(finite).sort((x,y)=>x-y);const low=near.length>=4?near[Math.floor((near.length-1)*.25)]:null;const relative=finite(center)&&finite(low)?center-low:null;
 let waterRelative=null;if(geom.best&&finite(center)){const ll=offset(lat,lon,...geom.best.p),we=await elevation(...ll);if(finite(we))waterRelative=center-we}
 const waterDistance=geom.best?.d??null,featureDistance=geom.feature?.d??null;
 const water=coverage&&finite(waterDistance)?Math.round(25*clamp((800-waterDistance)/700,0,1)):null;
 // Conservative local-relief heuristic. Water proximity and old terrain are not evidence of artifacts.
 let terrace=null;if(finite(relative)&&finite(slope)){const rise=finite(waterRelative)?Math.max(relative,waterRelative):relative;const relief=rise<0?0:rise<1?rise:rise<=5?1:clamp(1-(rise-5)/15,.3,1);const gentle=slope<=5?1:clamp(1-(slope-5)/15,0,1);terrace=Math.round(25*relief*gentle)}
 const feature=coverage&&finite(featureDistance)?Math.round(20*clamp((500-featureDistance)/400,0,1)):coverage&&geom.best?0:null;
 const warnings=[];if(!finite(center)||vals.filter(finite).length<9)warnings.push('DEM samples are incomplete. Some terrain values are unknown.');if(!coverage)warnings.push('NHD data is incomplete or transfer-limited; automatic water and feature scores remain unknown.');if(!geom.best)warnings.push('No eligible mapped water feature found in the local search. This does not establish absence of water.');if(geom.best)warnings.push('Mapped water may be seasonal, altered or not fresh; verify against imagery and records.');
 const result={key,county,sampleCount:vals.filter(finite).length,elevation:center,slope,aspect,relative,waterRelative,waterDistance,waterType:geom.best?.kind||'',featureDistance,feature:geom.feature?.kind||'',warnings,scores:[water,terrace,feature]};
 if(warnings.length===0||finite(center)||good.length)terrainCache.set(key,result);return result
}
function terrainDisplay(t,lat,lon){const root=el('div');if(!t){append(root,el('p','Terrain has not been analyzed. Select Analyze terrain to request live 3DEP and NHD samples.','fine'));return root}const metrics=el('div','','metric-grid');const m=(label,value)=>append(el('div','','metric'),el('span',label),el('strong',value));const hl=v=>finite(v)?fmt(v*3.28084)+' ft / '+fmt(v)+' m':'Unknown';append(metrics,m('Elevation',hl(t.elevation)),m('Local slope',finite(t.slope)?fmt(t.slope)+'°':'Unknown'),m('Downhill aspect',aspectLabel(t.aspect)),m('Relative to nearby low ground',hl(t.relative)),m('Relative to nearest water',hl(t.waterRelative)),m('Nearest mapped water',finite(t.waterDistance)?fmt(t.waterDistance,0)+' m / '+fmt(t.waterDistance*3.28084,0)+' ft':'Unknown'));append(root,metrics,el('p',t.waterType||'No confirmed mapped natural water','fine'),el('p',t.feature?(t.feature+' estimate · '+fmt(t.featureDistance,0)+' m'):'No nearby feature estimate available.','fine'),el('p','Elevation samples: '+t.sampleCount+'/13 · one pin, not entire parcel.','fine'));for(const w of t.warnings||[])append(root,el('p',w,'fine'));return root}
async function inspectAt(lat,lon){const seq=++inspectSeq;inspection={lat,lon,county:'',terrain:null,pending:true};if(inspectMarker)inspectMarker.remove();inspectMarker=L.marker([lat,lon],{icon:L.divIcon({className:'inspect-icon',iconSize:[20,20]})}).addTo(map);setPage('inspect');try{const t=await analyzeTerrain(lat,lon);if(seq!==inspectSeq)return;inspection.terrain=t;inspection.county=t.county;inspection.pending=false;renderInspect()}catch(e){if(seq!==inspectSeq)return;inspection.pending=false;inspection.error='Terrain services unavailable. Retry.';renderInspect()}}
function renderInspect(){const root=$('inspection');root.replaceChildren();if(!inspection){root.append(el('p','Tap the map in Inspect mode.'));return}const p=inspection;append(root,el('h3','Selected point'),el('p',coords(p)),btn('Copy coordinates',()=>copy(coords(p))),el('p',p.county||'County unknown','fine'));if(p.pending)append(root,el('p','Sampling elevation and waterways…','intro'));else if(p.error)append(root,el('p',p.error,'error'),btn('Retry analysis',()=>inspectAt(p.lat,p.lon)));else append(root,terrainDisplay(p.terrain,p.lat,p.lon),btn('Refresh terrain',()=>{terrainCache.map.delete(terrainKey(p.lat,p.lon));inspectAt(p.lat,p.lon)}));append(root,btn('Save point as property',()=>openProperty(null,{lat:p.lat,lon:p.lon,county:p.county,terrain:p.terrain,scores:p.terrain?.scores?.map(auto=>({auto}))}),'primary'),countyBlock(p));}
// ---- Property importer and rate-limited address lookup ---------------------
let nominatimNext=0, geoQueue=new WorkQueue(1);
async function geocodeAddress(query){const q=query.trim();if(!q)return [];return geoQueue.run(async()=>{const delay=Math.max(0,nominatimNext-Date.now());if(delay)await sleep(delay);nominatimNext=Date.now()+1000;const url='https://nominatim.openstreetmap.org/search?'+qs({q,format:'jsonv2',limit:5,countrycodes:'us',viewbox:'-82.9,28.8,-81.3,26.9'});const cached=jsonCache.get(url);if(cached!==undefined)return cached;const data=await getJSON(url,{retries:0,timeout:18000});return Array.isArray(data)?data.filter(v=>validCoord(num(v.lat),num(v.lon))):[]})}
function parseCoords(text){const m=String(text||'').trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*,\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);if(!m)return null;const lat=Number(m[1]),lon=Number(m[2]);return validCoord(lat,lon)?{lat,lon}:null}
function urlCoords(url){try{const u=new URL(url),q=u.searchParams;const pair=q.get('ll')||q.get('center');if(pair){const c=parseCoords(pair);if(c)return c}const lat=q.get('lat')??q.get('latitude'),lon=q.get('lng')??q.get('lon')??q.get('longitude');if(lat!==null&&lon!==null&&validCoord(num(lat),num(lon)))return {lat:num(lat),lon:num(lon)};const m=decodeURIComponent(u.href).match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);return m?parseCoords(m[1]+','+m[2]):null}catch{return null}}
function slugHint(url){try{const path=decodeURIComponent(new URL(url).pathname);const parts=path.split('/').filter(Boolean);const s=parts.findLast(x=>/\d/.test(x)&&/[a-zA-Z]/.test(x)&&x.includes('-')&&!/^\d+_zpid/i.test(x));return s?s.replace(/[-_]/g,' ').slice(0,150):''}catch{return ''}}
const form=$('property-form');
function fillForm(p){for(const k of ['listing_url','name','address','price','acreage','county','parcel_id','notes','ownership','status'])form.elements[k].value=p[k]??'';form.elements.coords.value=validCoord(p.lat,p.lon)?coords(p):''}
function draftFromForm(){const p={...propEdit?.draft};for(const k of ['listing_url','name','address','price','acreage','county','parcel_id','notes','ownership','status'])p[k]=form.elements[k].value.trim();const c=parseCoords(form.elements.coords.value);p.lat=c?.lat??null;p.lon=c?.lon??null;return p}
function openProperty(id=null,overrides={}){if(mode==='pin')setMode('');const existing=id?findProperty(id):null;const base={...(existing||blankProperty()),...overrides};propEdit={id,draft:base};fillForm(base);$('property-dialog-title').textContent=id?'Edit property':'Add property';$('form-error').textContent='';$('geocode-results').replaceChildren();dialogOpen('property-dialog')}
function parseURLIntoForm(){const url=form.elements.listing_url.value.trim();if(!safeUrl(url))return;const c=urlCoords(url);if(c&&!form.elements.coords.value.trim())form.elements.coords.value=coords(c);if(!form.elements.address.value.trim()){const hint=slugHint(url);if(hint){form.elements.address.value=hint;$('form-error').textContent='Address suggested from URL slug; edit or verify before saving.'}}}
async function chooseGeocode(){const address=form.elements.address.value.trim();if(!address){$('form-error').textContent='Enter an address or use the map pin.';return}const result=$('geocode-results');result.replaceChildren(el('p','Searching address…','fine'));$('geocode').disabled=true;try{const query=address+(form.elements.county.value?' '+form.elements.county.value+' County, Florida':' Florida');const data=await geocodeAddress(query);result.replaceChildren(el('p',data.length?'Choose the correct match:':'No address matches. Use manual pinning.','fine'));for(const match of data){const row=btn(match.display_name,async()=>{const c={lat:num(match.lat),lon:num(match.lon)};form.elements.coords.value=coords(c);form.elements.address.value=match.display_name;result.replaceChildren(el('p','Address match selected. Confirm coordinates before saving.','fine'));const county=await detectCounty(c.lat,c.lon);if(county&&form.elements.coords.value===coords(c))form.elements.county.value=county;map?.setView([c.lat,c.lon],15)},'result-row');result.append(row)}}catch(e){result.replaceChildren(el('p','Address service unavailable. Try again or use a manual pin.','error'))}finally{$('geocode').disabled=false}}
async function submitProperty(e){e.preventDefault();const draft=draftFromForm(),rawCoords=form.elements.coords.value.trim(),err=$('form-error');err.textContent='';if(draft.listing_url&&!safeUrl(draft.listing_url)){err.textContent='Enter a valid HTTP or HTTPS listing URL.';return}if(rawCoords&&!parseCoords(rawCoords)){err.textContent='Coordinates must be latitude, longitude in valid ranges.';return}for(const k of ['price','acreage'])if(draft[k]!==''&&(!finite(num(draft[k]))||num(draft[k])<0)){err.textContent='Price and acreage must be nonnegative numbers.';return}if(!draft.name&&!draft.address&&!draft.listing_url&&!validCoord(draft.lat,draft.lon)){err.textContent='Enter a label, listing URL, address, or pin.';return}
 const original=propEdit.id?findProperty(propEdit.id):null;const p=blankProperty({...draft,id:original?.id??draft.id});if(original&&(original.lat!==p.lat||original.lon!==p.lon))clearTerrain(p);if(p.terrain?.scores)for(let i=0;i<3;i++)p.scores[i].auto=p.terrain.scores[i]??null;
 if(duplicate(p)&&!confirm('A property with a matching listing URL or nearby pin exists. Keep this duplicate?'))return;
 if(original)state.properties[state.properties.indexOf(original)]=p;else state.properties.push(p);if(p.lat!==null&&p.county===''){const key=terrainKey(p.lat,p.lon);detectCounty(p.lat,p.lon).then(c=>{const live=findProperty(p.id);if(c&&live&&!live.county&&validCoord(live.lat,live.lon)&&terrainKey(live.lat,live.lon)===key){live.county=c;changed()}})}
 dialogClose('property-dialog');propEdit=null;selectedId=p.id;changed();setPage('detail');if(validCoord(p.lat,p.lon))map?.setView([p.lat,p.lon],Math.max(map.getZoom(),13));toast('Property saved.')}
function chooseMapPin(fromForm=false){propEdit=fromForm?{id:propEdit.id,draft:draftFromForm()}:{id:null,draft:blankProperty()};dialogClose('property-dialog');if(mode!=='pin')setMode('pin');if(innerWidth<=760)togglePanel(true);toast('Tap the map to place the property pin.')}
function parseCSV(text){const s=String(text).replace(/^\uFEFF/,'');const rows=[];let row=[],cell='',quoted=false,afterQuote=false;for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++}else{quoted=false;afterQuote=true}}else cell+=c;continue}if(c==='"'&&cell===''&&!afterQuote){quoted=true;continue}if(c===','){row.push(cell);cell='';afterQuote=false;continue}if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';afterQuote=false;continue}cell+=c;afterQuote=false}if(quoted)throw Error('Unclosed quoted CSV cell.');if(row.length||cell!=='')rows.push([...row,cell]);return rows}
function csvCell(v){let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s.trim()))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
function csvText(headers,rows){return '\uFEFF'+headers.map(csvCell).join(',')+'\r\n'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')}
function prepareCSV(text){const data=parseCSV(text);if(!data.length)throw Error('Empty CSV.');const headers=data.shift().map(s=>s.trim().toLowerCase());if(!headers.some(h=>HEADERS.includes(h)))throw Error('No recognized columns. Download the template.');return data.filter(row=>row.some(c=>c.trim())).map((row,i)=>{const raw={};headers.forEach((h,j)=>{if(HEADERS.includes(h))raw[h]=row[j]??''});let errors=[];if(raw.listing_url&&!safeUrl(raw.listing_url))errors.push('Invalid listing URL (removed)');if(raw.county&&!Object.hasOwn(COUNTIES,raw.county)){const found=Object.keys(COUNTIES).find(c=>c.toLowerCase()===raw.county.trim().toLowerCase().replace(/ county$/,''));raw.county=found||'';if(!found)errors.push('County not recognized')}const lat=num(raw.lat),lon=num(raw.lon);if((raw.lat||raw.lon)&&!validCoord(lat,lon))errors.push('Invalid coordinates (unpinned)');for(const k of ['price','acreage'])if(raw[k]&&(!finite(num(raw[k]))||num(raw[k])<0))errors.push('Invalid '+k);const p=blankProperty(raw);if(!validCoord(p.lat,p.lon)&&p.listing_url){const c=urlCoords(p.listing_url);if(c)Object.assign(p,c)}if(!p.name&&!p.address&&!p.listing_url&&!validCoord(p.lat,p.lon))errors.push('Missing location or identifier');return {row:i+2,p,errors,invalid:!p.name&&!p.address&&!p.listing_url&&!validCoord(p.lat,p.lon)}})}
function renderCSVPreview(){const n=$('csv-preview');n.replaceChildren();if(!csvRows.length){n.append(el('p','No rows to import.','fine'));$('csv-save').disabled=true;return}const table=el('table'),head=el('tr');for(const h of ['Row','Property','Location / issues'])head.append(el('th',h));table.append(head);const seen=[...state.properties];for(const item of csvRows){const p=item.p;const tr=el('tr');const dup=duplicate(p,seen);seen.push(p);append(tr,el('td',item.row),el('td',p.name||p.address||p.listing_url||'Unnamed'),el('td',[coords(p),...item.errors,dup?'Possible duplicate':''].filter(Boolean).join(' · ')));table.append(tr)}append(n,el('p',csvRows.length+' rows ready for review.','fine'),append(el('div','','csv-table'),table));$('csv-save').disabled=false}
async function importCSV(){if(csvBusy)return;csvBusy=true;csvCancel=false;$('csv-save').disabled=true;$('csv-file').disabled=true;let added=0,skipped=0;for(let i=0;i<csvRows.length;i++){const item=csvRows[i],p=item.p;$('csv-progress').textContent='Processing '+(i+1)+' of '+csvRows.length+(csvCancel?' · Geocoding canceled; keeping unpinned rows.':'');if(item.invalid){skipped++;continue}if(!csvCancel&&$('csv-geocode').checked&&!validCoord(p.lat,p.lon)&&p.address){try{const matches=await geocodeAddress(p.address+' '+(p.county||'')+' Florida');if(!csvCancel&&matches.length){const chosen=await csvChooseMatch(p,matches);if(chosen){p.lat=num(chosen.lat);p.lon=num(chosen.lon);if(!p.county)p.county=await detectCounty(p.lat,p.lon)}}}catch{item.errors.push('Geocoding failed; kept unpinned')}}if(duplicate(p)&&$('csv-dupes').checked){skipped++;continue}state.properties.push(p);added++}
 csvBusy=false;$('csv-file').disabled=false;$('csv-save').disabled=false;csvRows=[];changed();$('csv-progress').textContent=added+' added · '+skipped+' skipped.';renderCSVPreview();toast('CSV imported. '+added+' added, '+skipped+' skipped.')}
let csvMatchResolve=null;
function csvChooseMatch(p,matches){return new Promise(resolve=>{csvMatchResolve=resolve;const node=$('csv-progress');node.replaceChildren(el('p','Confirm address match for '+(p.name||p.address)+':'));for(const match of matches)node.append(btn(match.display_name,()=>{csvMatchResolve=null;resolve(match)},'result-row'));node.append(btn('Keep unpinned',()=>{csvMatchResolve=null;resolve(null)}))})}
function cancelCSV(){if(csvBusy){csvCancel=true;if(csvMatchResolve){const done=csvMatchResolve;csvMatchResolve=null;done(null)}$('csv-progress').textContent='Geocoding canceled. Remaining rows will be retained unpinned.'}else dialogClose('csv-dialog')}
function exportJSON(){download('tampa-arrowhead-watchlist.json',JSON.stringify(state,null,2),'application/json')}
function importJSONFile(file){if(!file)return;file.text().then(text=>{let data;try{data=JSON.parse(text);if(data.version!==1||!Array.isArray(data.properties))throw Error('Expected a version 1 watchlist backup.');if(data.properties.some(p=>!p||typeof p!=='object'||Array.isArray(p)))throw Error('Invalid property records.');const next=data.properties.map(blankProperty);if(!confirm('Replace your current watchlist with '+next.length+' properties from this backup? Export your current list first if needed.'))return;const ids=new Set();for(const p of next){if(ids.has(p.id))p.id=uid();ids.add(p.id)}state.properties=next;restoreComparisonState(data);renderScoutZones();updateHome();state.prefs={layers:data.prefs?.layers&&typeof data.prefs.layers==='object'?data.prefs.layers:{},blend:['multiply','soft-light','normal'].includes(data.prefs?.blend)?data.prefs.blend:'multiply'};state.outreachDefaults={visitor:typeof data.outreachDefaults?.visitor==='string'?data.outreachDefaults.visitor:'Andrew'};for(const d of layerDefs){const pref=layerPref(d);if(pref.on&&!map.hasLayer(layerObjects[d.id]))map.addLayer(layerObjects[d.id]);if(!pref.on&&map.hasLayer(layerObjects[d.id]))map.removeLayer(layerObjects[d.id]);setOpacity(d,pref.opacity)}$('blend').value=state.prefs.blend;setBlend();renderLayers();scheduleWater();updateHome();selectedId=null;changed();setPage('watchlist');toast('Watchlist restored.')}catch(e){toast('Import failed: '+e.message)}})}
function exportCSV(){const extra=['ownership','status','owner','owner_contact','owner_email','owner_phone','total_known_score','known_criteria','harney_similarity_percent','harney_measured_weight','harney_water_compared',...CRITERIA.flatMap((_,i)=>['criterion_'+(i+1)+'_automatic','criterion_'+(i+1)+'_manual','criterion_'+(i+1)+'_notes'])];const rows=state.properties.map(p=>[...HEADERS.map(k=>p[k]),p.ownership,p.status,p.owner,p.ownerContact,p.ownerEmail,p.ownerPhone,score(p).total,score(p).known,similarityFor(p).score,similarityFor(p).coverage,similarityFor(p).waterCompared?'yes':'no',...p.scores.flatMap(s=>[s.auto,s.manual,s.note])]);download('tampa-arrowhead-watchlist.csv',csvText([...HEADERS,...extra],rows),'text/csv;charset=utf-8')}
// ---- Ranked watchlist, parcel directory, scoring editor --------------------
function displayName(p){return p.name||p.address||p.listing_url||('Property '+coords(p))}
function sortedProperties(){const county=$('county-filter').value,status=$('status-filter').value,sort=$('sort').value;const list=state.properties.filter(p=>(!county||p.county===county)&&(!status||p.status===status));const ppa=p=>finite(p.price)&&finite(p.acreage)&&p.acreage>0?p.price/p.acreage:null;const asc=(a,b)=>a===null?(b===null?0:1):b===null?-1:a-b;const tie=(a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id);return list.sort((a,b)=>{if(sort==='similarity')return compareRank(similarityFor(a),similarityFor(b))||tie(a,b);if(sort==='price')return asc(a.price,b.price)||tie(a,b);if(sort==='acreage')return asc(a.acreage===null?null:-a.acreage,b.acreage===null?null:-b.acreage)||tie(a,b);if(sort==='ppa')return asc(ppa(a),ppa(b))||tie(a,b);const x=score(a),y=score(b);return (y.total-x.total)||(y.known-x.known)||tie(a,b)})}
function scoreText(p){const s=score(p);return s.known===0?'?':s.total+'/100'}
function renderList(){const container=$('watchlist');container.replaceChildren();$('count').textContent=state.properties.length;const list=sortedProperties();if(!list.length){const n=el('div','','empty');append(n,el('div','⌖','symbol'),el('h3',state.properties.length?'No matching properties':'Your scouting map is empty'),el('p',state.properties.length?'Change the county or status filters.':'Find rural land listings, drop a map pin, or import a CSV to begin. Nothing is saved until you add it.'),btn(state.properties.length?'Clear filters':'Find land for sale',()=>{if(state.properties.length){$('county-filter').value='';$('status-filter').value='';renderList()}else setPage('find')},'primary'));container.append(n);return}
 for(const p of list){const s=score(p),card=el('button','','property-card');card.type='button';append(card,append(el('div','','card-top'),append(el('div'),el('h3',displayName(p)),el('p',(p.county?p.county+' County · ':'')+coords(p),'card-sub')),el('div',scoreText(p),'score-pill')),append(el('div','','card-meta'),el('span',p.status,'chip'),el('span',p.ownership,'chip'),el('span',s.known+'/5 criteria','chip'),el('span',similarityLabel(similarityFor(p)),'chip')),el('p',money(p.price)+' · '+(finite(p.acreage)?p.acreage+' acres':'Unknown acreage')+(finite(p.price)&&p.acreage>0?' · '+money(p.price/p.acreage)+'/ac':''),'card-sub'));card.addEventListener('click',()=>{selectedId=p.id;setPage('detail')});container.append(card)}
}
function renderPins(){if(!map||!pinGroup)return;pinGroup.clearLayers();for(const p of state.properties){if(!validCoord(p.lat,p.lon))continue;const s=score(p),color=s.known===0?'#5a6963':s.total>=75?'#2b9151':s.total>=50?'#9e8323':'#975b38';const icon=L.divIcon({className:'pin-icon',html:el('span',s.known?s.total:'?'),iconSize:[36,36],iconAnchor:[18,18]});const marker=L.marker([p.lat,p.lon],{icon,draggable:true,title:displayName(p)});marker.on('add',()=>{marker.getElement().style.backgroundColor=color});const content=el('div');append(content,el('strong',displayName(p)),el('p','Potential: '+scoreText(p)+' · '+s.known+'/5 criteria'),btn('Open property',()=>{selectedId=p.id;setPage('detail')}));marker.bindPopup(content);marker.on('dragend',()=>{const q=marker.getLatLng();p.lat=q.lat;p.lon=q.lng;p.county='';clearTerrain(p);changed();const key=terrainKey(p.lat,p.lon);detectCounty(p.lat,p.lon).then(c=>{if(c&&findProperty(p.id)&&validCoord(p.lat,p.lon)&&terrainKey(p.lat,p.lon)===key){p.county=c;changed()}});toast('Pin moved. Automatic terrain scores cleared.')});marker.addTo(pinGroup)}}
function directoryRow(county){const d=COUNTIES[county];const row=el('div','','directory-row');append(row,el('strong',county+' County'),append(el('div','','county-links'),link('Property Appraiser',d.pa,'action'),d.gis?link('GIS map',d.gis,'action'):null),d.note?el('p',d.note,'fine'):null);return row}
function countyBlock(p){const box=el('div','','score-box');append(box,el('h3','Public parcel and owner records'),el('p','Official county sites may show public owner names and mailing addresses. These links open county portals, not a specific parcel. If the owner is unavailable, ask the listing agent.','fine'));if(p.county&&COUNTIES[p.county])append(box,directoryRow(p.county));else append(box,el('p','County not detected. Choose a county in the property editor or use the directory.','fine'),...Object.keys(COUNTIES).map(directoryRow));append(box,btn('Copy address / parcel ID / coordinates',()=>copy([p.address,p.parcel_id?('Parcel ID: '+p.parcel_id):'',validCoord(p.lat,p.lon)?coords(p):''].filter(Boolean).join('\n'))));return box}
function ownerFields(p){const box=el('div','','score-box');append(box,el('h3','Owner / listing agent'));const grid=el('div','','form-grid');for(const [k,labelText] of [['owner','Owner or agent name'],['ownerContact','Mailing address / notes'],['ownerEmail','Email'],['ownerPhone','Phone']]){const c=k==='ownerContact'?area(p[k],2):input(p[k]);const l=field(labelText,c);if(k==='ownerContact'||k==='owner')l.classList.add('wide');c.addEventListener('change',()=>{p[k]=c.value;persist()});grid.append(l)}append(box,grid,el('p','Enter public or voluntarily provided contact details manually. No owner data is scraped.','fine'));return box}
function scoreEditor(p){const box=el('div','','score-box'),s=score(p);append(box,el('h3','Arrowhead potential'),el('p',s.total+' known points / 100 · '+(5-s.known)+' unknown criteria','intro'));const meter=el('div','','score-meter'),fill=el('div');fill.style.width=s.total+'%';meter.append(fill);box.append(meter);for(let i=0;i<5;i++){const [title,max]=CRITERIA[i],v=p.scores[i],effective=v.manual??v.auto;const row=el('div','','score-row');append(row,append(el('header'),el('span',title),el('strong',effective===null?'Unknown':effective+' / '+max)),el('small',v.manual!==null?'Manual override':v.auto!==null?'Automatic suggestion':'Unknown (not scored)'));
 if(i===3){const labels=['Unknown','Wooded / mostly undisturbed (20)','Older pasture (15)','Partly disturbed (8)','Heavily developed / mined (0)'];const optionsValues=[null,20,15,8,0];const sel=select(labels,labels[optionsValues.indexOf(v.manual)]||'Unknown');sel.addEventListener('change',()=>{v.manual=optionsValues[labels.indexOf(sel.value)];changed()});row.append(sel)}
 const slider=input('','range');slider.min=0;slider.max=max;slider.step=1;slider.value=effective??0;slider.setAttribute('aria-label',title+' manual score');slider.addEventListener('change',()=>{v.manual=Number(slider.value);changed()});row.append(slider);const note=input(v.note);note.placeholder='Criterion notes';note.setAttribute('aria-label',title+' notes');note.addEventListener('change',()=>{v.note=note.value;persist()});append(row,append(el('div','','action-row'),btn(v.auto===null?'Clear manual score':'Use automatic',()=>{v.manual=null;changed()})),note);box.append(row)}append(box,el('p','Incomplete totals are known points, not normalized estimates. Ties favor more known criteria, then oldest entry. A score is a scouting heuristic, not evidence of artifacts.','fine'));return box}
const analyzing=new Set();
async function analyzeProperty(p,force=false){if(!validCoord(p.lat,p.lon)){toast('Add a map pin first.');return}if(analyzing.has(p.id))return;const key=terrainKey(p.lat,p.lon);analyzing.add(p.id);renderDetail();try{const t=await analyzeTerrain(p.lat,p.lon,{force});const live=findProperty(p.id);if(!live||!validCoord(live.lat,live.lon)||terrainKey(live.lat,live.lon)!==key)return;live.terrain=t;if(t.county)live.county=t.county;for(let i=0;i<3;i++)live.scores[i].auto=t.scores[i];persist();renderList();renderPins();toast('Terrain sampling completed. Review suggested scores.')}catch(e){toast('Terrain request failed. Try again.')}finally{analyzing.delete(p.id);if(currentPage==='detail'&&selectedId===p.id)renderDetail()}}
function renderDetail(){const root=$('property-detail');root.replaceChildren();const p=findProperty(selectedId);if(!p){setPage('watchlist');return}const title=el('div','','detail-top');append(title,el('h2',displayName(p)),el('div',scoreText(p),'score-pill'));append(root,btn('‹ Back to watchlist',()=>setPage('watchlist')),title,el('p',(p.county?p.county+' County · ':'')+coords(p),'fine'),el('p',money(p.price)+' · '+(finite(p.acreage)?p.acreage+' acres':'Unknown acreage')+' · '+p.ownership,'fine'),p.listing_url?link('Open listing',p.listing_url,'action'):null,p.notes?el('p',p.notes):null);
 const zoom=btn('Zoom to pin',()=>{if(validCoord(p.lat,p.lon))map?.setView([p.lat,p.lon],15);else toast('This property is unpinned.')});zoom.disabled=!validCoord(p.lat,p.lon);append(root,append(el('div','','action-row wrap'),btn('Edit',()=>openProperty(p.id)),zoom,btn('Delete',()=>{if(confirm('Delete this property and its saved notes?')){state.properties=state.properties.filter(x=>x.id!==p.id);selectedId=null;changed();setPage('watchlist')}})));
 const stat=select(STATUS,p.status),own=select(OWNERSHIP,p.ownership);stat.addEventListener('change',()=>{p.status=stat.value;changed()});own.addEventListener('change',()=>{p.ownership=own.value;changed()});append(root,append(el('div','','form-grid'),field('Status',stat),field('Ownership',own)));
 const analyze=btn(analyzing.has(p.id)?'Analyzing terrain…':p.terrain?'Analyze terrain again':'Analyze terrain',()=>analyzeProperty(p,!!p.terrain),'primary');analyze.disabled=analyzing.has(p.id)||!validCoord(p.lat,p.lon);append(root,append(el('div','','action-row wrap'),analyze,btn('Compare to Harney',()=>compareSingleProperty(p)),btn('Quick message',()=>{selectedId=p.id;quickDraftId=p.id;setPage('message')})),el('div',similarityLabel(similarityFor(p)),'similarity-note'),fold('Terrain measurements',terrainDisplay(p.terrain,p.lat,p.lon)),fold('100-point score and manual overrides',scoreEditor(p)),fold('Parcel / owner lookup',countyBlock(p),ownerFields(p)),fold('Full outreach templates',outreachPanel(p)))}
// ---- Search launchers -----------------------------------------------------
function searchParameters(){return {county:$('search-county').value,zone:activeSearchZone,mode:$('search-mode').value,acres:$('search-acres').value,price:$('search-price').value}}
function filterDescription(){const p=searchParameters();return [(p.zone?p.zone.search+' area · ':'')+p.county+' County, Florida',p.mode.replace(' OR ',' / '),p.acres?'Minimum acreage: '+p.acres:'Any acreage',p.price?'Maximum price: '+money(Number(p.price)):'Any price'].join(' · ')}
function renderSearch(){const p=searchParameters(),root=$('search-links');root.replaceChildren();const slug=p.county.toLowerCase();$('area-search-context').replaceChildren();if(p.zone)append($('area-search-context'),el('p','Area: '+p.zone.name,'similarity-note'),link('Properties for Sale Here',zoneSaleURL(p.zone),'action wide-action'));const sites=[
 ['LandWatch','landwatch.com','https://www.landwatch.com/florida-land-for-sale/'+slug+'-county'],
 ['Land.com','land.com','https://www.land.com/'+p.county+'-County-FL/all-land/'],
 ['Zillow','zillow.com','https://www.zillow.com/'+slug+'-county-fl/land/'],
 ['Redfin','redfin.com',p.county==='Hillsborough'?'https://www.redfin.com/county/436/FL/Hillsborough-County/filter/property-type=land':'']];
 for(const [name,domain,direct] of sites){const keywords='site:'+domain+' '+(p.zone?'"'+p.zone.search+'" ':'')+'"'+p.county+' County" Florida land for sale '+p.mode+(p.acres?' '+p.acres+' acres':'')+(p.price?' under $'+p.price:'');const row=el('div','','directory-row');append(row,el('strong',name),append(el('div','','search-link'),direct?link('County page',direct,'action'):null,link('Keyword search','https://www.google.com/search?q='+encodeURIComponent(keywords),'action')));root.append(row)}root.append(el('p',filterDescription(),'fine'),el('p','Keyword searches are suggestions, not guaranteed exact filters. Apply acreage and price on the listing site.','fine'))}
// ---- Outreach: editable drafts, explicit user approval, and print ----------
function outreachDefaults(p){return {visitor:state.outreachDefaults.visitor||'Andrew',owner:p.owner||'Property owner',description:p.address||p.name||coords(p),offer:'50',unit:'per visit',dates:'[proposed dates]',people:'1',contact:'[your contact info]',activity:'walk and surface-hunt',finds:'[agree in advance who keeps finds]',...p.outreach}}
function outreachText(f){const name=f.owner||'Property owner',description=f.description||'your property',offer=f.offer?'$'+String(f.offer).replace(/^\$/,'')+' '+f.unit:'an agreed payment';const activity=f.activity==='limited digging in agreed spots'?'walk, surface-hunt, and limited digging only in mutually agreed spots':'walk and surface-hunt only (no digging)';const care='I would stay within agreed boundaries, close gates, avoid livestock and crops, pack out trash, and backfill any approved holes and restore the surface. I would stop and notify you and the authorities if I encountered anything that may be a burial or human remains.';const consent='I will not enter without your written permission, and we can agree in advance who keeps any finds.';const core='I’m '+f.visitor+', a hobbyist interested in local history. Would you consider '+offer+' for written permission for '+f.people+' person(s) to '+activity+' at '+description+' on '+f.dates+'? '+care+' '+consent;const subject='Written permission request: '+description;return {subject,sms:'Hi '+name+', '+core+' Thank you! '+f.visitor+' '+f.contact,email:'Hi '+name+',\n\n'+core+'\n\nPlease let me know if you would be open to discussing this. Thank you for your time.\n\n'+f.visitor+'\n'+f.contact,letter:'Dear '+name+',\n\n'+core+'\n\nThank you for considering my request.\n\n'+f.visitor+'\n'+f.contact}}
function permittedOutreach(p){if(p.ownership==='Public'){toast('Outreach is disabled for public land.');return false}if(p.ownership!=='Private — confirmed'){if(!confirm('Confirm you have checked official parcel and boundary records and this property is privately owned. Continue only if confirmed.'))return false;p.ownership='Private — confirmed';persist();renderList();renderPins();if(currentPage==='detail')renderDetail()}return true}
function printText(text){const sheet=el('div',text,'print-sheet');document.body.append(sheet);const clean=()=>sheet.remove();window.addEventListener('afterprint',clean,{once:true});window.print();setTimeout(clean,1000)}
function permissionText(f){return 'PRIVATE LAND WRITTEN PERMISSION AGREEMENT\n\nOwner: '+f.owner+'\nVisitor: '+f.visitor+'\nProperty / boundaries: '+f.description+'\nDates and times: '+f.dates+'\nNumber of visitors: '+f.people+'\nAllowed activities: '+f.activity+'\nPayment: $'+f.offer+' '+f.unit+'\nOwnership of finds: '+f.finds+'\nVisitor contact: '+f.contact+'\n\nThe owner confirms they have authority to grant access to the private property described above. No public or state-owned lands, waterways, riverbeds, protected sites, mounds, shell deposits, burial sites, or human remains may be disturbed. The visitor will remain within agreed boundaries, close gates, avoid crops and livestock, remove trash, and backfill any specifically approved holes and restore the surface. If possible burials or human remains are encountered, stop immediately, do not disturb them, and notify the owner and law enforcement or the district medical examiner. No entry is allowed before this agreement is signed. Any limitations or additional conditions: ____________________________________________\n\nOwner signature: __________________________  Date: __________\n\nVisitor signature: _________________________  Date: __________\n\n'+LEGAL}
function outreachPanel(p){const box=el('div','','outreach-block');append(box,el('h3','Landowner outreach'));const legal=el('div','','legal');legalBox(legal);append(box,legal);
 if(p.ownership==='Public'){append(box,el('p','Public property: outreach is disabled. Search only private parcels with written permission.','error'));return box}
 if(p.ownership!=='Private — confirmed')append(box,el('p','Verify private ownership in official records before opening an SMS or email draft. You will be asked to confirm.','fine'));
 const f=outreachDefaults(p),grid=el('div','','form-grid');const controls={};for(const [k,labelText] of [['visitor','Your name'],['owner','Owner name'],['description','Property address / description'],['offer','Offer ($)'],['unit','Payment basis'],['dates','Proposed dates'],['people','Number of people'],['contact','Your contact info'],['activity','Activity'],['finds','Ownership of finds']]){let c;if(k==='unit')c=select(['per visit','per day'],f[k]);else if(k==='activity')c=select(['walk and surface-hunt','limited digging in agreed spots'],f[k]);else c=input(f[k]);const l=field(labelText,c);if(['description','contact','dates','activity','finds'].includes(k))l.classList.add('wide');controls[k]=c;grid.append(l)}box.append(grid);
 const drafts=outreachText(f),templates={...drafts,...p.templates};const sms=area(templates.sms,7),subject=input(templates.subject),email=area(templates.email,10),letter=area(templates.letter,10);const templateCtrls={sms,subject,email,letter};
 const readFields=()=>{for(const k of Object.keys(controls))p.outreach[k]=controls[k].value.trim();state.outreachDefaults.visitor=p.outreach.visitor||'Andrew';persist();return outreachDefaults(p)};
 const saveTemplates=()=>{readFields();for(const k of Object.keys(templateCtrls))p.templates[k]=templateCtrls[k].value;persist()};
 for(const c of Object.values(controls))c.addEventListener('change',()=>{readFields();const d=outreachText(outreachDefaults(p));for(const [k,t] of Object.entries(templateCtrls)){if(!(k in p.templates))t.value=d[k]}});
 for(const [k,t] of Object.entries(templateCtrls))t.addEventListener('input',()=>{p.templates[k]=t.value;persist()});
 const action= (kind)=>{saveTemplates();if(!permittedOutreach(p))return;const body=kind==='sms'?sms.value:email.value;if(kind==='sms'){const phone=p.ownerPhone.trim();location.href='sms:'+encodeURIComponent(phone)+'?body='+encodeURIComponent(body)}else{location.href='mailto:'+encodeURIComponent(p.ownerEmail.trim())+'?'+qs({subject:subject.value,body}).replace(/\+/g,'%20')}};
 append(box,btn('Regenerate defaults from fields',()=>{if(confirm('Replace edited templates with defaults using current fields?')){readFields();p.templates={};persist();renderDetail()}}),el('h4','SMS'),sms,append(el('div','','action-row'),btn('Copy message',()=>{saveTemplates();copy(sms.value)}),btn('Open SMS',()=>action('sms'))),el('h4','Email'),field('Subject',subject),email,append(el('div','','action-row'),btn('Copy email',()=>{saveTemplates();copy('Subject: '+subject.value+'\n\n'+email.value)}),btn('Open email',()=>action('email'))),el('h4','Short letter / postcard'),letter,append(el('div','','action-row'),btn('Copy letter',()=>{saveTemplates();copy(letter.value)}),btn('Print letter',()=>{saveTemplates();if(permittedOutreach(p))printText(letter.value)})),append(el('div','','action-row wrap'),btn('Save edited templates',()=>{saveTemplates();toast('Templates saved.')}),btn('Print permission agreement',()=>{const f=readFields();if(permittedOutreach(p))printText(permissionText(f))}),btn('Mark as contacted',()=>{saveTemplates();if(permittedOutreach(p)){p.status='Contacted';changed();toast('Marked as contacted. No message sent.')}})),el('p','Nothing is sent automatically. Review drafts and send them yourself. Obtain signed permission and agree on ownership of finds before entering.','fine'));return box
}
// ---- Application initialization and event wiring ---------------------------
function init(){
 readState();
 options($('county-filter'),Object.keys(COUNTIES));options($('search-county'),Object.keys(COUNTIES));options(form.elements.county,Object.keys(COUNTIES));options(form.elements.status,STATUS);options($('status-filter'),STATUS);
 for(const n of document.querySelectorAll('.legal'))legalBox(n);
 for(const id of ['directory','guide-directory'])for(const c of Object.keys(COUNTIES))$(id).append(directoryRow(c));
 for(const [name,lat,lon] of RIVERS)$('rivers').append(btn(name,()=>{map?.setView([lat,lon],12);$('river-menu').classList.add('hidden');$('jump-toggle').setAttribute('aria-expanded','false')}));
 $('jump-toggle').addEventListener('click',()=>{const hidden=$('river-menu').classList.toggle('hidden');$('jump-toggle').setAttribute('aria-expanded',String(!hidden))});
 $('inspect-mode').addEventListener('click',()=>{if(map)setMode('inspect');else toast('Map unavailable.')});
 $('pin-mode').addEventListener('click',()=>{if(!map){toast('Map unavailable. Enter coordinates manually.');return}if(mode==='pin'){setMode('');propEdit=null}else chooseMapPin()});
 $('panel-toggle').addEventListener('click',()=>togglePanel());
 $('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();map?.invalidateSize()}catch{toast('Fullscreen is not supported in this browser.')}});if(!document.documentElement.requestFullscreen)$('fullscreen').hidden=true;
 $('locate').addEventListener('click',()=>{if(!map||!navigator.geolocation){toast('Location unavailable.');return}navigator.geolocation.getCurrentPosition(pos=>{const {latitude,longitude}=pos.coords;if(myMarker)myMarker.remove();myMarker=L.circleMarker([latitude,longitude],{radius:8,color:'#fff',fillColor:'#66b6ff',fillOpacity:1,weight:2}).addTo(map);map.setView([latitude,longitude],14)},()=>toast('Location permission denied or unavailable.'),{enableHighAccuracy:false,timeout:15000})});
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>setPage(b.dataset.tab)));
 document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.close==='csv-dialog')cancelCSV();else{dialogClose(b.dataset.close);propEdit=null}}));
 $('property-dialog').addEventListener('cancel',()=>{propEdit=null});
 $('csv-dialog').addEventListener('cancel',e=>{if(csvBusy){e.preventDefault();cancelCSV()}});
 $('add-property').addEventListener('click',()=>openProperty());$('find-import').addEventListener('click',()=>openProperty(null,{county:$('search-county').value}));
 $('form-pin').addEventListener('click',()=>{if(map)chooseMapPin(true);else toast('Map unavailable. Enter coordinates manually.')});$('geocode').addEventListener('click',chooseGeocode);form.elements.listing_url.addEventListener('change',parseURLIntoForm);form.addEventListener('submit',submitProperty);
 $('sort').addEventListener('change',renderList);$('county-filter').addEventListener('change',renderList);$('status-filter').addEventListener('change',renderList);
 $('blend').addEventListener('change',()=>{state.prefs.blend=$('blend').value;setBlend();persist()});
 for(const id of ['search-county','search-mode','search-acres','search-price'])$(id).addEventListener('input',()=>{if(id==='search-county'&&activeSearchZone?.county!==$('search-county').value)activeSearchZone=null;renderSearch()});$('copy-filters').addEventListener('click',()=>copy(filterDescription()));renderSearch();
 $('import-csv').addEventListener('click',()=>{if(!csvBusy){csvRows=[];$('csv-file').value='';$('csv-progress').textContent='';renderCSVPreview()}dialogOpen('csv-dialog')});$('csv-template').addEventListener('click',()=>download('tampa-arrowhead-import-template.csv',csvText(HEADERS,[]),'text/csv;charset=utf-8'));
 $('csv-file').addEventListener('change',async()=>{try{const f=$('csv-file').files[0];if(!f)return;csvRows=prepareCSV(await f.text());renderCSVPreview()}catch(e){csvRows=[];renderCSVPreview();$('csv-progress').textContent='CSV error: '+e.message}});
 $('csv-save').addEventListener('click',importCSV);$('csv-cancel').addEventListener('click',cancelCSV);
 $('export-json').addEventListener('click',exportJSON);$('export-csv').addEventListener('click',exportCSV);$('import-json').addEventListener('click',()=>{$('json-file').value='';$('json-file').click()});$('json-file').addEventListener('change',()=>importJSONFile($('json-file').files[0]));
 initMap();renderList();initV2();setPage('home');
}
// ---- V2: field mode, provisional Harney benchmark and measured comparisons ---
let scoutGroup=null,activeSearchZone=null,selectedZoneId=null,comparisonController=null,comparisonProgress='',quickDraftId=null;
const PROFILE_FIELDS=['elevation','relative','slope','waterDistance','featureDistance'];
const MATCH_DIMENSIONS=[
 ['waterDistance','Mapped natural-water distance',40,600],
 ['relative','Height above nearby low ground',30,6],
 ['slope','Local slope',20,4],
 ['featureDistance','Mapped bend / confluence distance',10,500]
];
function cleanProfile(raw,key){
 if(!raw||raw.key!==key)return null;
 const out={key,waterComplete:raw.waterComplete===true,samples:finite(raw.samples)?clamp(Math.floor(raw.samples),0,5):0};
 for(const k of PROFILE_FIELDS)out[k]=finite(raw[k])?raw[k]:null;
 if(!out.waterComplete){out.waterDistance=null;out.featureDistance=null}
 return out;
}
function restoreComparisonState(raw){
 comparisonController?.abort();
 const r=raw.reference;
 state.reference=validCoord(r?.lat,r?.lon)&&r.source==='user'?{lat:r.lat,lon:r.lon,source:'user'}:{...HARNEY_DEFAULT};
 state.reference.profile=null;
 state.comparisonProfiles={};
 const entries=Object.entries(raw.comparisonProfiles&&typeof raw.comparisonProfiles==='object'?raw.comparisonProfiles:{}).slice(-60);
 for(const [key,v] of entries){if(!/^-?\d+\.\d{6},-?\d+\.\d{6}$/.test(key))continue;const cleaned=cleanProfile(v,key);if(cleaned)state.comparisonProfiles[key]=cleaned}
 const key=terrainKey(state.reference.lat,state.reference.lon),profile=cleanProfile(r?.profile,key);
 if(profile)state.comparisonProfiles[key]=profile;
}
function profileAt(lat,lon){return validCoord(lat,lon)?state.comparisonProfiles[terrainKey(lat,lon)]||null:null}
function referenceProfile(){return profileAt(state.reference.lat,state.reference.lon)}
function saveComparisonProfile(p){const key=p.key;delete state.comparisonProfiles[key];state.comparisonProfiles[key]=p;const keys=Object.keys(state.comparisonProfiles);for(const k of keys.slice(0,Math.max(0,keys.length-60)))delete state.comparisonProfiles[k];if(key===terrainKey(state.reference.lat,state.reference.lon))state.reference.profile=p;persist()}
function comparisonValue(reference,candidate){
 if(!reference||!candidate)return {score:null,coverage:0,complete:false,waterCompared:false,dimensions:[]};
 let weighted=0,coverage=0,waterCompared=false;const dimensions=[];
 for(const [key,label,weight,tolerance] of MATCH_DIMENSIONS){
  const a=reference[key],b=candidate[key];const comparable=finite(a)&&finite(b)&&(!(key==='waterDistance'||key==='featureDistance')||(reference.waterComplete&&candidate.waterComplete));
  if(comparable){const similarity=clamp(1-Math.abs(a-b)/tolerance,0,1);weighted+=similarity*weight;coverage+=weight;if(key==='waterDistance')waterCompared=true;dimensions.push({label,weight,reference:a,candidate:b,similarity:Math.round(similarity*100)})}
 }
 return {score:coverage>=40?Math.round(weighted/coverage*100):null,coverage,complete:coverage===100,waterCompared,dimensions};
}
function similarityFor(p){return comparisonValue(referenceProfile(),profileAt(p.lat,p.lon))}
function similarityLabel(v){if(v.score===null)return v.coverage?'Harney: insufficient data · '+v.coverage+'% weight':'Harney: not measured';if(v.complete)return 'Harney match '+v.score+'%';return 'Harney partial '+v.score+'% · '+v.coverage+'% measured'+(!v.waterCompared?' · water unknown':'')}
function compareRank(a,b){const rank=v=>v.score===null?0:v.complete?3:v.waterCompared?2:1;return rank(b)-rank(a)||((b.score??-1)-(a.score??-1))||b.coverage-a.coverage}
function fold(title,...children){const d=el('details','','fold');append(d,el('summary',title),...children);return d}
function refText(){return state.reference.source==='user'?'User-set coordinate • not independently address-verified':'Address unverified • official USGS river-corridor anchor'}
function updateHome(){if(!$('home-ref-status'))return;$('home-ref-status').textContent=refText();const terrain=layerDefs.filter(d=>d.group==='3DEP · LiDAR-derived terrain');const on=terrain.some(d=>layerPref(d).on);$('lidar-toggle').setAttribute('aria-pressed',String(on));$('lidar-state').textContent=on?'Terrain on · tap to turn off':'Terrain off · tap to turn on'}
function toggleLidar(){if(!map){toast('Map unavailable. Reload to use LiDAR.');return}const terrain=layerDefs.filter(d=>d.group==='3DEP · LiDAR-derived terrain');const active=terrain.some(d=>layerPref(d).on);for(const d of terrain){const p=layerPref(d);p.on=!active&&d.id==='hill';saveLayer(d,p);const l=layerObjects[d.id];if(p.on&&!map.hasLayer(l))map.addLayer(l);if(!p.on&&map.hasLayer(l)){map.removeLayer(l);clearMessage(d.id)}}updateHome();toast(active?'Terrain layers off.':'3DEP hillshade requested. If unavailable, try shaded relief in Map layers.')}
function setReference(lat,lon,source){if(!validCoord(lat,lon))return;comparisonController?.abort();state.reference={lat,lon,source,profile:profileAt(lat,lon)};persist();renderScoutZones();renderList();updateHome()}
function jumpReference(){if(mode)setMode(mode);map?.setView([state.reference.lat,state.reference.lon],14);setPage('reference')}
function renderScoutZones(){
 if(!map)return;if(scoutGroup)scoutGroup.remove();scoutGroup=L.layerGroup().addTo(map);
 const r=state.reference;
 const ref=L.marker([r.lat,r.lon],{icon:L.divIcon({className:'reference-map-icon',html:el('span','◎'),iconSize:[44,44],iconAnchor:[22,22]}),zIndexOffset:650,title:REFERENCE_ADDRESS+' · '+refText()});
 ref.bindTooltip('711 Harney Road · '+(r.source==='user'?'user-set':'approximate corridor anchor'));ref.on('click',jumpReference);ref.addTo(scoutGroup);
 ZONES.forEach((z,i)=>{
  const circle=L.circle([z.lat,z.lon],{radius:z.radius,color:'#b4da8e',weight:1.5,fillColor:'#b4da8e',fillOpacity:.09,dashArray:'5 9',bubblingMouseEvents:false,interactive:true});circle.on('click',()=>selectArea(z,false));circle.addTo(scoutGroup);
  const marker=L.marker([z.lat,z.lon],{icon:L.divIcon({className:'zone-map-icon',html:el('span',String(i+1)),iconSize:[42,42],iconAnchor:[21,21]}),title:z.name,zIndexOffset:500});
  marker.bindTooltip(z.name,{direction:'top'});marker.on('click',()=>selectArea(z,false));marker.addTo(scoutGroup)
 });
}
function selectArea(z,jump=true){selectedZoneId=z.id;if(mode)setMode(mode);if(jump)map?.setView([z.lat,z.lon],12);setPage('areas');requestAnimationFrame(()=>document.getElementById('zone-'+z.id)?.scrollIntoView({block:'nearest'}))}
function zoneSaleURL(z){return 'https://www.google.com/search?q='+encodeURIComponent(z.search+' '+z.county+' County Florida vacant acreage land for sale') }
function openAreaSearch(z){activeSearchZone=z;$('search-county').value=z.county;renderSearch();setPage('find')}
function profileSummary(p){
 if(!p)return el('p','Not measured yet. Run Search Similar or measure this reference.','fine');
 const g=el('div','','metric-grid');const row=(label,v)=>append(el('div','','metric'),el('span',label),el('strong',v));
 append(g,row('Elevation',finite(p.elevation)?fmt(p.elevation)+' m':'Unknown'),row('Local slope',finite(p.slope)?fmt(p.slope)+'°':'Unknown'),row('Height vs. nearby low ground',finite(p.relative)?fmt(p.relative)+' m':'Unknown'),row('Nearest mapped natural water',finite(p.waterDistance)&&p.waterComplete?fmt(p.waterDistance,0)+' m':'Unknown'));
 return g;
}
function renderReference(){
 const root=$('reference-content');root.replaceChildren();
 append(root,el('h3',REFERENCE_ADDRESS),el('p',refText(),'similarity-note'),el('p',state.reference.source==='proxy'?'The U.S. Census address geocoder returned no exact match. The pinned location is the official USGS “Hillsborough River at Harney” monitoring-location coordinate, not a verified house, parcel or dry-land spot.':'The coordinate is the benchmark you chose. Confirm it against the official parcel/address record before relying on property-specific conclusions.','fine'),el('p',coords(state.reference),'fine'),
 append(el('div','','action-row wrap'),btn('Jump to reference',()=>map?.setView([state.reference.lat,state.reference.lon],14)),btn('Search Similar to 711 Harney Rd',runSimilarSearch,'primary')),profileSummary(referenceProfile()),el('p','The comparison estimates terrain around the selected point. It cannot locate artifacts, establish permission, or describe a parcel boundary.','fine'));
 const box=el('div','','form-grid');const c=input(coords(state.reference));c.placeholder='Latitude, longitude';const coordField=field('Use your confirmed coordinates',c);coordField.classList.add('wide');append(box,coordField,btn('Set coordinates',()=>{const v=parseCoords(c.value);if(!v){toast('Enter valid latitude, longitude.');return}if(v.lat<26||v.lat>30||v.lon< -84||v.lon> -80){toast('Choose a reference within the central Florida region.');return}setReference(v.lat,v.lon,'user');renderReference();map?.setView([v.lat,v.lon],14)}),btn('Choose on map',()=>{if(!map){toast('Map unavailable.');return}if(mode!=='reference')setMode('reference');map.setView([state.reference.lat,state.reference.lon],14);if(innerWidth<761)togglePanel(true);toast('Tap your confirmed location on the map.')}));append(root,fold('Correct reference location',box,btn('Reset to USGS Harney corridor anchor',()=>{setReference(HARNEY_DEFAULT.lat,HARNEY_DEFAULT.lon,'proxy');renderReference();map?.setView([state.reference.lat,state.reference.lon],14)}),link('USGS Harney monitoring record',HARNEY_SOURCE,'action'),link('Hillsborough parcel search',COUNTIES.Hillsborough.pa,'action')))
}
function renderAreas(){
 const root=$('areas-content');root.replaceChildren();
 append(root,el('p','Broad watershed and river-corridor comparisons in five counties. The shaded circles are approximate search neighborhoods, not parcels or sites.','intro'),el('p',refText(),'similarity-note'));
 const row=el('div','','action-row wrap');append(row,btn(comparisonController?'Comparing…':'Search Similar to 711 Harney Rd',runSimilarSearch,'primary'),comparisonController?btn('Cancel',()=>comparisonController?.abort()):null);root.append(row);if(comparisonProgress)root.append(el('div',comparisonProgress,'progress-note'));
 append(root,el('p','Measured matches compare relative height, slope, water distance and mapped river geometry. If live data is missing, the app shows partial/unknown results.','fine'));
 const ordered=ZONES.map((z,i)=>({z,i,v:similarityFor(z)})).sort((a,b)=>compareRank(a.v,b.v)||a.i-b.i);
 for(const {z,i,v} of ordered){
  const card=el('article','','zone-card'+(selectedZoneId===z.id?' selected':''));card.id='zone-'+z.id;
  const scoreText=v.score===null?(v.coverage?'Insufficient':'Not measured'):v.score+'% '+(v.complete?'match':'partial');
  append(card,append(el('div','','zone-head'),append(el('div'),el('span',z.county+' County · Zone '+(i+1),'fine'),el('h3',z.name)),el('span',scoreText,'zone-score')),
   el('p',z.reason),v.coverage?el('p',similarityLabel(v),'fine'):null,
   append(el('div','','zone-actions'),btn('Jump to area',()=>selectArea(z,true)),link('Properties for Sale Here',zoneSaleURL(z),'action primary-zone')),
   fold('Area search & source',btn('Open listing filters',()=>openAreaSearch(z)),link('Watershed information',z.source,'action'),link('County parcel records',COUNTIES[z.county].pa,'action'),profileSummary(profileAt(z.lat,z.lon))));
  root.append(card)
 }
 const eligible=state.properties.filter(p=>validCoord(p.lat,p.lon));if(eligible.length){const orderedProps=[...eligible].sort((a,b)=>compareRank(similarityFor(a),similarityFor(b)));append(root,el('h3','Saved listings'),el('p','Ranked by measured Harney similarity. Unmeasured listings remain unknown. Open any listing to compare it individually.','fine'));for(const p of orderedProps)append(root,btn(displayName(p)+' · '+similarityLabel(similarityFor(p)),()=>{selectedId=p.id;setPage('detail')},'wide-action result-row'));append(root,btn('Open watchlist sorted by similarity',()=>{$('sort').value='similarity';$('county-filter').value='';$('status-filter').value='';setPage('watchlist')},'wide-action'))}
 else append(root,el('h3','Saved listings'),el('p','Save a property from a listing or a map pin to compare it against the reference.','fine'),btn('Find properties for sale',()=>{activeSearchZone=null;renderSearch();setPage('find')},'wide-action'))
}
async function comparisonElevation(lat,lon,signal){
 const url=DEM+'/identify?'+qs({geometry:JSON.stringify({x:lon,y:lat,spatialReference:{wkid:4326}}),geometryType:'esriGeometryPoint',returnGeometry:false,returnCatalogItems:false,f:'json'});
 try{const data=await getJSON(url,{signal,timeout:8500,retries:0});const value=num(data.value);return finite(value)?value:null}catch(e){if(signal?.aborted)throw abortError();return null}
}
async function measureProfile(lat,lon,signal){
 const key=terrainKey(lat,lon),old=profileAt(lat,lon);
 if(old&&old.samples===5&&old.waterComplete&&finite(old.waterDistance))return old;
 // Five DEM samples around a 100 m cross keep the wide-area scan manageable.
 // Same sampler and comparison formula apply to reference, zones and saved listings.
 const points=[[0,0],[100,0],[-100,0],[0,100],[0,-100]];
 const a=offset(lat,lon,-1000,-1000),b=offset(lat,lon,1000,1000),bounds={west:a[1],south:a[0],east:b[1],north:b[0]};
 const [vals,water]=await Promise.all([Promise.all(points.map(([x,y])=>comparisonElevation(...offset(lat,lon,x,y),signal))),Promise.allSettled([0,6,9,12].map(id=>queryWater(id,bounds,signal,{timeout:8500,retries:0})))]);
 if(signal?.aborted)throw abortError();
 const [center,E,W,N,S]=vals,neighbors=vals.slice(1).filter(finite).sort((x,y)=>x-y);
 const relative=finite(center)&&neighbors.length>=3?center-(neighbors[0]+neighbors[1])/2:null;
 const slope=[E,W,N,S].every(finite)?Math.atan(Math.hypot((E-W)/200,(N-S)/200))*180/Math.PI:null;
 const good=water.filter(r=>r.status==='fulfilled').map(r=>r.value);
 const waterComplete=good.length===4&&!good.some(r=>r.truncated);
 const geometry=localWaterGeometry(good.flatMap(r=>r.features),lat,lon);
 const profile={key,samples:vals.filter(finite).length,elevation:center,relative,slope,waterComplete,waterDistance:waterComplete?(geometry.best?.d??null):null,featureDistance:waterComplete?(geometry.feature?.d??null):null};
 saveComparisonProfile(profile);return profile
}
function refreshComparisonViews(){if(currentPage==='areas')renderAreas();else if(currentPage==='reference')renderReference();else if(currentPage==='detail')renderDetail();else if(currentPage==='watchlist')renderList();updateHome()}
async function runSimilarSearch(){
 if(comparisonController){toast('A comparison is already running.');return}
 const c=new AbortController();comparisonController=c;
 comparisonProgress='Starting with the Harney reference. Live GIS services may be slow.';showAreaOverview();
 try{
  const ref=await measureProfile(state.reference.lat,state.reference.lon,c.signal);
  if(!MATCH_DIMENSIONS.some(([k])=>finite(ref[k]))){comparisonProgress='Reference data unavailable. Broad area suggestions remain visible; no similarity scores were inferred. Try again later or correct the reference.';return}
  const saved=state.properties.filter(p=>validCoord(p.lat,p.lon)&&distance(p.lat,p.lon,state.reference.lat,state.reference.lon)<=150000&&(!p.county||Object.hasOwn(COUNTIES,p.county))).filter(p=>{const q=profileAt(p.lat,p.lon);return !q||q.samples<5||!q.waterComplete}).slice(0,4);
  const targets=[...ZONES,...saved.map(p=>({...p,name:displayName(p)}))];let n=0;
  for(const target of targets){
   if(c.signal.aborted)throw abortError();comparisonProgress='Comparing '+target.name+' · '+(n+1)+' of '+targets.length;refreshComparisonViews();
   try{await measureProfile(target.lat,target.lon,c.signal)}catch(e){if(c.signal.aborted)throw e}
   n++;refreshComparisonViews();
  }
  comparisonProgress='Comparison finished. Partial or unknown scores reflect unavailable or non-comparable data. Up to four previously unmeasured listings per scan; compare additional listings individually.';
 }catch(e){comparisonProgress=c.signal.aborted?'Comparison canceled. Completed measurements are retained.':'Live comparison unavailable. Try again when the data services respond.'}
 finally{if(comparisonController===c)comparisonController=null;refreshComparisonViews()}
}
async function compareSingleProperty(p){
 if(!validCoord(p.lat,p.lon)){toast('Add or correct the property pin first.');return}
 if(comparisonController){toast('Another comparison is running. Cancel it on Key Areas or wait.');return}
 const c=new AbortController();comparisonController=c;comparisonProgress='Comparing '+displayName(p)+' to Harney…';toast(comparisonProgress);refreshComparisonViews();
 try{await measureProfile(state.reference.lat,state.reference.lon,c.signal);await measureProfile(p.lat,p.lon,c.signal);toast(similarityLabel(similarityFor(p)))}
 catch{toast('Comparison unavailable or canceled.')}finally{if(comparisonController===c)comparisonController=null;refreshComparisonViews()}
}
function renderQuickMessage(){
 const root=$('quick-message-content');root.replaceChildren();
 let p=findProperty(quickDraftId)||findProperty(selectedId)||null;
 append(root,el('p','Prepare a permission request. Nothing is sent automatically. Confirm lawful private ownership and boundaries before contacting the owner.','intro'));
 const chooser=el('select');append(chooser,el('option','General template (no saved property)'));chooser.firstChild.value='';
 for(const q of state.properties){const o=el('option',displayName(q));o.value=q.id;chooser.append(o)}chooser.value=p?.id||'';
 chooser.addEventListener('change',()=>{quickDraftId=chooser.value||null;selectedId=quickDraftId;renderQuickMessage()});
 append(root,field('Saved property',chooser));
 if(p?.ownership==='Public'){append(root,el('p','Public property: landowner outreach is disabled.','error'));return}
 const name=input(state.outreachDefaults.visitor||'Andrew'),owner=input(p?.owner||'Property owner'),description=input(p?.address||p?.name||'[property address]'),offer=input('50','number');
 offer.min=0;const draft=area('',7);draft.classList.add('message-preview');
 function refresh(){const dollars=offer.value.trim();const pay=dollars?'I’d be happy to offer $'+dollars+' for the visit. ':'';draft.value='Hi '+(owner.value.trim()||'there')+', I’m '+(name.value.trim()||'Andrew')+'. I’m a local history hobbyist and wanted to ask if you would consider giving me written permission to walk and surface-search '+(description.value.trim()||'your property')+'. '+pay+'I won’t enter without your permission, won’t dig, will follow your boundaries, close gates, and leave everything as I found it. We can agree beforehand on any finds. Thank you for considering it.'}
 for(const c of [name,owner,description,offer])c.addEventListener('input',refresh);refresh();
 append(root,append(el('div','','form-grid'),field('Your name',name),field('Owner name',owner),field('Property',description),field('Offer ($/visit, optional)',offer)),field('Editable message',draft),btn('Copy permission request',()=>{state.outreachDefaults.visitor=name.value||'Andrew';persist();copy(draft.value)},'primary wide-action'));
 if(p)append(root,btn('Open full property / outreach tools',()=>{selectedId=p.id;setPage('detail')},'wide-action'));
 append(root,fold('Permission and stewardship',el('p',LEGAL),link('Florida Division of Historical Resources','https://dos.fl.gov/historical/archaeology/','action')));
}
function showAreaOverview(){if(mode)setMode(mode);selectedZoneId=null;setPage('areas');if(map)map.fitBounds(L.latLngBounds([[state.reference.lat,state.reference.lon],...ZONES.map(z=>[z.lat,z.lon])]),{padding:[28,28],maxZoom:10})}
function initV2(){
 $('reference-spot').addEventListener('click',jumpReference);
 $('key-areas').addEventListener('click',showAreaOverview);
 $('search-similar').addEventListener('click',runSimilarSearch);
 $('lidar-toggle').addEventListener('click',toggleLidar);
 $('find-properties').addEventListener('click',()=>{activeSearchZone=null;renderSearch();setPage('find')});
 $('quick-message').addEventListener('click',()=>{quickDraftId=selectedId;setPage('message')});
 updateHome();
}

init();
