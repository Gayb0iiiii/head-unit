// WA reference geometry is [latitude, longitude] at precision 6.
let archive
const atlasSources={OSM:'OpenStreetMap',NR:'National Roads',GA:'TOPO250K',GA_EXTRA:'TOPO250K',MRWA:'Main Roads WA',PAVE:'Main Roads WA',OV:'Overture'}
async function atlas(){
 if(!archive)archive=atlasResponse().then(async r=>{
  if(!r.ok)throw Error()
  const {files}=await unpackAtlas(new Uint8Array(await r.arrayBuffer()))
  const index=decodeJSON(files['index.json'])
  const cache=new Map()
  function cell(name){
   if(!cache.has(name)){
    if(cache.size>=12)cache.delete(cache.keys().next().value)
    cache.set(name,decodeJSON(files[name+'.json']))
   }
   return cache.get(name)
  }
  return {index,cell,files}
 }).catch(err=>{archive=null;throw err})
 return archive
}
function trackRow(box,name,detail,click){
 const b=el('button',name,box);b.style.overflowWrap='anywhere';el('small',detail,b);b.onclick=click
}
function sectionWarning(flag,info){
 return !!(flag&2)||/access (no|private)/i.test(info)
}
function sectionInfo(flag,info){
 return (sectionWarning(flag,info)?'Caution · ':'')+(info||'No access information')
}
function warning(g){
 const notes=[]
 if(g.r)notes.push('Some sections have access or hazard warnings.')
 if(g.mapped?.kind==='possible')notes.push('Suggested name only. The location match may be wrong.')
 if(g.ambiguous)notes.push('Sections may be separate or share a name.')
 notes.push('Check closures, permits and conditions before travel.')
 el('p',notes.join(' ')).className='warning'
}
async function rawTracks(query='',restore=null){
 backToList=()=>rawTracks(field.value);searchReturn=null
 reset();field.value=query;field.placeholder='Track, alias or area'
 const id=serial
 const bar=el('footer','')
 button(bar,'Discover','arrow-left',()=>tracks()).append('Discover')
 button(bar,'Trips','route',()=>{const scroll=$('aside').scrollTop,restore=backToList;returnTracks=async()=>{await restore();$('aside').scrollTop=scroll};trips()}).append('Trips')
 const count=el('small','Opening WA atlas…')
 const near=button(out,'Near map centre','locate-fixed',nearby,'track-entry')
 near.append('Near map centre');near.disabled=true
 const list=el('div','');list.className='track-list'
 let data
 field.form.onsubmit=e=>{e.preventDefault();field.blur()}
 try{data=await atlas()}catch{count.textContent='Atlas unavailable. Reconnect and retry.';return}
 if(serial!==id)return
 const {index,cell}=data
 near.disabled=false
 function show(items,caption,limit=30){
  const state={items,caption,limit,index},term=field.value;backToList=()=>rawTracks(term,state)
  list.replaceChildren();count.textContent=caption
  let n=0
  function more(){
   for(const {g,d} of items.slice(n,n+limit)){
    const detail=[d!=null?d.toFixed(1)+' km':g.area.slice(0,2).join(', '),g.count+' sections',g.sources.join(' / ')].filter(Boolean).join(' · ')
    trackRow(list,g.n,detail,()=>detailView(g,cell,field.value,state))
   }
   n+=limit;state.limit=n;limit=30
   if(items.length>n){const next=button(list,'More results','plus',()=>{next.remove();more()});next.append('More results')}
  }
  more()
 }
 function search(){
  const q=field.value.trim().toLowerCase()
  const matches=index.groups.filter(g=>[g.n,...g.a,...g.area].join(' ').toLowerCase().includes(q))
  matches.sort((a,b)=>Number(b.n.toLowerCase().startsWith(q))-Number(a.n.toLowerCase().startsWith(q))||Number(!!b.guide)-Number(!!a.guide)||a.n.localeCompare(b.n))
  show(matches.map(g=>({g})),matches.length.toLocaleString()+' WA track groups · Reference only')
 }
 function nearby(){
  const center=map.getCenter(),dist=new Map()
  for(const name of Object.keys(index.tiles)){
   const [a,b]=name.split('-').map(Number)
   if(Math.abs(-center.lat-a-.5)>1.6||Math.abs(center.lng-b-.5)>1.6)continue
   for(const [key,,,,,encoded] of cell(name)){
    for(const [lat,lng] of decodeLine(encoded)){
     const d=Math.hypot(center.lat-lat,(center.lng-lng)*Math.cos(center.lat*Math.PI/180))*111.2
     if(d<(dist.get(key)??100))dist.set(key,d)
    }
   }
  }
  const items=index.groups.filter(g=>dist.has(g.id)).map(g=>({g,d:dist.get(g.id)})).sort((a,b)=>a.d-b.d).slice(0,40)
  show(items,items.length?'Closest mapped points · Approx. straight-line distance':'No mapped points found nearby')
 }
 field.oninput=search
 if(restore?.index===index)show(restore.items,restore.caption,restore.limit);else search()
}
function detailView(g,cell,q,state,returnToDirectory){
 const scroll=$('aside').scrollTop
 const restore=returnToDirectory|| (async()=>{await rawTracks(q,state);$('aside').scrollTop=scroll})
 backToList=restore
 reset();field.value=''
 button(out,'Back to tracks','arrow-left',restore).append('4WD tracks')
 el('h2',g.n).style.overflowWrap='anywhere'
 el('small',[...g.a,...g.area].join(' · ')).style.overflowWrap='anywhere'
 if(g.mapped)el('small',g.sources.map(src=>Object.hasOwn(atlasSources,src)?atlasSources[src]:src).join(' / ')+' · Reference only')
 warning(g)
 const meta=el('p',g.count+' section'+(g.count===1?'':'s')+' · Select a line for source and access details.')
 meta.style.overflowWrap='anywhere'
 const details=el('details','')
 el('summary','Section details',details)
 const sections=el('div','',details);sections.className='track-list'
 const bounds=L.latLngBounds([]),renderer=L.canvas({padding:.3})
 pins.addLayer(renderer)
 for(const f of g.files)for(const [key,src,ref,info,flag,encoded] of cell(f)){
  if(key!==g.id)continue
  const points=decodeLine(encoded)
  const path=L.polyline(points,{renderer,color:sectionWarning(flag,info)?'#ba2933':'#b15313',weight:5,bubblingMouseEvents:false}).addTo(pins)
  bounds.extend(path.getBounds())
  trackRow(sections,src+' '+ref,sectionInfo(flag,info),()=>{details.open=false;fit(path.getBounds());path.fire('click')})
  path.on('click',()=>{expand();meta.textContent=src+' '+ref+' · '+sectionInfo(flag,info);meta.scrollIntoView({block:'nearest'})})
 }
 if(bounds.isValid())fit(bounds)
}

