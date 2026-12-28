import {renderLocationStatus} from './location-status.mjs';
import {filterBluetoothView,renderBluetooth,bindBluetooth} from './bluetooth-view.mjs';
import {LocalAudio} from './local-audio.mjs';
import {renderLocalAudio,bindLocalAudio,audioTime} from './local-audio-view.mjs';
import {pictureMarkup,applyPictureGeometry} from './picture.mjs';
import {connectionPresentation} from './connection-status.mjs';
import {startClock,formatClock} from './clock.mjs';
import {weatherLabel,weatherAge} from './weather-presentation.mjs';
import {startDebugOverlay} from './debug-overlay.mjs';
import {readWallpaperFile} from './wallpaper-image.mjs';
import {wallpaperGroups,accents} from './wallpaper-catalog.mjs';
import {Headunit} from './model.mjs';
import {NativeHeadunit} from './native-model.mjs';
import {renderSensorSettings, bindSensorSettings} from './sensor-settings.mjs';
let sensorSettingsBinding;
let sensorSettingsSnapshot;

let storage;try{storage=localStorage;}catch{}
const production=document.documentElement?.dataset?.mode==='production';
const native=typeof window !== 'undefined' && window.headunit && typeof window.headunit.getView === 'function';
const model=native?new NativeHeadunit(storage,window.headunit,()=>render()):production?null:new Headunit(storage);
let localAudio;
let bluetoothState=filterBluetoothView(null);
let stopBluetooth=()=>{};
const audioView={tab:'library',query:'',manage:false};
const localAudioAllowed=()=>!native||(!bluetoothState.audioOwned&&(!bluetoothState.pauseRequest||bluetoothState.pauseAutomatic&&localAudio?.media?.paused===false)&&model.state.front==='livi'&&model.state.homeStatus?.media?.playing!==true);
function ensureLocalAudio(){
 if(!localAudio)localAudio=new LocalAudio({media:typeof Audio==='function'?new Audio():null,storage,canPlay:localAudioAllowed,onChange:()=>{if(localAudio?.playing&&!localAudioAllowed())localAudio.pause();if(model?.state.screen==='audio'||model?.state.screen==='home')render();},onProgress:()=>{
  const seek=document.getElementById('local-seek');if(seek&&document.activeElement!==seek)seek.value=localAudio.media.currentTime;
  const elapsed=document.getElementById('local-elapsed');if(elapsed)elapsed.textContent=audioTime(localAudio.media.currentTime);
 }});
 return localAudio;
}
let diagnosticsOpen=false;
let wallpaperGalleryOpen=false;
let stopDebugOverlay;
let settingsAdvancedOpen=false;
let wallpaperImportError='';
let weatherSnapshot={status:'unavailable',location:null};
let timeStatus=null;
let weatherResults=[];
let weatherQuery='';
let weatherMessage='';
let weatherSearchGeneration=0;
let manualTimeValue='';
let clockMessage='';
let clockBusy=false;
let updateStatus={phase:'unavailable',sha:null};
let updateArmed=false;
let updateEventSeen=false;
let lastRenderedScreen=null;
let renderedAudioKey=null;
const audioScrollPositions=new Map();
const screenScrollPositions=new Map();
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const glyphs={maps:'<path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17"/>',home:'<rect x="4" y="4" width="6" height="6" rx="2"/><rect x="14" y="4" width="6" height="6" rx="2"/><rect x="4" y="14" width="6" height="6" rx="2"/><rect x="14" y="14" width="6" height="6" rx="2"/>',phones:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',projection:'<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',settings:'<path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M5.6 18.4l2.1-2.1m8.6-8.6 2.1-2.1"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',vehicle:'<path d="m4 10 2-5h12l2 5M3 16h18V10H3zM6 16v3m12-3v3M6 13h2m8 0h2"/>',audio:'<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',back:'<path d="m14 5-7 7 7 7"/>',dashboard:'<rect x="3" y="4" width="11" height="16" rx="2"/><rect x="17" y="4" width="4" height="7" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/>',play:'<path d="m9 5 11 7-11 7z"/>',pause:'<path d="M8 5v14M16 5v14"/>'};
glyphs.radio='<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M7 5l10-3M7 11h10M8 16h2m3 0h3"/>';
glyphs.bluetooth='<path d="M7 7l10 10-5 4V3l5 4L7 17"/>';
glyphs.apps='<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>';
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]||glyphs.home}</svg>`;
const button=(name,key,cls='')=>`<button class="${cls}" data-action="${key}" data-focus-key="${cls.split(' ')[0]||'action'}-${key}">${icon(key)}<span>${name}</span></button>`;
const dockButton=(name,key,active)=>`<button class="dock-button" data-action="${key}" data-focus-key="dock-button-${key}"${active?' aria-current="page"':''}>${icon(key)}<span>${name}</span></button>`;

const appCatalog={radio:{name:'Radio',color:'blue'},bluetooth:{name:'Bluetooth',color:'mint'},projection:{name:'CarPlay',color:'mint'},phones:{name:'Phones',color:'blue'},vehicle:{name:'Vehicle',color:'orange'},audio:{name:'Audio',color:'pink'},settings:{name:'Settings',color:'silver'}};
const itemName=id=>appCatalog[id]?.name||({music:'Now playing',temperature:'Temperatures'})[id];
let layoutMessage='';
const motionNotice=s=>s.motionState==='moving'?'Editing is locked while the vehicle is moving.':s.motionState==='stationary'?'Vehicle is stationary.':'No vehicle motion signal. Only edit when safely parked.';
const saveNotice=()=>model.state.persistenceError?'Changes apply for this session. Device storage is unavailable; changes were not saved.':'';
function applyAppearance(){
  const strength=model.state.glassStrength;
  document.body.dataset.appearance=model.state.appearance.mode;
  document.body.dataset.wallpaper=model.state.wallpaper;
  document.body.dataset.accent=model.state.accent;
  document.body.dataset.dockSide=model.state.dockSide;
  document.documentElement.style?.setProperty('--ui-scale',String(model.state.uiScale/100));
  document.documentElement.style?.setProperty('--ui-scale-inverse',String(100/model.state.uiScale));
  if(model.state.customWallpaper)document.body.style.setProperty('--custom-wallpaper',`url("${model.state.customWallpaper}")`);
  else document.body.style.removeProperty?.('--custom-wallpaper');
  document.body.style.setProperty('--glass-blur',`${strength*28/100}px`);
  document.body.style.setProperty('--glass-tint',`${0.18+strength*0.0044}`);
  document.body.style.setProperty('--glass-highlight',`${0.05+strength*0.0011}`);
  document.body.style.setProperty('--wallpaper-brightness',String(model.state.wallpaperBrightness/100));
  document.body.style.setProperty('--wallpaper-dim',String(model.state.wallpaperDim/100));
  document.body.style.setProperty('--wallpaper-blur',`${model.state.wallpaperBlur}px`);
}
function reorderControls(kind,id,s){
  const order=kind==='apps'?s.appOrder:s.dashboardOrder;
  const position=order.indexOf(id);
  return `<div class="reorder-controls" role="group" aria-label="Reorder ${itemName(id)}"><button data-move="${kind}:${id}:-1" data-focus-key="${kind}-${id}-earlier" aria-label="Move ${itemName(id)} earlier" aria-disabled="${position===0}"><span aria-hidden="true">←</span><span>Earlier</span></button><span class="item-position">${position+1}/${order.length}</span><button data-move="${kind}:${id}:1" data-focus-key="${kind}-${id}-later" aria-label="Move ${itemName(id)} later" aria-disabled="${position===order.length-1}"><span>Later</span><span aria-hidden="true">→</span></button></div>`;
}
function renderApps(s){
  return `<div class="apps">${s.appOrder.filter(id=>!native||['audio','bluetooth','projection','settings'].includes(id)).map(id=>`<div class="app-entry" data-layout-id="${id}"><button class="tile ${appCatalog[id].color}" data-action="${id}" data-focus-key="app-${id}" ${s.editingLayout?'disabled':''}><span class="app-symbol">${icon(id)}</span><span>${appCatalog[id].name}</span></button>${s.editingLayout?reorderControls('apps',id,s):''}</div>`).join('')}</div>`;
}
function renderNativeMedia(s){
  if(localAudio?.current&&s.homeStatus.media.playing!==true)return `<section class="dashboard-card music-card native-media home-media"><h2>Local audio</h2><div class="home-media-content"><div class="home-media-symbol" aria-hidden="true">${icon('audio')}</div><div class="home-media-copy"><h3>${escapeHtml(localAudio.current.title)}</h3><p>${localAudio.playing?'Playing':'Paused'}</p></div></div>${button('Open player','audio','media-browse')}</section>`;

  const media=s.homeStatus.media;
  const available=media.status==='available';
  const message=media.status==='stale'?'Media update paused':media.status==='disconnected'?'No source connected':'Media unavailable';
  const enabled=available&&media.playing!==null&&!model.pendingPhone;
  return `<section class="dashboard-card music-card native-media home-media" data-layout-id="music" data-media-state="${media.status}" aria-label="Now playing"><h2>Now playing</h2><div class="home-media-content"><div class="home-media-symbol" aria-hidden="true">${icon('audio')}</div><div class="home-media-copy">${available?`<h3>${escapeHtml(media.title??'Track unavailable')}</h3><p>${escapeHtml(media.artist??'Artist unavailable')}</p><p>${media.playing===null?'Playback state unavailable':media.playing?'Playing':'Paused'}</p>`:`<h3>${message}</h3>${media.status==='disconnected'?'<p class="home-source-guidance">Phone audio or music saved on this head unit.</p>':''}`}</div></div>${!available?`<div class="home-source-actions">${button('Open local audio','audio','media-browse')}${media.status==='disconnected'?button('Choose phone','phones','media-browse media-secondary'):''}</div>`:''}${enabled?`<div class="native-media-controls"><button data-media="${media.playing?'pause':'play'}" ${s.mediaPending?'disabled':''}>${media.playing?'Pause':'Play'}</button></div>`:''}${s.mediaPending?'<p role="status">Updating playback…</p>':''}${s.editingLayout&&s.homeMode==='dashboard'?reorderControls('dashboard','music',s):''}</section>`;
}
function clockStatusLabel(){
  if(!timeStatus)return 'Time sync status unavailable';
  if(timeStatus.ntpEnabled)return timeStatus.synchronized?'Automatic time · Synchronized':'Automatic time · Waiting for sync';
  return 'Manual system time';
}
function manualTimeOutcome(result){
  if(result?.changed===true)return 'System time updated. Automatic time is off.';
  if(result?.ntpRestored===false)return 'Time outcome uncertain. Automatic time may be off; check the system clock.';
  if(result?.changed===null){
    if(result.ntpRestored===true)return 'Time outcome uncertain; check the system clock. Automatic time restored.';
    if(result.status?.ntpEnabled===false)return 'Time outcome uncertain. Automatic time is off; check the system clock.';
    return 'Time outcome uncertain; check the system clock and automatic time.';
  }
  return result?.ntpRestored===true?'Time was not changed. Automatic time restored.':'Time was not changed; check automatic time.';
}
function renderWeather(){
  const w=weatherSnapshot,hasReading=['current','stale'].includes(w.status)&&Number.isFinite(w.temperatureC)&&Number.isFinite(w.fetchedAt)&&Number.isFinite(w.observedAt);
  const city=w.location?.label?escapeHtml(w.location.label):'Local weather';
  if(!hasReading)return `<section class="panel home-weather" data-weather-status="${w.status}"><div class="weather-heading"><h2>Weather</h2><span>${city}</span></div><p class="weather-status">${w.status==='loading'?'Finding local weather':'Weather unavailable'}</p><button class="weather-configure" data-action="settings">Choose city in Settings</button></section>`;
  const age=weatherAge(Math.max(Date.now(),w.fetchedAt),w.observedAt);
  const details=[Number.isFinite(w.apparentC)?`Feels like ${Math.round(w.apparentC)}°`:null,Number.isFinite(w.windKmh)?`Wind ${Math.round(w.windKmh)} km/h`:null].filter(Boolean).join(' · ');
  return `<section class="panel home-weather" data-weather-status="${w.status}"><div class="weather-heading"><h2>Weather</h2><span>${city}</span></div><div class="weather-reading"><strong>${Math.round(w.temperatureC)}°C</strong><span>${weatherLabel(w.weatherCode)}</span></div>${details?`<p class="weather-detail">${details}</p>`:''}<div class="weather-credit"><span>${w.status==='stale'?'Earlier weather · ':''}Observed ${age}</span><a href="https://open-meteo.com/" data-weather-attribution>Weather data by Open-Meteo.com</a><a href="https://www.geonames.org/" data-location-attribution>Locations by GeoNames</a></div></section>`;
}
function renderHomeSummary(){const clock=formatClock(new Date(),timeStatus?.timezone);return `<section class="panel home-time"><h2>Time</h2><time id="headunit-home-clock">${clock.time}</time><span id="headunit-home-date">${clock.date}</span><p class="clock-status">${clockStatusLabel()}${timeStatus?` · ${escapeHtml(timeStatus.timezone)}`:''}</p></section>${renderWeather()}`;}
function homeConnectionLabel(s){
  if(s.connected)return 'Phone system connected';
  if(s.connectionPhase==='refused')return 'Unable to connect phone system';
  if(s.connectionPhase==='stopped')return 'Phone system stopped';
  if(s.connectionPhase==='resyncing')return 'Updating phone system';
  if(s.connectionPhase==='connecting'||s.connectionPhase==='handshaking')return 'Connecting phone system';
  if(model.everConnected&&s.connectionPhase==='backoff')return 'Reconnecting phone system';
  return 'Phone system offline';
}
function renderNativeHome(s){const connection=`<span class="connection-dot${s.connected?' connected':''}" aria-hidden="true"></span><span>${homeConnectionLabel(s)}</span>`;return `<header class="home-header"><h1>Home</h1>${renderHomeStatus(s)}<div class="compact-link-status" role="status">${connection}</div></header><div class="home-dashboard" data-media-status="${s.homeStatus.media.status==='available'?'available':'unavailable'}">${renderNativeMedia(s)}${renderHomeSummary()}<nav class="home-shortcuts" aria-label="Quick access">${button('Audio','audio','home-shortcut')}${button('Bluetooth','bluetooth','home-shortcut')}${button('CarPlay','projection','home-shortcut')}</nav><div class="home-link-status" role="status">${connection}</div></div>`;}
function featureStage(symbol,title,detail,extra=''){return `<section class="feature-stage" role="status"><div class="feature-symbol" aria-hidden="true">${icon(symbol)}</div><div class="feature-copy"><h2>${title}</h2><p>${detail}</p>${extra}</div></section>`;}
function renderHomeStatus(s){
  const phone=s.homeStatus.phone;
  if(phone.status!=='available'||phone.batteryPercent===null)return '';
  return `<dl class="home-status" aria-label="Phone status"><div><dt>Phone battery</dt><dd>${Math.round(phone.batteryPercent)}%${phone.charging===true?' · Charging':''}</dd></div></dl>`;
}
function renderDashboardCard(s,id){return id==='music'?(native?renderNativeMedia(s):`<section class="dashboard-card music-card" data-layout-id="music" aria-label="Music preview"><div class="card-heading"><h2>Now playing</h2><button class="text-button" data-action="audio">Audio details</button></div><div class="track"><div class="demo-art" aria-hidden="true">${icon('audio')}</div><div class="track-copy"><h3>Coastal drive</h3><p>Demo track</p><span class="playback-status" role="status">${s.demoPlaying?'Simulated playback':'Demo paused'}</span></div></div><div class="music-controls"><div class="demo-timeline"><div class="track-line" aria-hidden="true"><span></span></div><div class="track-time"><span>0:42</span><span>3:18</span></div></div><button class="play-button" data-action="demo-playback" aria-label="${s.demoPlaying?'Pause':'Play'} demo track" aria-pressed="${s.demoPlaying}">${icon(s.demoPlaying?'pause':'play')}</button></div><p class="card-note">Demo only. No audio plays.</p>${s.editingLayout?reorderControls('dashboard','music',s):''}</section>`):`<section class="dashboard-card vehicle-card" data-layout-id="temperature" aria-label="Temperature information"><div class="card-heading"><h2>Temperatures</h2></div><dl class="temperature-metrics"><div><dt>Inside</dt><dd>Unavailable</dd></div><div><dt>Outside</dt><dd>Unavailable</dd></div></dl><p class="sensor-note">Temperature readings unavailable.</p><button class="vehicle-details" data-action="vehicle">Vehicle details ${icon('back')}</button>${s.editingLayout?reorderControls('dashboard','temperature',s):''}</section>`;}
function renderSettings(s){return `<header><h1>Settings</h1></header>
<p class="motion-note">${motionNotice(s)}</p>
<section class="appearance-settings" aria-label="Appearance"><h2>Day & night</h2><div class="appearance-modes" role="group" aria-label="Day and night appearance">${['auto','day','night'].map(mode=>`<button data-appearance="${mode}" data-focus-key="appearance-${mode}" aria-pressed="${s.appearancePreference===mode}" ${s.motionState==='moving'?'disabled':''}>${mode[0].toUpperCase()+mode.slice(1)}</button>`).join('')}</div><p class="help" role="status">${s.appearance.source==='fallback'?`Headlight signal unavailable. Keeping ${s.appearance.mode} appearance.`:s.appearance.source==='manual'?`${s.appearance.mode === 'day' ? 'Day' : 'Night'} mode selected.`:'Appearance follows the headlights.'}</p><p class="help">Panel brightness unavailable. Day and night change the interface colors only.</p><h2>Dock position</h2><div class="dock-position" role="group" aria-label="Dock position">${['left','right'].map(side=>`<button data-dock-side="${side}" data-focus-key="dock-${side}" aria-pressed="${s.dockSide===side}" ${s.motionState==='moving'?'disabled':''}>${side==='left'?'Left':'Right'}</button>`).join('')}</div><p class="help">Choose either side. On compact screens, the dock stays along the bottom.</p><h2>Wallpaper</h2><div class="swatches">${['coast','dusk','graphite'].map(w=>`<button class="swatch ${w}" data-wallpaper="${w}" data-focus-key="wallpaper-${w}" aria-pressed="${s.wallpaper===w}" ${s.motionState==='moving'?'disabled':''}><span>${w[0].toUpperCase()+w.slice(1)}</span></button>`).join('')}</div>
<div class="glass-settings"><div class="glass-heading"><label for="glass-strength">Glass strength</label><output id="glass-value" for="glass-strength">${s.glassStrength}%</output></div><input id="glass-strength" type="range" min="0" max="100" step="1" value="${s.glassStrength}" data-glass-strength="true" data-focus-key="glass-strength" ${s.motionState==='moving'?'disabled':''} aria-describedby="glass-help"><div class="range-endpoints"><span>Clear</span><span>Frosted</span></div><p id="glass-help">Wallpaper color passes through the glass. Text and symbols stay sharp.</p><button class="text-button" data-action="reset-glass" data-focus-key="reset-glass" ${s.motionState==='moving'?'disabled':''}>Reset glass strength</button></div></section>
<p id="save-status" class="save-status" role="status">${saveNotice()}</p>
<div class="rows compact">${native&&!s.connected?'':`<button class="row" data-action="audio">${icon('audio')}<span><strong>Audio & microphone</strong><small>Sound & input</small></span><b>›</b></button>`}<button class="row" data-action="diagnostics">${icon('settings')}<span><strong>Diagnostics</strong><small>Connection status</small></span><b>›</b></button></div>${native?`<section class="debug-settings"><h2>Debug overlay</h2><p class="help">UI frame cadence and total system CPU use. Projected video FPS is separate; GPU use appears only with a verified counter.</p><div role="group" aria-label="Debug overlay">${[false,true].map(value=>`<button data-debug-overlay="${value}" aria-pressed="${s.debugOverlay===value}">${value?'On':'Off'}</button>`).join('')}</div></section>`:''}<section id="sensor-settings">${renderSensorSettings({storage,snapshot:sensorSettingsSnapshot,moving:s.motionState==='unknown'?null:s.motionState==='moving'})}</section>`;}

function renderWallpaperGallery(s){
  const locked=s.motionState==='moving'?'disabled':'';
  const group=({id,title,items})=>`<section class="wallpaper-group" aria-labelledby="wallpaper-${id}"><h2 id="wallpaper-${id}">${title}</h2><div class="wallpaper-options">${items.map(([value,label])=>`<button class="wallpaper-option" data-wallpaper="${value}" data-focus-key="wallpaper-${value}" aria-pressed="${s.wallpaper===value}" ${locked}><span class="wallpaper-option-art" aria-hidden="true"></span><strong>${label}</strong></button>`).join('')}</div></section>`;
  const slider=(title,key,value,min,max,step,suffix)=>`<label class="wallpaper-tuning"><span>${title}<output id="${key}-value">${value}${suffix}</output></span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-${key}="true" ${locked}></label>`;
  return `<header class="gallery-header"><button class="back" data-action="back" aria-label="Back to Settings">${icon('back')}</button><div><h1>Wallpapers</h1><p>Choose a look for your screen</p></div></header><div class="wallpaper-gallery-layout"><div class="wallpaper-gallery-content"><section class="wallpaper-live-preview" aria-label="Current wallpaper preview"><div class="wallpaper-preview-content"><span>Preview</span><div class="wallpaper-preview-panel"><strong>Home</strong><span>Selected wallpaper</span></div></div></section>${wallpaperGroups.map(group).join('')}<section class="wallpaper-group"><h2>My image</h2><div class="wallpaper-import"><label class="file-button">Choose image<input type="file" data-wallpaper-file accept="image/png,image/jpeg,image/webp" ${locked}></label>${s.customWallpaper?`<button class="wallpaper-option custom" data-wallpaper="custom" aria-pressed="${s.wallpaper==='custom'}" ${locked}><span class="wallpaper-option-art" aria-hidden="true"></span><strong>My image</strong></button><button class="text-button" data-reset-wallpaper ${locked}>Remove image</button>`:''}</div><p class="settings-note" role="status">${wallpaperImportError||'Local PNG, JPEG or WebP · up to 1 MB'}</p></section></div><section class="wallpaper-controls" aria-label="Wallpaper controls"><h2>Make it yours</h2><p class="settings-note">Changes appear on your screen as you adjust them.</p><h3>Accent colour</h3><div class="accent-options" role="group" aria-label="Accent colour">${accents.map(([value,label])=>`<button class="accent-option" data-accent="${value}" data-focus-key="accent-${value}" aria-pressed="${s.accent===value}" aria-label="${label}" ${locked}><span aria-hidden="true"></span><small>${label}</small></button>`).join('')}</div>${slider('Brightness','wallpaper-brightness',s.wallpaperBrightness,60,140,5,'%')}${slider('Dim wallpaper','wallpaper-dim',s.wallpaperDim,0,60,5,'%')}${slider('Blur wallpaper','wallpaper-blur',s.wallpaperBlur,0,8,1,' px')}<button class="text-button" data-action="reset-wallpaper-tuning" ${locked}>Reset adjustments</button><p id="save-status" class="save-status" role="status">${saveNotice()}</p></section></div>`;
}
function renderWeatherSettings(s){
  const locked=s.motionState==='moving'?'disabled':'';
  return `<section class="settings-card settings-weather"><h2>Weather location</h2><p class="settings-note">${weatherSnapshot.location?escapeHtml(weatherSnapshot.location.label):'Albany, Western Australia is the initial city.'} No device location is used.</p><div class="weather-location-search"><input type="search" data-weather-search aria-label="Search city" maxlength="64" value="${escapeHtml(weatherQuery)}" placeholder="City or town" ${locked}><button data-action="search-weather" ${locked}>Search</button></div>${weatherResults.length?`<div class="weather-results" role="group" aria-label="Choose a city">${weatherResults.map(item=>`<button data-weather-city="${item.id}" ${locked}>${escapeHtml(item.label)}</button>`).join('')}</div>`:''}<p class="settings-note" role="status">${escapeHtml(weatherMessage)}</p><p class="settings-note"><a href="https://open-meteo.com/" data-weather-attribution>Weather data by Open-Meteo.com</a> · <a href="https://www.geonames.org/" data-location-attribution>Locations by GeoNames</a></p></section>`;
}
function renderClockSettings(s){
  const locked=s.motionState==='moving'||clockBusy||!timeStatus?'disabled':'';
  const automatic=timeStatus?.ntpEnabled===true;
  return `<section class="settings-card settings-clock"><h2>Date & time</h2><p class="settings-note" role="status">${clockStatusLabel()}${timeStatus?` · ${escapeHtml(timeStatus.timezone)}`:''}</p><div class="clock-setting-row"><span>Automatic time</span><button data-clock-ntp="true" data-focus-key="clock-ntp-on" aria-pressed="${automatic}" ${locked||!timeStatus?.canNtp?'disabled':''}>On</button><button data-clock-ntp="false" data-focus-key="clock-ntp-off" aria-pressed="${!automatic&&!!timeStatus}" ${locked||!timeStatus?.canNtp?'disabled':''}>Off</button></div><div class="clock-setting-row"><span>Time zone</span><button data-clock-zone="Australia/Perth" data-focus-key="clock-zone-perth" aria-pressed="${timeStatus?.timezone==='Australia/Perth'}" ${locked}>Perth</button><button data-clock-zone="Etc/UTC" data-focus-key="clock-zone-utc" aria-pressed="${timeStatus?.timezone==='Etc/UTC'}" ${locked}>UTC</button></div><label class="manual-time-label">Set local date and time<input type="datetime-local" data-manual-time value="${escapeHtml(manualTimeValue)}" ${locked}></label><button class="time-apply" data-action="apply-manual-time" data-focus-key="clock-apply" ${locked||!manualTimeValue?'disabled':''}>Apply manual time</button><p class="settings-note">Applying manual time turns automatic time off. System authorization may be required.</p><p class="settings-note" role="status">${escapeHtml(clockMessage)}</p></section>`;
}
function renderUpdateSettings(s){
  const phase=updateStatus.phase;
  const message={unavailable:'Available after the supervised head-unit session is installed.',idle:'Check the approved head-unit branch for an update.',checking:'Checking and testing the new version…',activating:'Switching to the tested version…',restarting:'Restarting the interface…',current:'Already up to date.',failed:'Update failed. The current interface is still running.',cancelled:'Update cancelled.'}[phase]||'Update status unavailable.';
  const busy=['checking','activating','restarting'].includes(phase);
  const allowed=phase!=='unavailable'&&s.motionState!=='moving'&&!busy;
  return `<section class="settings-card settings-update"><h2>Software update</h2><p class="settings-note" role="status" tabindex="-1" data-focus-key="update-status">${message}</p><p class="settings-note">Downloads from the approved head-unit branch, then tests the new build before restarting. Use only while parked.</p><div class="update-actions">${updateArmed&&allowed?`<button data-action="confirm-update" data-focus-key="confirm-update">I am parked · Update</button><button data-action="dismiss-update" data-focus-key="dismiss-update">Cancel</button>`:`<button data-action="arm-update" data-focus-key="arm-update" ${allowed?'':'disabled'}>Check for update</button>`}${phase==='checking'?'<button data-action="cancel-update" data-focus-key="cancel-update">Cancel check</button>':''}</div></section>`;
}
function renderNativeSettings(s){return `<header class="settings-header"><h1>Settings</h1><span>${s.motionState==='moving'?'Editing locked while moving':'Edit while parked'}</span></header>
<div class="settings-grid">
<section class="settings-card settings-appearance"><h2>Day & night</h2><div class="appearance-modes" role="group" aria-label="Day and night appearance">${['auto','day','night'].map(mode=>`<button data-appearance="${mode}" data-focus-key="appearance-${mode}" aria-pressed="${s.appearancePreference===mode}" ${s.motionState==='moving'?'disabled':''}>${mode[0].toUpperCase()+mode.slice(1)}</button>`).join('')}</div><p class="settings-note" role="status">${s.appearance.source==='fallback'?`Headlight signal unavailable. Keeping ${s.appearance.mode} appearance.`:s.appearance.source==='manual'?`${s.appearance.mode==='day'?'Day':'Night'} mode selected.`:'Appearance follows the headlights.'}</p><p class="settings-note">Panel brightness unavailable; appearance changes colors only.</p></section>
<section class="settings-card settings-wallpaper"><h2>Wallpaper</h2><div class="swatches">${['coast','dusk','graphite',...(s.customWallpaper?['custom']:[])].map(w=>`<button class="swatch ${w}" data-wallpaper="${w}" data-focus-key="wallpaper-${w}" aria-pressed="${s.wallpaper===w}" ${s.motionState==='moving'?'disabled':''}><span>${w[0].toUpperCase()+w.slice(1)}</span></button>`).join('')}</div><button class="text-button" data-action="wallpaper-gallery">Browse wallpapers</button><div class="wallpaper-import"><label class="file-button">Choose image<input type="file" data-wallpaper-file accept="image/png,image/jpeg,image/webp" ${s.motionState==='moving'?'disabled':''}></label>${s.customWallpaper?`<button class="text-button" data-reset-wallpaper ${s.motionState==='moving'?'disabled':''}>Reset image</button>`:''}</div><p class="settings-note" role="status">${wallpaperImportError||'Local PNG, JPEG or WebP · up to 1 MB'}</p></section>
<section class="settings-card settings-glass"><div class="glass-heading"><h2>Glass strength</h2><output id="glass-value" for="glass-strength">${s.glassStrength}%</output></div><input id="glass-strength" type="range" min="0" max="100" step="1" value="${s.glassStrength}" data-glass-strength="true" data-focus-key="glass-strength" ${s.motionState==='moving'?'disabled':''} aria-label="Glass strength"><div class="range-endpoints"><span>Clear</span><span>Frosted</span></div><button class="text-button" data-action="reset-glass" ${s.motionState==='moving'?'disabled':''}>Reset glass strength</button></section>

