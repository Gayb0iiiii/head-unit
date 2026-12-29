// Offline 4WD references. The legacy validation ZIP cache must never shadow this bundle.
const feed='Gayb0iiiii/wa-maps-data'
const bundle={sha256:'018f7e5e2839a791c0473bc04426df4186b9b3abe253e37f417b77e8136d6cae',groups:28065,osm:'2026-12-28'}
const trackKey=new URL('./stored-atlas.zip',location.href).href
const trackCache='westward-tracks-v2'
let atlasStatus='Checking 4WD atlas…',checking=false
async function storedAtlas(){
 try{
  const saved=await (await caches.open(trackCache)).match(trackKey)
  if(saved?.headers.get('X-OSM')>=bundle.osm)return saved
 }catch{}
 return null
}
async function atlasResponse(){
 return (await storedAtlas())||fetch('./atlas.zip')
}
async function updateAtlas(force=false){
 if(checking)return
 checking=true
 function show(text){atlasStatus=text;if($('#atlas-status'))$('#atlas-status').textContent=text}
 try{
  const saved=await storedAtlas()
  let hash=saved?.headers.get('X-SHA256')||bundle.sha256
  let count=Number(saved?.headers.get('X-Groups')||bundle.groups)
  let date=saved?.headers.get('X-OSM')||bundle.osm
  const active=()=> '4WD atlas · '+count.toLocaleString()+' groups · OSM '+date
  if(!navigator.onLine){show(active()+' · Offline');return}
  const last=Number(localStorage.atlasCheckedV2||0)
  if(force||!last||last>Date.now()||Date.now()-last>=86400000||localStorage.atlasHash!==hash){
   show(active()+' · Checking WA feed…')
   const {checkFeed,readAtlas,commitAtlas}=await import('./web-channel.js')
   const release=await checkFeed()
   if(release?.atlas){
    if(release.osm<date||release.sequence<Number(saved?.headers.get('X-Sequence')||0))throw Error('Older atlas')
    if(release.atlas.sha256!==hash){
     show(active()+' · Downloading update…')
     const {groups:next,bytes}=await unpackAtlas(await readAtlas(release),true)
     await commitAtlas(release,async()=>{
      const cache=await caches.open(trackCache)
      await cache.put(trackKey,new Response(bytes,{headers:{
       'X-SHA256':release.atlas.sha256,'X-Sequence':String(release.sequence),'X-OSM':release.osm,'X-Groups':String(next)
      }}))
     })
     archive=null
     count=next;hash=release.atlas.sha256;date=release.osm
     notify('4WD atlas updated · Reopen tracks to see changes')
    }
   }
   localStorage.atlasCheckedV2=Date.now();localStorage.atlasHash=hash
   localStorage.atlasNote=release?.atlas?(release.atlas.stale?' · Some sources cached':''):' · No signed atlas available'
  }
  show(active()+' · Checked '+new Date(Number(localStorage.atlasCheckedV2)).toLocaleDateString()+(localStorage.atlasNote||''))
 }catch{show('4WD update unavailable · Keeping installed atlas')}
 finally{checking=false}
}
async function roadStatus(){
 const text=$('#road-status')
 if(!text)return
 if(window.westwardHost){text.textContent='WA road network · Bundled on device';return}
 try{
  const controller=navigator.serviceWorker.controller
  if(!controller){text.textContent='Preparing offline roads · Keep this page open while online';return}
  const channel=new MessageChannel()
  const version=await new Promise(resolve=>{
   const timer=setTimeout(()=>resolve(null),2000)
   channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)}
   controller.postMessage('offline-version',[channel.port2])
  })
  if(!version){text.textContent='Waiting for update · Reload when online';return}
  const cache=await caches.open(version)
  const ready=(await Promise.all(['roads.bin','router.js','atlas.zip','atlas-worker.js','atlas-format.js','tracks.json','directory.js','drive.js','index.html'].map(key=>cache.match('./'+key)))).every(Boolean)
  text.textContent=ready?'WA roads and tracks saved for offline use':'Preparing offline roads · Keep this page open while online'
 }catch{text.textContent='Browser storage unavailable'}
}
window.addEventListener('online',()=>updateAtlas())
window.addEventListener('focus',()=>updateAtlas())
setInterval(()=>updateAtlas(),3600000)
navigator.serviceWorker?.ready.then(roadStatus)
navigator.serviceWorker?.addEventListener('controllerchange',roadStatus)
