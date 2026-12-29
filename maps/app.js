const $=s=>document.querySelector(s), icon=id=>'<svg aria-hidden="true"><use href="sprite.svg#'+id+'"/></svg>', out=$('#results'), field=$('input')
const places=[['Kings Park',-31.9618,115.843,'trees','#327854','Botanic Garden'],['Elizabeth Quay',-31.9582,115.8577,'waves','#2b70ae','Perth waterfront'],['Fremantle Markets',-32.0562,115.749,'shopping-basket','#bd5c25','South Terrace'],['Cottesloe Beach',-31.9939,115.7516,'umbrella','#7957a5','Marine Parade'],['Perth Airport',-31.9403,115.974,'plane','#426580','Terminal 1']]
const map=L.map('map',{zoomControl:false,attributionControl:false}), mobile=()=>matchMedia('(max-width:700px) and (orientation:portrait)').matches
L.control.attribution({prefix:false,position:'bottomright'}).addTo(map)
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,crossOrigin:true,attribution:'© <a href="https://osm.org/copyright">OpenStreetMap</a>'}).addTo(map)
const start=[-31.9523,115.8613], pins=L.layerGroup().addTo(map), pt=p=>p.slice(1,3)
let requestedGPS=false,gps,dot,line,current,serial=0,saved=JSON.parse(localStorage.saved||'[]'),db=JSON.parse(localStorage.wa||'{"rows":[]}'),status='Checking for updates…'
function fit(bounds,maxZoom=16){
 const r=$('aside').getBoundingClientRect()
 map.fitBounds(bounds,{paddingTopLeft:[mobile()?26:r.right+26,45],paddingBottomRight:[80,mobile()?innerHeight-r.top+30:45],maxZoom,animate:false})
}
function notify(t){const o=$('output');o.hidden=false;o.textContent=t;clearTimeout(o.timer);o.timer=setTimeout(()=>o.hidden=true,4000)}
function button(parent,label,id,action,cls=''){
 const b=document.createElement('button');b.className=cls;b.ariaLabel=label;b.innerHTML=icon(id);b.onclick=action;parent.append(b);return b
}
function expand(show=true){$('section').hidden=!show;$('#toggle').innerHTML=icon(show?'chevron-up':'chevron-down')}
$('.logo').innerHTML='<svg viewBox="0 0 40 36" aria-hidden="true"><path d="M1 6h7l7 16 3-7 4 8-7 13zm14 0h7l6 13L34 1h6L28 35z"/></svg>'
$('#toggle').onclick=()=>expand($('section').hidden);expand()
function clock(){$('time').textContent=new Date().toLocaleTimeString('en-AU',{hour:'2-digit',minute:'2-digit',hour12:false})}clock();setInterval(clock,10000)
function reset(){map.closePopup();if(typeof clearDrive==='function'){settingOrigin=false;clearDrive()}field.placeholder="Search places or addresses";field.oninput=null;field.onkeydown=null;field.onsearch=null;field.form.onsubmit=placeSearch;serial++;expand();out.replaceChildren();pins.clearLayers();if(line)line.remove();current=null;$('aside').scrollTop=0}
function el(tag,text,parent=out){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e}
let pinFrame
function queuePinLayout(){
 cancelAnimationFrame(pinFrame)
 pinFrame=requestAnimationFrame(()=>{
  const occupied=[$('aside').getBoundingClientRect(),$('nav').getBoundingClientRect()]
  const overlap=(a,b)=>a.right>b.left&&a.left<b.right&&a.bottom>b.top&&a.top<b.bottom
  const labels=[]
  pins.eachLayer(m=>{
   if(!m.getTooltip?.()||!m.getElement?.())return
   const icon=m.getElement(),label=m.getTooltip().getElement()
   if(!label?.classList.contains('place-name'))return
   const r=icon.getBoundingClientRect()
   const visible=!occupied.some(b=>overlap(r,b))
   icon.style.visibility=visible?'':'hidden'
   label.style.visibility='hidden'
   if(visible){occupied.push(r);labels.push(label)}
  })
  for(const label of labels){
   const r=label.getBoundingClientRect()
   if(r.left>=5&&r.right<=innerWidth-5&&!occupied.some(b=>overlap(r,b))){
    label.style.visibility='visible';occupied.push(r)
   }
  }
 })
}
map.on('moveend resize',queuePinLayout)
new ResizeObserver(queuePinLayout).observe($('aside'))
function pin(p){
 const html='<span class="pin" style="--tone:'+(p[4]||'#c45a24')+'">'+icon(p[3]||'map-pin')+'</span>'
 const mark=L.marker(pt(p),{title:p[0],icon:L.divIcon({html,className:'place-marker',iconSize:[42,42]})}).addTo(pins).on('click',()=>select(p))
 if(places.includes(p)){
  const label=document.createElement('b');label.textContent=p[0]
  const left=p===places[0]||p===places[4]
  mark.bindTooltip(label,{direction:left?'left':'right',offset:[left?-18:18,0],permanent:true,className:'place-name',opacity:1})
  mark.on('add',queuePinLayout)
  queuePinLayout()
 }
 return html
}
function list(items){
 for(const p of items){
 const b=button(out,p[0],'chevron-right',()=>select(p),'row')
 b.insertAdjacentHTML('afterbegin',pin(p))
 const d=el('div',p[0],b);el('small',p[5]||pt(p).join(', '),d);b.append(b.querySelector(':scope > svg'))
 }

}
let lastTab=0,searchReturn=null,backToList=null
function home(tab=0){
 lastTab=tab;searchReturn=null;backToList=null
 reset();field.value=''
 const bar=el('footer','')
 ;['Explore','Saved','Offline'].forEach((name,i)=>button(bar,name,['compass','bookmark','cloud-download'][i],()=>home(i),i===tab?'active':'').append(name))
 if(!tab){
 const entry=button(out,'4WD tracks','mountain',()=>tracks(),'track-entry')
 entry.classList.add('ranges')
 const title=el('div','4WD tracks',entry)
 el('small','Western Australia',title)
 el('h3','Around Perth')
 list(places)
 }
 else if(tab===1){list(saved);if(!saved.length)el('p','Choose a place or tap the map to save a pin.')}
 else{
 el('h2',db.rows.length.toLocaleString()+' WA localities')
 el('p',status).id='status'
 el('p',directoryStatus).id='directory-status';el('p',atlasStatus).id='atlas-status';el('p','Checking offline readiness…').id='road-status';roadStatus()
 el('p','WA car routes run on this device. Detailed map tiles and new address lookups require internet. The directory and 4WD atlas check daily. Atlas updates require a signed WA release.')
 el('p','Based on LIVI by Lasse Heitgres (https://github.com/f-io/LIVI)')
 button(out,'Atlas credits','info',async()=>{const id=serial,txt=await (await fetch('./credits.txt')).text();if(id!==serial)return;reset();back();el('p',txt).style.overflowWrap='anywhere'}).append('Atlas credits')
 const link=el('a','Postcodes · Matthew Proctor ↗');link.href='https://github.com/matthewproctor/australianpostcodes'
 button(out,'Check updates','refresh-cw',()=>{sync(true);updateDirectory(true);updateAtlas(true);roadStatus()},'primary').append('Check updates')
 if(!window.westwardHost){
  const label=el('p','Signed WA feed · Status only, separate from installed maps')
  const check=button(out,'Check signed feed','refresh-cw',async()=>{
   if(!navigator.onLine){label.textContent='Offline · Maps unchanged';return}
   check.disabled=true
   label.textContent='Checking signed WA feed…'
   try{
    const result=await (await import('./web-channel.js')).checkFeed()
    label.textContent=result?'Verified WA feed · #'+result.sequence+' · OSM '+result.osm+' · Maps unchanged':'No public WA release found · Maps unchanged'
   }catch{label.textContent='Could not verify WA feed · Maps unchanged'}
   finally{check.disabled=false}
  })
  check.append('Check signed feed')
 }
 el('p','Map data © OpenStreetMap contributors. Online address searches use Nominatim. Local road graph © OpenStreetMap contributors via Geofabrik · ODbL 1.0.')
 }
}
function back(){const label=['Explore','Saved','Offline'][lastTab];button(out,label,'arrow-left',()=>home(lastTab)).append(label)}
function select(p,focus=true){
 const returnTo=backToList||searchReturn||(()=>home(lastTab))
 const scroll=$('aside').scrollTop
 reset();field.value='';current=p;pin(p)
 button(out,'Back','arrow-left',async()=>{await returnTo();$('aside').scrollTop=scroll}).append('Back')
 el('h2',p[0]);el('p',p[5]||pt(p).join(', '))
 originControls()
 const bar=el('footer','')
 button(bar,'Drive','car',()=>route(p),'primary').append('Drive')
 const index=()=>saved.findIndex(x=>String(pt(x))===String(pt(p)))
 const save=button(bar,'Save place','bookmark',()=>{
  const i=index()
  if(i<0)saved.push(p);else saved.splice(i,1)
  localStorage.saved=JSON.stringify(saved);paint()
 })
 function paint(){save.innerHTML=index()<0?icon('bookmark')+'Save':icon('bookmark-check')+'Saved'}
 paint()
 el('small','Ready for offline routing').id='progress'
 if(focus)fit([pt(p)],15)
}
function searchResults(q,hits){
 reset();backToList=null;field.value=q;back()
 searchReturn=()=>searchResults(q,hits)
 list(hits)
 if(!hits.length)el('p','No local matches.')
 button(out,'Search online','globe',()=>onlineSearch(q)).append('Search online')
}
let last=0
$('form button').innerHTML=icon('search')
field.addEventListener('search',()=>{if(!field.value&&!field.oninput&&!current)home(lastTab)})
const placeSearch=async e=>{
 e.preventDefault();const q=field.value.trim().toLowerCase();if(!q)return
 field.blur();reset();back()
 const id=serial
 el('p','Searching on this device…')
 let towns=[],roads=[]
 try{
  const data=await atlas()
  towns=decodeJSON(data.files['overview.json']).places.map(([name,a,b])=>[name,a,b,null,null,'WA · Town'])
 }catch{}
 const hits=[...places,...saved,...db.rows,...towns].filter(p=>(p[0]+' '+(p[5]||'')).toLowerCase().includes(q)).sort((a,b)=>Number(b[0].toLowerCase()===q)-Number(a[0].toLowerCase()===q)).slice(0,12)
 if(q.length>2&&hits.length<12){
  try{roads=await runRoads({query:q,center:map.getCenter()})}catch{}
 }
 if(id!==serial||field.value.trim().toLowerCase()!==q)return
 const found=hits.concat(roads).filter((p,i,a)=>a.findIndex(v=>v[0].toLowerCase()===p[0].toLowerCase()&&map.distance(pt(v),pt(p))<2500)===i)
 searchResults(q,found.slice(0,12))
 if(!found.length&&navigator.onLine)onlineSearch(q)
}
async function onlineSearch(q){
 if(Date.now()-last<1100)return notify('Try again in a moment')
 last=Date.now();const id=++serial
 const msg=el('p','Searching OpenStreetMap…')
 try{
 const res=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=au&limit=6&q='+encodeURIComponent(q))
 const data=await res.json();if(id!==serial)return
 if(!data.length){msg.textContent='No matches in Australia.';return}
 searchResults(q,data.map(x=>[x.name||q,+x.lat,+x.lon,null,null,x.display_name]))
 }catch{msg.textContent='Online search unavailable. Try a WA suburb or postcode.'}
}
const nav=$('nav')
async function getFix(){
 const fix=window.westwardHost?await window.westwardHost.location():await new Promise((ok,no)=>{
 if(!navigator.geolocation)return no()
 navigator.geolocation.getCurrentPosition(p=>ok(p.coords),no,{timeout:10000,enableHighAccuracy:true,maximumAge:0})
 })
 if(!fix||!Number.isFinite(fix.latitude)||!Number.isFinite(fix.longitude))throw Error()
 return [fix.latitude,fix.longitude]
}
function clearFix(){gps=null;dot?.remove()}
let expiry
button(nav,'Use my location','navigation',async()=>{
 try{
 const id=serial,coords=await getFix()
 if(id!==serial)return
 clearFix();gps=coords
 dot=L.circleMarker(gps,{radius:10,color:'white',fillColor:'#147df8',fillOpacity:1}).addTo(map)
 if(current&&!line)changeOrigin(null,true);else if(!current){requestedGPS=true;originPin=null}
 fit([gps],15);notify('Location updated')
 clearTimeout(expiry);expiry=setTimeout(()=>{clearFix()},10000)
 }catch{clearFix();notify('No current GPS fix available')}
})
if(window.westwardHost||parent!==window)button(nav,'Close Maps','x',()=>window.westwardHost?window.westwardHost.close():parent.postMessage('close-westward','*'))
button(nav,'Zoom in','plus',()=>map.zoomIn())
button(nav,'Zoom out','minus',()=>map.zoomOut())
document.body.classList.toggle('dark',localStorage.westwardNight==='true')
button(nav,'Day or night',document.body.classList.contains('dark')?'sun':'moon',e=>{
 const night=document.body.classList.toggle('dark')
 localStorage.westwardNight=String(night)
 e.currentTarget.innerHTML=icon(night?'sun':'moon')
})
let busy=false
async function sync(force=false){
 if(busy)return
 busy=true
 function update(t){status=t;if($('#status'))$('#status').textContent=t}
 try{
 if(!navigator.onLine)throw Error()
 if(force||!db.sha||Date.now()-db.time>86400000){
 update('Checking GitHub…')
 const repo='matthewproctor/australianpostcodes'
 const {sha}=await (await fetch('https://api.github.com/repos/'+repo+'/commits/master')).json()
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error()
 if(sha!==db.sha){
 update('Downloading postcode index…')
 const csv=await (await fetch('https://raw.githubusercontent.com/'+repo+'/'+sha+'/australian_postcodes.csv')).text()
 const rows=Papa.parse(csv,{header:true}).data.filter(r=>r.state==='WA'&&r.lat<-13&&r.lat>-36&&r.long>112&&r.long<130&&r.locality).map(r=>[r.locality.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),+r.lat,+r.long,null,null,'WA '+r.postcode])
 if(rows.length<1000)throw Error()
 db={rows,sha}
 }
 db.time=Date.now();localStorage.wa=JSON.stringify(db)
 }
 update('Git '+db.sha.slice(0,7)+' · Checked '+new Date(db.time).toLocaleDateString())
 }catch{update(db.sha?'Using stored Git version '+db.sha.slice(0,7):'Index unavailable. Reconnect and check updates.')}
 finally{busy=false}
}
const initial=JSON.parse(localStorage.mapView||'null')
if(initial)map.setView(initial.center,initial.zoom)
else {
 map.setView(mobile()?[-31.961,115.85]:[-32.003,115.86],!mobile()&&innerWidth<1120?11:12)
 if(!mobile())map.panBy([-Math.round(($('aside').getBoundingClientRect().right-80)/2),0],{animate:false})
}
map.on('moveend',()=>{try{localStorage.mapView=JSON.stringify({center:map.getCenter(),zoom:map.getZoom()})}catch{}})
home();if(!initial&&mobile())map.panBy([0,Math.round(($('aside').getBoundingClientRect().height+18)/2)],{animate:false});sync();window.addEventListener('online',()=>sync())
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')