// Foreground logs remain private to this browser profile. A lost fix breaks the line.
const logs=JSON.parse(localStorage.westwardTrips||'[]')
let recording=null, timer, sampling=false
function saveLogs(){
 try{localStorage.westwardTrips=JSON.stringify(logs)}
 catch{stopTrip();notify('Storage full. Export your current trip before closing.')}
}
const recorder=button(nav,'Recording · stop trip','circle-stop',()=>{stopTrip();trips()},'recording')
recorder.hidden=true
function stopTrip(){clearInterval(timer);recording=null;recorder.hidden=true}
async function sample(){
 const trip=recording
 if(!trip||sampling)return
 sampling=true
 try{
  const [lat,lng]=await getFix()
  if(trip!==recording)return
  const last=trip.points.at(-1)
  if(!last||Date.now()-last[2]>30000||map.distance([lat,lng],last.slice(0,2))>=5){
   trip.points.push([lat,lng,Date.now()]);saveLogs()
  }
  if($('#samples'))$('#samples').textContent=trip.points.length+' points · Recording'
 }catch{if($('#samples'))$('#samples').textContent='Waiting for GPS · No new point'}
 finally{sampling=false}
}
let returnTracks=()=>tracks()
function trips(){
 backToList=trips
 reset();field.value=''
 button(out,'Back to tracks','arrow-left',returnTracks).append('4WD tracks')
 el('h2','My trips')
 el('small',recording?'Recording · '+recording.points.length+' points':'Keep Maps open and the screen awake while recording.').id='samples'
 const b=button(out,recording?'Stop recording':'Record trip',recording?'circle-stop':'route',()=>{
  if(recording)stopTrip()
  else{
   recording={name:'Drive '+new Date().toLocaleString('en-AU'),points:[]}
   logs.unshift(recording);recorder.hidden=false;timer=setInterval(sample,5000);sample()
  }
  trips()
 },'track-entry')
 b.append(recording?'Stop recording':'Record trip')
 const upload=el('input','');upload.type='file';upload.accept='.gpx';upload.hidden=true
 button(out,'Import GPX','upload',()=>upload.click()).append('Import GPX')
 upload.onchange=async()=>{
  try{
   const file=upload.files[0];if(file.size>5000000)throw Error()
   const xml=new DOMParser().parseFromString(await file.text(),'application/xml')
   if(xml.querySelector('parsererror'))throw Error()
   const points=[]
   for(const seg of xml.querySelectorAll('trkseg,rte')){
    let first=true
    for(const p of seg.querySelectorAll('trkpt,rtept')){
     const lat=parseFloat(p.getAttribute('lat')),lng=parseFloat(p.getAttribute('lon'))
     if(!(Math.abs(lat)<=90&&Math.abs(lng)<=180))throw Error()
     points.push([lat,lng,Date.parse(p.querySelector('time')?.textContent)||null,first]);first=false
    }
   }
   if(!points.length||points.length>50000)throw Error()
   logs.push({name:file.name.slice(0,100),points});saveLogs();trips()
  }catch{notify('Choose a valid GPX track or route under 5 MB and 50,000 points.')}
 }
 const box=el('div','');box.className='track-list'
 for(const log of logs)trackRow(box,log.name,log.points.length+' points',()=>tripView(log))
}
function tripView(log){
 reset();button(out,'Trips','arrow-left',trips).append('Trips');el('h2',log.name)
 const segments=[]
 for(const point of log.points){
  const prev=segments.at(-1)?.at(-1)
  if(!prev||point[3]||(point.length===3&&point[2]-prev[2]>45000))segments.push([])
  segments.at(-1).push(point)
 }
 const bounds=L.latLngBounds([])
 for(const seg of segments){
  const coords=seg.map(p=>p.slice(0,2))
  L.polyline(coords,{weight:5,color:'#007569'}).addTo(pins)
  L.circleMarker(coords[0],{radius:5}).addTo(pins);bounds.extend(L.latLngBounds(coords))
 }
 if(bounds.isValid()){
  button(out,'Export GPX','download',()=>{
   const xml='<gpx version="1.1" creator="Westward" xmlns="http://www.topografix.com/GPX/1/1"><trk>'+segments.map(seg=>'<trkseg>'+seg.map(([a,b,t])=>'<trkpt lat="'+a+'" lon="'+b+'">'+(t?'<time>'+new Date(t).toISOString()+'</time>':'')+'</trkpt>').join('')+'</trkseg>').join('')+'</trk></gpx>'
   const a=document.createElement('a');a.download='Westward.gpx';a.href=URL.createObjectURL(new Blob([xml],{type:'application/gpx+xml'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }).append('Export GPX')
  fit(bounds)
 }
 if(log!==recording)button(out,'Delete trip','trash-2',e=>{
  e.currentTarget.textContent='Confirm delete'
  e.currentTarget.onclick=()=>{logs.splice(logs.indexOf(log),1);saveLogs();trips()}
 }).append('Delete trip')
}

window.westwardHost?.onHide(()=>{stopTrip();clearFix()})
// Keep a useful local reference beneath track lines when online tiles are unavailable.
let overviewData
const overview=L.layerGroup(),towns=L.layerGroup()
function labels(){
 towns.clearLayers()
 if(!overviewData||!offlineBase())return
 const shown=[],bounds=map.getBounds()
 for(const [name,lat,lng] of overviewData.places){
  if(!bounds.contains([lat,lng]))continue
  const p=map.latLngToContainerPoint([lat,lng])
  if(shown.some(o=>Math.abs(o.x-p.x)<105&&Math.abs(o.y-p.y)<38))continue
  shown.push(p)
  const text=document.createElement('div');text.textContent=name
  L.marker([lat,lng],{interactive:false,keyboard:false,icon:L.divIcon({className:'offline-label',html:text,iconSize:[80,18],iconAnchor:[0,8]})}).addTo(towns)
 }
}
async function offlineOverview(){
 if(!offlineBase())return
 try{
  const data=await atlas()
  if(!offlineBase()||map.hasLayer(overview))return
  overviewData=decodeJSON(data.files['overview.json'])
  $('#map').classList.add('offline-base')
  const renderer=L.canvas({padding:.1,pane:'tilePane'})
  overview.addLayer(renderer)
  L.polyline(overviewData.roads.map(r=>decodeLine(r[1])),{renderer,color:'#93a3a3',weight:1.2,interactive:false}).addTo(overview)
  overview.addTo(map);towns.addTo(map);labels()
  notify('Offline · WA roads and saved maps')
 }catch{notify('Offline atlas unavailable')}
}
function resumeTiles(){
 overview.remove();overview.clearLayers();towns.remove();towns.clearLayers()
 $('#map').classList.remove('offline-base')
}
map.on('moveend',labels)
window.addEventListener('offline',offlineOverview)
window.addEventListener('online',resumeTiles)
offlineOverview()
updateAtlas()