<section class="settings-card settings-scale"><h2>UI scale</h2><label for="ui-scale">Controls and text</label><input id="ui-scale" type="range" min="90" max="115" step="5" value="${s.uiScale}" data-ui-scale aria-describedby="ui-scale-help" ${s.motionState==='moving'?'disabled':''}><output id="ui-scale-value" for="ui-scale">${s.uiScale}%</output><p id="ui-scale-help" class="settings-note">Adjust for your display and viewing distance.</p><button class="text-button" data-reset-ui-scale ${s.motionState==='moving'?'disabled':''}>Reset scale</button></section>
<section class="settings-card debug-settings"><h2>Debug overlay</h2><p class="settings-note">UI frames, system CPU and RAM, active-network rates, and TCP connect latency to google.com. GPU use needs a supported counter.</p><div role="group" aria-label="Debug overlay">${[false,true].map(value=>`<button data-debug-overlay="${value}" aria-pressed="${s.debugOverlay===value}">${value?'On':'Off'}</button>`).join('')}</div></section>
${renderWeatherSettings(s)}${native?renderLocationStatus(s.location):''}${renderClockSettings(s)}${renderUpdateSettings(s)}
</div><p id="save-status" class="save-status" role="status">${saveNotice()}</p>
<div class="settings-system"><button class="row" data-action="diagnostics">${icon('settings')}<span><strong>Connection status</strong><small>Diagnostics</small></span><b>›</b></button><section class="settings-desktop"><button class="row" data-action="exit-to-desktop" ${s.desktopAvailable&&s.motionState!=='moving'?'':'disabled'}>${icon('home')}<span><strong>Exit to Desktop</strong><small>${s.desktopAvailable?'Switch to the installed desktop session':'Desktop session unavailable'}</small></span><b>›</b></button><p class="settings-note">${s.desktopAvailable?'Switching sessions keeps the head-unit running. Use the installed desktop shortcut to return.':'Requires an installed local desktop session and a return shortcut.'}</p></section></div>
<details class="settings-advanced"${settingsAdvancedOpen?' open':''}><summary>Units & sensor rules</summary><section id="sensor-settings">${renderSensorSettings({storage,snapshot:sensorSettingsSnapshot,moving:s.motionState==='unknown'?null:s.motionState==='moving'})}</section></details>`;}

function render(focusKey=document.activeElement?.dataset?.focusKey){const previousScreen=lastRenderedScreen;const scrollPositions=[...document.querySelectorAll('.local-list,.dock-apps')].map(el=>({selector:el.classList.contains('local-list')?'.local-list':'.dock-apps',top:el.scrollTop,left:el.scrollLeft}));if(previousScreen){screenScrollPositions.set(previousScreen,window.scrollY||0);if(previousScreen==='audio'&&renderedAudioKey){const position=scrollPositions.find(p=>p.selector==='.local-list');if(position){audioScrollPositions.set(renderedAudioKey,position);if(audioScrollPositions.size>16)audioScrollPositions.delete(audioScrollPositions.keys().next().value);}}}if(localAudio?.playing&&native&&(model.state.front!=='livi'||model.state.homeStatus?.media?.playing===true))localAudio.pause();const previousAdvanced=document.querySelector?.('details.settings-advanced');if(previousAdvanced)settingsAdvancedOpen=previousAdvanced.open;if(sensorSettingsBinding)sensorSettingsSnapshot=sensorSettingsBinding.getSnapshot?.();sensorSettingsBinding?.destroy();sensorSettingsBinding=null;const s=model.state;if(native&&(s.screen!=='settings'||s.front!=='livi'||model.everConnected&&!s.connected)){diagnosticsOpen=false;wallpaperGalleryOpen=false;}const screen=wallpaperGalleryOpen?'wallpapers':diagnosticsOpen?'diagnostics':['dashboard','apps'].includes(s.screen)?'home':s.screen;if(lastRenderedScreen==='settings'&&screen!=='settings'){updateArmed=false;weatherSearchGeneration++;weatherResults=[];weatherMessage='';}lastRenderedScreen=screen;applyAppearance();document.body.dataset.nativeFront=native?s.front:'';const active=s.phones.find(p=>p.active);let content='';
if(screen==='home'&&native)content=renderNativeHome(s);
else if(screen==='home')content=`
<header class="home-header"><div>${native?'': '<p class="eyebrow">Your drive, connected</p>'}<h1>${native?'Home':s.homeMode==='dashboard'?'Your dashboard.':'Good to go.'}</h1></div><div class="connection"><i class="${active?'on':''}"></i>${active?escapeHtml(active.name):'Choose a phone'}</div></header>
${native?`${renderHomeSummary()}${renderHomeStatus(s)}`:''}<div class="home-toolbar"><div class="home-switch" role="group" aria-label="Home layout"><button data-home-mode="apps" data-focus-key="mode-apps" aria-pressed="${s.homeMode==='apps'}">${icon('home')}<span>Apps</span></button><button data-home-mode="dashboard" data-focus-key="mode-dashboard" aria-pressed="${s.homeMode==='dashboard'}">${icon('dashboard')}<span>Dashboard</span></button></div><div class="layout-actions">${s.editingLayout?'<button class="text-button" data-action="reset-layout" data-focus-key="reset-layout">Reset order</button><button class="done-button" data-action="done-layout" data-focus-key="done-layout">Done</button>':`<button class="text-button" data-action="edit-layout" data-focus-key="edit-layout" ${s.motionState==='moving'?'disabled':''}>Edit ${s.homeMode==='apps'?'apps':'dashboard'}</button>`}</div></div><div class="layout-guidance">${native&&!s.editingLayout?'':`<p class="motion-note">${motionNotice(s)}</p>`}<p class="layout-status" role="status" aria-live="polite">${layoutMessage}</p><p id="save-status" class="save-status" role="status">${saveNotice()}</p></div>
${s.homeMode==='apps'?`${renderApps(s)}${native?renderNativeMedia(s):''}`:`
<div class="dashboard">
${s.dashboardOrder.filter(id=>!native||id==='music').map(id=>renderDashboardCard(s,id)).join('')}
</div><div class="dashboard-shortcuts">${button('CarPlay','projection','dashboard-shortcut carplay-shortcut')}${button('Switch phone','phones','dashboard-shortcut')}${button('Settings','settings','dashboard-shortcut')}</div>`}`;
if(screen==='phones')content=native?`<header><h1>Phones</h1></header><div class="rows">${s.phones.map(p=>`<button class="row" data-phone="${escapeHtml(p.id)}" aria-label="Connect ${escapeHtml(p.name)}" ${!s.connected?'disabled':''}>${icon('phones')}<span><strong>${escapeHtml(p.name)}</strong><small>${p.active?'Active':p.status==='available'?'Available':'Offline'}</small></span><b>${p.active?'Open':'Connect'}</b></button>`).join('')}</div>${model.pendingPhone?'<p role="status">Switching phone…</p>':''}${!s.phones.length?'<p class="help">No saved phones.</p>':''}`:`<header><div><p class="eyebrow">Demo phones</p><h1>Phones</h1></div></header><p class="intro">Try switching between demo phones. No phone will connect.</p><div class="rows">${s.phones.map(p=>`<button class="row" data-phone="${escapeHtml(p.id)}" aria-label="Connect ${escapeHtml(p.name)}">${icon('phones')}<span><strong>${escapeHtml(p.name)}</strong><small>${p.active?'Active demo':'Saved demo phone'}</small></span><b>${p.active?'Open':'Connect'}</b></button>`).join('')}</div><p class="help">Adding and removing phones is unavailable.</p><section class="phone-capabilities" aria-label="Phone capabilities"><div class="actions"><button disabled title="Adding phones is unavailable">Add phone</button><button disabled title="Removing phones is unavailable">Remove saved phone</button></div><p>Connection options are unavailable.</p><p>Contacts are unavailable. No contacts have been accessed.</p><p>Separate phones for calls and music are unavailable.</p></section>`;
if(screen==='projection')content=native?(!s.connected?`<header><h1>CarPlay</h1></header>${featureStage('projection','Phone system offline','CarPlay needs the phone system and a connected phone. Your imported music remains available offline.',button('Open local audio','audio','primary'))}`:!s.projectionReady?`<header><h1>CarPlay</h1></header>${featureStage('projection','Waiting for a phone display','The system is connected, but no phone display is ready.',s.phones.some(phone=>phone.status!=='offline')?button('Choose phone','phones','primary'):button('Open local audio','audio','primary'))}`:pictureMarkup(s.picture)):`<header><div><p class="eyebrow">${active?escapeHtml(active.name):'No phone selected'}</p><h1>CarPlay demo</h1></div><span class="pill">Simulated</span></header><div class="projection-placeholder">${icon('projection')}<h2>${active?'CarPlay is unavailable in demo mode':'Choose a demo phone'}</h2><p>Explore the controls with a demo phone. No video, audio or microphone is connected.</p>${button(active?'Switch phone':'Choose phone','phones','primary')}</div>`;
if(screen==='radio')content=`<header><h1>Radio</h1></header>${featureStage('radio','Receiver not available','Radio needs a tuner before it can play.', '<div class="radio-formats" aria-label="Planned radio formats"><span>Digital</span><span>AM</span><span>FM</span></div>')}`;
if(screen==='bluetooth')content=bluetoothState.availability!=='unavailable'?renderBluetooth(bluetoothState):`<header><h1>Bluetooth</h1></header>${featureStage('bluetooth','Bluetooth not available','Bluetooth pairing and music playback are not available on this installation. Imported music works offline.',button('Open local audio','audio','primary'))}`;
if(screen==='apps')content=`<header><h1>Apps</h1><div class="layout-actions">${s.editingLayout?'<button class="text-button" data-action="reset-layout">Reset order</button><button class="done-button" data-action="done-layout">Done</button>':`<button class="text-button" data-action="edit-layout" ${s.motionState==='moving'?'disabled':''}>Edit apps</button>`}</div></header>${s.editingLayout?`<p class="motion-note">${motionNotice(s)}</p>`:''}${renderApps(s)}<p class="layout-status" role="status">${layoutMessage}</p>`;
if(screen==='settings')content=native?renderNativeSettings(s):renderSettings(s);
if(screen==='wallpapers')content=renderWallpaperGallery(s);
if(screen==='diagnostics')content=native?`<header>${button('Back','back','back')}<h1>Diagnostics</h1></header><div class="panel"><h2>System connection</h2><p>${s.connected?'Connected to LIVI':'Disconnected from LIVI'}</p><p>This status describes the system connection, not phone or audio availability.</p></div>`:`<header>${button('Back','back','back')}<h1>Diagnostics</h1></header><div class="panel"><h2>Demo mode</h2><p>Phone connections and playback are simulated.</p><p>No vehicle, camera, audio or microphone is connected.</p><div class="actions"><button data-action="disconnect">Simulate disconnect</button><button data-action="reconnect">Simulate reconnect</button></div></div>`;
if(screen==='vehicle')content=`<header><h1>Vehicle</h1></header><div class="panel"><h2>Vehicle information unavailable</h2><p>No vehicle readings or controls are available.</p></div>`;
if(screen==='audio')content=renderLocalAudio(ensureLocalAudio(),{...audioView,moving:s.motionState==='moving'});
if(screen==='disconnected'){const status=connectionPresentation(s.connectionPhase,model.everConnected);content=`<header><h1>${status.title}</h1></header><div class="panel" role="status"><p>${status.detail}</p></div>`;}
if(screen==='camera')content='<header><h1>Camera unavailable</h1></header><section class="panel" role="status"><p>No camera feed is available.</p></section>';
if(screen==='cluster')content='<header><h1>Display in use</h1></header>';
document.getElementById('app').innerHTML=`<aside class="app-bar" aria-label="App bar">${native?'':`<output id="headunit-clock" class="time">${new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',hour12:false})}</output>`}<div class="dock-apps" role="navigation" aria-label="Primary">${native?[...['Home:home','Maps:maps','Audio:audio','Bluetooth:bluetooth','CarPlay:projection','Phones:phones','Settings:settings']].map(item=>{const [name,key]=item.split(':');return dockButton(name,key,(screen===key||key==='settings'&&['wallpapers','diagnostics'].includes(screen)));}).join(''):`${button('Maps','maps','dock-button')}${button('CarPlay','projection','dock-button')}${button('Phones','phones','dock-button')}`}</div>${native?'':button('Home','home','dock-button home-button')}</aside><main data-screen="${screen}" data-editing="${s.editingLayout}">${content}${native&&s.notice?'<p role="status">Reconnecting to phone display…</p>':''}${native&&s.commandError?'<p role="alert">Unable to complete that action.</p>':''}${native?'':`<footer class="bottom-note"><span>Demo mode</span><span>Simulated phones · Local files play on this device</span></footer>`}${native&&s.debugOverlay?'<output id="debug-overlay" class="debug-overlay" aria-label="System performance">UI FPS unavailable · CPU unavailable · GPU use unavailable · RAM unavailable · ↓ unavailable ↑ unavailable · Google TCP latency unavailable</output>':''}</main>`;
if(native&&s.debugOverlay){
  if(!stopDebugOverlay)stopDebugOverlay=startDebugOverlay(window.headunit,()=>document.getElementById('debug-overlay'));
  else stopDebugOverlay.repaint?.();
}
if((!native||!s.debugOverlay)&&stopDebugOverlay){stopDebugOverlay();stopDebugOverlay=null;}
document.querySelectorAll('[data-action]').forEach(el=>el.onclick=()=>{
  const a=el.dataset.action;
  if(a==='maps'){
    if(native){
      window.headunit.openMaps?.().catch(()=>{el.querySelector('span').textContent='Maps unavailable';});
    }else{
      const dialog=document.createElement('dialog');
      dialog.className='maps-preview';
      dialog.innerHTML='<iframe title="Westward Maps" src="./maps/index.html" allow="geolocation"></iframe>';
      document.body.append(dialog);
      const close=e=>{
        if(e.source===dialog.firstChild.contentWindow&&e.data==='close-westward')dialog.close();
      };
      window.addEventListener('message',close);
      dialog.onclose=()=>{window.removeEventListener('message',close);dialog.remove();};
      dialog.showModal();
    }
    return;
  }
  if(['projection','bluetooth','phones'].includes(a))localAudio?.pause();
  if(native&&a==='arm-update'){updateArmed=true;render('confirm-update');return;}
  if(native&&a==='dismiss-update'){updateArmed=false;render('arm-update');return;}
  if(native&&a==='confirm-update'){
    if(s.motionState==='moving'||!updateArmed)return;
    updateArmed=false;
    Promise.resolve(window.headunit.requestUpdate?.(true)).then(result=>{
      if(result?.accepted!==true){updateStatus={phase:'failed',sha:null};render('arm-update');}
    }).catch(()=>{updateStatus={phase:'failed',sha:null};render('arm-update');});
    return;
  }
  if(native&&a==='cancel-update'){void Promise.resolve(window.headunit.cancelUpdate?.()).catch(()=>{});return;}
  if(a==='search-weather'&&native){
    const generation=++weatherSearchGeneration;weatherMessage='Searching…';weatherResults=[];render();
    Promise.resolve(window.headunit.searchWeather?.(weatherQuery)).then(results=>{if(generation!==weatherSearchGeneration)return;weatherResults=Array.isArray(results)?results:[];weatherMessage=weatherResults.length?'Choose a city':'No matching city found';render();}).catch(()=>{if(generation!==weatherSearchGeneration)return;weatherMessage='City search unavailable';render();});return;
  }
  if(a==='apply-manual-time'&&native){
    clockBusy=true;clockMessage='Checking system authorization…';render();
    Promise.resolve(window.headunit.setManualTime?.(manualTimeValue)).then(result=>{
      clockMessage=manualTimeOutcome(result);
    }).catch(()=>{clockMessage='System authorization unavailable; check automatic time.';}).finally(async()=>{timeStatus=await window.headunit.getTimeStatus?.().catch(()=>null);clockBusy=false;render('clock-apply');});return;
  }
  if(a==='edit-layout'){
    if(model.beginLayoutEdit()) layoutMessage='Use Earlier and Later to reorder.';
    render('done-layout');return;
  }
  if(a==='done-layout'){model.endLayoutEdit();layoutMessage='';render('edit-layout');return;}
  if(a==='reset-layout'){
    const kind=screen==='apps'?'apps':s.homeMode;
    if(model.resetLayout(kind)) layoutMessage=`Default ${kind==='apps'?'app':'dashboard'} order restored.`;
    render();return;
  }
  if(a==='reset-glass'){model.setGlassStrength(55);render();return;}
  if(a==='reset-wallpaper-tuning'){model.resetWallpaperTuning();render();return;}
  layoutMessage='';
  if(native&&a!=='diagnostics')diagnosticsOpen=false;
  if(native&&a!=='wallpaper-gallery')wallpaperGalleryOpen=false;
  if(a==='home')model.home();
  else if(a==='back'&&native)diagnosticsOpen=false;
  else if(a==='back')model.navigate('settings');
  else if(a==='diagnostics'&&native)diagnosticsOpen=true;
  else if(a==='wallpaper-gallery'&&native)wallpaperGalleryOpen=true;
  else if(a==='exit-to-desktop'&&native)model.exitToDesktop();
  else if(a==='disconnect')model.disconnect();
  else if(a==='reconnect')model.reconnect();
  else if(a==='demo-playback')model.toggleDemoPlayback();
  else model.navigate(a);
  render();
});
document.querySelectorAll('[data-home-mode]').forEach(el=>el.onclick=()=>{layoutMessage='';model.setHomeMode(el.dataset.homeMode);render();});
document.querySelectorAll('[data-media]').forEach(el=>el.onclick=()=>{model.media(el.dataset.media);render();});
document.querySelectorAll('[data-weather-search]').forEach(el=>el.oninput=()=>{weatherQuery=el.value;});
document.querySelectorAll('[data-weather-city]').forEach(el=>el.onclick=()=>{
  if(!native)return;
  weatherMessage='Loading selected city…';const id=Number(el.dataset.weatherCity);weatherResults=[];render();
  Promise.resolve(window.headunit.selectWeather?.(id)).then(result=>{if(result?.accepted!==true)throw Error('Selection rejected');return window.headunit.getWeather?.();}).then(value=>{if(value?.location?.id!==id)throw Error('Selection not observed');weatherSnapshot=value;weatherMessage=value?.persistenceError?'Location selected for this session':'Location saved';render();}).catch(()=>{weatherMessage='Unable to use that city';render();});
});
document.querySelectorAll('[data-weather-attribution]').forEach(el=>el.onclick=event=>{event?.preventDefault?.();void Promise.resolve(window.headunit?.openWeatherAttribution?.()).catch(()=>{});});
document.querySelectorAll('[data-location-attribution]').forEach(el=>el.onclick=event=>{event?.preventDefault?.();void Promise.resolve(window.headunit?.openLocationAttribution?.()).catch(()=>{});});
document.querySelectorAll('[data-manual-time]').forEach(el=>el.oninput=()=>{manualTimeValue=el.value;for(const button of document.querySelectorAll('[data-action]'))if(button.dataset.action==='apply-manual-time')button.disabled=!manualTimeValue;});
document.querySelectorAll('[data-clock-ntp]').forEach(el=>el.onclick=()=>{
  if(!native)return;clockBusy=true;clockMessage='Checking system authorization…';render();
  Promise.resolve(window.headunit.setNtp?.(el.dataset.clockNtp==='true')).then(result=>{clockMessage=result?.changed===true?'Automatic time setting updated.':result?.changed===null?'Time setting verification unavailable.':'Automatic time setting was not changed.';}).catch(()=>{clockMessage='System authorization unavailable.';}).finally(async()=>{timeStatus=await window.headunit.getTimeStatus?.().catch(()=>null);clockBusy=false;render(el.dataset.focusKey);});
});
document.querySelectorAll('[data-clock-zone]').forEach(el=>el.onclick=()=>{
  if(!native)return;clockBusy=true;clockMessage='Checking system authorization…';render();
  Promise.resolve(window.headunit.setTimezone?.(el.dataset.clockZone)).then(result=>{clockMessage=result?.changed===true?'System time zone updated.':result?.changed===null?'Time zone verification unavailable.':'System time zone was not changed.';}).catch(()=>{clockMessage='System authorization unavailable.';}).finally(async()=>{timeStatus=await window.headunit.getTimeStatus?.().catch(()=>null);clockBusy=false;render(el.dataset.focusKey);});
});
document.querySelectorAll('[data-phone]').forEach(el=>el.onclick=()=>{model.connect(el.dataset.phone);render();});
document.querySelectorAll('button[data-wallpaper]').forEach(el=>el.onclick=()=>{wallpaperImportError='';model.wallpaper(el.dataset.wallpaper);render();});
document.querySelectorAll('button[data-accent]').forEach(el=>el.onclick=()=>{model.setAccent(el.dataset.accent);render(el.dataset.focusKey);});
for(const [key,method,suffix] of [['wallpaperBrightness','setWallpaperBrightness','%'],['wallpaperDim','setWallpaperDim','%'],['wallpaperBlur','setWallpaperBlur',' px']]){
  document.querySelectorAll(`[data-${key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase())}]`).forEach(el=>el.oninput=()=>{
    model[method](Number(el.value));applyAppearance();
    const node=document.getElementById(`${key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase())}-value`);
    if(node)node.textContent=`${model.state[key]}${suffix}`;
    const status=document.getElementById('save-status');if(status)status.textContent=saveNotice();
  });
}
const wallpaperFile=document.querySelector?.('[data-wallpaper-file]');
if(wallpaperFile)wallpaperFile.onchange=async()=>{
  const file=wallpaperFile.files?.[0];if(!file)return;
  try{const image=await readWallpaperFile(file);model.setCustomWallpaper(image);wallpaperImportError='';}
  catch(error){wallpaperImportError=error instanceof Error?error.message:'Unable to open image';}
  render();
};
document.querySelector?.('[data-reset-wallpaper]')?.addEventListener('click',()=>{wallpaperImportError='';model.resetCustomWallpaper();render();});
document.querySelectorAll('[data-move]').forEach(el=>el.onclick=()=>{
  const [kind,id,step]=el.dataset.move.split(':');
  if(model.moveLayoutItem(kind,id,Number(step))){
    const order=kind==='apps'?s.appOrder:s.dashboardOrder;
    layoutMessage=`${itemName(id)} moved to position ${order.indexOf(id)+1} of ${order.length}.`;
  }
  render(el.dataset.focusKey);
});
document.querySelectorAll('button[data-appearance]').forEach(el=>el.onclick=()=>{model.setAppearancePreference(el.dataset.appearance);render(el.dataset.focusKey);});
document.querySelectorAll('button[data-dock-side]').forEach(el=>el.onclick=()=>{model.setDockSide(el.dataset.dockSide);render(el.dataset.focusKey);});
document.querySelectorAll('button[data-debug-overlay]').forEach(el=>el.onclick=()=>{model.setDebugOverlay(el.dataset.debugOverlay==='true');render();});
document.querySelector?.('[data-ui-scale]')?.addEventListener('input',event=>{model.setUiScale(Number(event.target.value));applyAppearance();document.getElementById('ui-scale-value').textContent=`${s.uiScale}%`;document.getElementById('save-status').textContent=saveNotice();});
document.querySelector?.('[data-reset-ui-scale]')?.addEventListener('click',()=>{model.setUiScale(100);render();});
document.querySelectorAll('[data-glass-strength]').forEach(el=>el.oninput=()=>{
  model.setGlassStrength(Number(el.value));
  applyAppearance();
  document.getElementById('glass-value').textContent=`${s.glassStrength}%`;
  document.getElementById('save-status').textContent=saveNotice();
});
if(screen==='bluetooth'&&native)bindBluetooth(document.getElementById('app'),window.headunit,()=>{bluetoothState={...bluetoothState,error:'failed'};render();});
if(screen==='projection')applyPictureGeometry(document.getElementById('app'),s.picture);
if(screen==='audio'&&document.getElementById('app').querySelectorAll)bindLocalAudio(document.getElementById('app'),localAudio,audioView,render,()=>model.state.motionState==='moving');
if(screen==='settings')sensorSettingsBinding=bindSensorSettings(document.getElementById('sensor-settings'),{storage,snapshot:sensorSettingsSnapshot,getMoving:()=>model.state.motionState==='unknown'?null:model.state.motionState==='moving'});
if(focusKey){[...document.querySelectorAll('[data-focus-key]')].find(el=>el.dataset.focusKey===focusKey&&!el.disabled)?.focus({preventScroll:previousScreen===screen});}
const nextAudioKey=screen==='audio'?JSON.stringify([audioView.tab,audioView.query,audioView.group,audioView.groupValue,s.motionState]):null;
for(const position of scrollPositions.filter(p=>p.selector==='.dock-apps')){const el=document.querySelector(position.selector);if(el)el.scrollLeft=position.left;}
if(nextAudioKey){const el=document.querySelector?.('.local-list');const saved=audioScrollPositions.get(nextAudioKey);if(el){el.scrollTop=saved?.top||0;el.scrollLeft=saved?.left||0;}}
renderedAudioKey=nextAudioKey;
if(previousScreen!==screen)window.scrollTo?.({top:screenScrollPositions.get(screen)||0,behavior:'instant'});
}
// Integration entry point for a real vehicle host. This preview has no source;
// its default remains unknown, and there is deliberately no fake motion toggle.
export function updateVehicleMotion(value){
  if(value===model.state.motionState)return;
  const wasEditing=model.state.editingLayout;
  if(value==='moving')updateArmed=false;
  model.setMotionState(value);
  if(value==='moving'&&wasEditing) layoutMessage='Layout editing ended because the vehicle is moving.';
  render(value==='moving'&&wasEditing?'dock-button-home':undefined);
}
if(model){render();if(native)model.start();}
else document.getElementById('app').innerHTML='<main class="system-unavailable" role="status"><h1>System unavailable</h1><p>Unable to load the head unit interface.</p></main>';

let stopWeather=()=>{};
if(native&&typeof window.headunit.getBluetooth==='function'){
 let eventSeen=false,lastPause=null;
 const receive=value=>{bluetoothState=filterBluetoothView(value);if(bluetoothState.audioOwned||bluetoothState.pauseRequest&&!bluetoothState.pauseAutomatic)localAudio?.pause();
  if(bluetoothState.pauseRequest&&lastPause!==bluetoothState.pauseRequest){lastPause=bluetoothState.pauseRequest;void Promise.resolve(window.headunit.acknowledgeBluetoothPause(lastPause,!localAudio||localAudio.media?.paused===true)).catch(()=>{});}
  if(model.state.screen==='bluetooth'||model.state.screen==='audio'||model.state.screen==='home')render();
 };
 stopBluetooth=window.headunit.onBluetooth?.(value=>{eventSeen=true;receive(value);})??(()=>{});
 void Promise.resolve(window.headunit.getBluetooth()).then(value=>{if(!eventSeen)receive(value);}).catch(()=>{});
}
let timeStatusTimer;
if(native){
  if(typeof window.headunit.onUpdateStatus==='function')window.headunit.onUpdateStatus(value=>{if(value&&typeof value.phase==='string'){
    updateEventSeen=true;
    const key=document.activeElement?.dataset?.focusKey;
    const updateFocused=['arm-update','confirm-update','dismiss-update','cancel-update','update-status'].includes(key);
    updateStatus={phase:value.phase,sha:null};
    if(model.state.screen==='settings')render(updateFocused?(value.phase==='checking'?'cancel-update':['activating','restarting'].includes(value.phase)?'update-status':'arm-update'):undefined);
  }});
  if(typeof window.headunit.getUpdateStatus==='function')Promise.resolve(window.headunit.getUpdateStatus()).then(value=>{if(!updateEventSeen&&value&&typeof value.phase==='string'){updateStatus={phase:value.phase,sha:null};if(model.state.screen==='settings')render();}}).catch(()=>{});
  if(typeof window.headunit.onWeather==='function')stopWeather=window.headunit.onWeather(value=>{weatherSnapshot=value;if(model.state.screen==='home')render();});
  if(typeof window.headunit.getWeather==='function')Promise.resolve(window.headunit.getWeather()).then(value=>{if(value){weatherSnapshot=value;if(model.state.screen==='home')render();}}).catch(()=>{});
  if(typeof window.headunit.getTimeStatus==='function'){
    const refreshTime=()=>Promise.resolve(window.headunit.getTimeStatus()).then(value=>{timeStatus=value;if(['home','settings'].includes(model.state.screen)&&!wallpaperGalleryOpen&&!document.activeElement?.dataset?.manualTime)render();}).catch(()=>{timeStatus=null;});
    void refreshTime();timeStatusTimer=setInterval(refreshTime,60000);timeStatusTimer?.unref?.();
  }
}

document.addEventListener?.('keydown',event=>{
  if(!model||event.key!=='Escape'||event.altKey||event.ctrlKey||event.metaKey)return;
  if(model.state.screen==='audio'&&audioView.toolsOpen){audioView.toolsOpen=false;render('local-tools');}
  else if(wallpaperGalleryOpen){wallpaperGalleryOpen=false;render();}
  else if(diagnosticsOpen){diagnosticsOpen=false;render();}
  else if(model.state.editingLayout){model.endLayoutEdit();render();}
  else if(model.state.screen!=='home'){model.home();}
  else return;
  event.preventDefault();
});

const stopClock=startClock(date=>{const formatted=formatClock(date,timeStatus?.timezone);for(const id of ['headunit-clock','headunit-home-clock']){const node=document.getElementById(id);if(node)node.textContent=formatted.time;}const dateNode=document.getElementById('headunit-home-date');if(dateNode)dateNode.textContent=formatted.date;});
window.addEventListener?.('unload',()=>{localAudio?.pause();localAudio?.release();stopClock();stopWeather();stopBluetooth();if(timeStatusTimer)clearInterval(timeStatusTimer);stopDebugOverlay?.();model?.stop?.();});
if(native&&production&&model)void Promise.resolve(window.headunit.signalReady?.()).catch(()=>{});

// A completed drag/cancel is not a tap. Keep scrolling native and suppress only
// the subsequent pointer click; keyboard activation (detail 0) stays available.
let actionGesture=null;
document.addEventListener('pointerdown',event=>{
 actionGesture=event.target.closest?.('button,summary,label')?{id:event.pointerId,x:event.clientX,y:event.clientY,cancelled:false}:null;
},{passive:true});
document.addEventListener('pointermove',event=>{
 if(actionGesture&&event.pointerId===actionGesture.id&&Math.hypot(event.clientX-actionGesture.x,event.clientY-actionGesture.y)>12)actionGesture.cancelled=true;
},{passive:true});
document.addEventListener('pointercancel',()=>{if(actionGesture)actionGesture.cancelled=true;},{passive:true});
document.addEventListener('click',event=>{
 const cancelled=actionGesture?.cancelled;actionGesture=null;
 if(cancelled&&event.detail!==0){event.preventDefault();event.stopImmediatePropagation();}
},true);
