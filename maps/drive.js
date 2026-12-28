// Road calculations and local linework share one lazily loaded worker.
let engine,sequence=0,originPin=null,routeLayer,settingOrigin=false
const pending=new Map()
function runRoads(input){
 return new Promise((resolve,reject)=>{
  if(!engine){
   engine=new Worker('./router.js')
   engine.onmessage=({data:{id,result,error}})=>{
    const task=pending.get(id);pending.delete(id)
    if(error)task.reject(Error(error));else task.resolve(result)
   }
   engine.onerror=()=>{
    for(const task of pending.values())task.reject(Error('Local road engine unavailable. Reload Maps.'))
    pending.clear();engine.terminate();engine=null
   }
  }
  const id=++sequence
  pending.set(id,{resolve,reject});engine.postMessage({id,...input})
 })
}
function originText(){
 return requestedGPS?'My location':originPin?'Start pin · '+originPin.map(n=>n.toFixed(4)).join(', '):'Perth CBD'
}
function clearDrive(){
 routeLayer?.remove();routeLayer=null;line=null
 $('#itinerary')?.remove()
}
function changeOrigin(pin,live=false){
 originPin=pin;requestedGPS=live;settingOrigin=false;serial++;clearDrive()
 if($('#origin'))$('#origin').textContent='From '+originText()
 if($('#progress'))$('#progress').textContent='Ready for offline routing'
}
function originControls(){
 const details=el('details','')
 el('summary','From '+originText(),details).id='origin'
 const options=el('div','',details)
 for(const [label,action] of [
  ['My location',()=>changeOrigin(null,true)],
  ['Perth CBD',()=>changeOrigin(null)],
  ['Pick on map',()=>{settingOrigin=true;$('#progress').textContent='Tap the map to set your starting point.'}]
 ]){
  button(options,label,'map-pin',()=>{details.open=false;action()}).append(label)
 }
}
function distance(m){return m<1000?Math.round(m)+' m':(m/1000).toFixed(1)+' km'}
async function route(p){
 const id=++serial,live=requestedGPS,info=$('#progress')
 settingOrigin=false;clearDrive();info.textContent='Calculating on this device…'
 let from=originPin||start
 if(live){
  try{from=await getFix()}catch{if(id===serial)info.textContent='GPS unavailable. Choose another start.';return}
  if(id!==serial)return
 }
 try{
  const r=await runRoads({from,dest:pt(p)})
  if(id!==serial)return
  routeLayer=L.layerGroup().addTo(map)
  line=L.polyline(r.points,{weight:6,color:'#1269dc',interactive:false}).addTo(routeLayer)
  for(const pos of [r.points[0],r.points.at(-1)])L.circleMarker(pos,{radius:6,color:'white',fillColor:'#1269dc',fillOpacity:1,interactive:false}).addTo(routeLayer)
  const mins=Math.max(1,Math.round(r.seconds/60))
  info.textContent=(mins>=60?Math.floor(mins/60)+' h ':'')+(mins%60)+' min · '+distance(r.distance)+' · Offline'
  const box=el('div','');box.id='itinerary'
  el('small','Road match · '+distance(r.first)+' from start · '+distance(r.last)+' from destination',box)
  if(Math.max(r.first,r.last)>150)el('p','Route ends at a mapped road. Check the gap to your pin. ',box).className='warning'
  const detail=el('details','',box)
  el('summary','Route roads · '+r.steps.length,detail)
  for(const step of r.steps)el('p',step.road+' · '+distance(step.distance),detail)
  el('small','Planning estimate. Check road signs, closures and conditions.',box)
  button(box,'Show route','route',()=>fit(line.getBounds())).append('Show route')
  fit(line.getBounds())
 }catch(e){if(id===serial)info.textContent=e.message}
}
function mapTap({latlng}){
 const coords=[+latlng.lat.toFixed(5),+latlng.lng.toFixed(5)]
 if(settingOrigin){changeOrigin(coords);notify('Start pin set');return}
 const actions=document.createElement('div')
 const popup=L.popup({autoPan:false,closeButton:false,offset:[0,6]}).setLatLng(latlng).setContent(actions)
 button(actions,'Drop pin','map-pin',()=>{map.closePopup();select(['Dropped pin',...coords],false)}).append('Drop pin')
 button(actions,'Start here','flag',()=>{map.closePopup();changeOrigin(coords);notify('Start pin set')}).append('Start here')
 popup.openOn(map)
}
map.on('click',mapTap)
let drawn,frame=0,failedTiles=0
function offlineBase(){return !navigator.onLine||failedTiles>=3}
map.eachLayer(layer=>{
 if(!(layer instanceof L.TileLayer))return
 layer.on('tileerror',()=>{if(++failedTiles===3){offlineOverview();drawRoads()}})
 layer.on('tileload',()=>{if(failedTiles>=3&&navigator.onLine){failedTiles=0;resumeTiles();drawRoads()}})
})
window.addEventListener('online',()=>{failedTiles=0})
async function drawRoads(){
 const id=++frame
 if(!offlineBase()||map.getZoom()<10){drawn?.remove();return}
 const b=map.getBounds().pad(.2),z=map.getZoom()
 try{
  const data=await runRoads({bounds:[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()],zoom:z})
  if(id!==frame)return
  const size=map.getSize(),canvas=document.createElement('canvas')
  canvas.width=size.x;canvas.height=size.y
  const ctx=canvas.getContext('2d')
  for(const major of [false,true]){
   ctx.beginPath()
   for(let i=0;i<data.length;i+=5){
    if((data[i+4]>=55)!==major)continue
    const a=map.latLngToContainerPoint([data[i]/1e5,data[i+1]/1e5]),b=map.latLngToContainerPoint([data[i+2]/1e5,data[i+3]/1e5])
    ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
   }
   ctx.strokeStyle=major?'#ba8550':'#82999a';ctx.lineWidth=major?2.5:1.2;ctx.stroke()
  }
  drawn?.remove()
  drawn=L.imageOverlay(canvas.toDataURL(),map.getBounds(),{pane:'tilePane',opacity:.8,zIndex:3}).addTo(map)
 }catch{notify('Offline roads not available yet')}
}
map.on('moveend',drawRoads)
window.addEventListener('offline',drawRoads)
window.addEventListener('online',drawRoads)
drawRoads()
