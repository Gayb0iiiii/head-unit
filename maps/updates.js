// The upstream regional installer is not a browser feed. Read only its public,
// data-only starter archive and never execute anything from that repository.
const feed='Gayb0iiiii/wa-maps-data', branch='validation/starter-atlas-20261213'
const bundle='c7108858a8ec6c7593a5671b946f87633d43abe5'
const trackKey=new URL('./stored-atlas.zip',location.href).href
let atlasStatus='Checking 4WD atlas…',checking=false
async function storedAtlas(){
 try{return await (await caches.open('westward-tracks')).match(trackKey)}catch{return null}
}
async function atlasResponse(){
 return (await storedAtlas())||fetch('./atlas.zip')
}
function validatePack(bytes){
 let size=0
 const files=fflate.unzipSync(bytes,{filter:f=>{
  size+=f.originalSize
  if(size>64000000||!/^(index|overview|\d{1,2}-\d{3})\.json$/.test(f.name))throw Error('Invalid atlas archive')
  return true
 }})
 const index=decodeJSON(files['index.json']),overview=decodeJSON(files['overview.json'])
 if(!Array.isArray(overview.roads)||!Array.isArray(overview.places)||!index.groups?.length)throw Error('Missing atlas index')
 const groups=new Set()
 for(const g of index.groups){
  if(typeof g.id!=='string'||groups.has(g.id)||typeof g.n!=='string'||![g.a,g.area,g.sources,g.files].every(x=>Array.isArray(x)&&x.every(s=>typeof s==='string'))||!g.files.every(f=>files[f+'.json']))throw Error('Bad track entry')
  groups.add(g.id)
 }
 for(const key of Object.keys(index.tiles)){
  for(const row of decodeJSON(files[key+'.json'])){
   if(!groups.has(row[0])||typeof row[5]!=='string'||!row[5].length||row[5].length>2000000)throw Error('Bad section')
   const points=decodeLine(row[5])
   if(!points.length||points.some(([a,b])=>!(a>=-37&&a<=-12&&b>=110&&b<=131)))throw Error('Invalid WA coordinates')
  }
 }
 return index.groups.length
}
async function updateAtlas(force=false){
 if(checking)return
 checking=true
 function show(text){atlasStatus=text;if($('#atlas-status'))$('#atlas-status').textContent=text}
 try{
  let saved=await storedAtlas(),sha=saved?.headers.get('X-Blob')||bundle
  const active=()=> '4WD atlas · '+Number(saved?.headers.get('X-Groups')||4363).toLocaleString()+' groups · Git '+sha.slice(0,7)
  if(!navigator.onLine){show(active()+' · Offline');return}
  const last=Number(localStorage.atlasChecked||0)
  if(force||!last||Date.now()-last>=86400000||(!saved&&localStorage.atlasBlob!==bundle)){
   show(active()+' · Checking GitHub…')
   const api='https://api.github.com/repos/'+feed
   const get=async url=>{
    const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(45000)})
    if(!response.ok)throw Error('GitHub unavailable')
    return response
   }
   const revision=(await (await get(api+'/commits/'+branch)).json()).sha
   if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Invalid revision')
   const path='validation-starter/starter-atlas.zip'
   const meta=await (await get(api+'/contents/'+path+'?ref='+revision)).json()
   if(!/^[a-f0-9]{40}$/.test(meta.sha)||!Number.isSafeInteger(meta.size)||meta.size<1||meta.size>24000000)throw Error('Unexpected blob')
   if(meta.sha!==sha){
    show(active()+' · Downloading update…')
    const bytes=new Uint8Array(await (await get('https://raw.githubusercontent.com/'+feed+'/'+revision+'/'+path)).arrayBuffer())
    if(bytes.length!==meta.size)throw Error('Incomplete data')
    const blob=await new Blob(['blob '+bytes.length+'\0',bytes]).arrayBuffer()
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',blob)),v=>v.toString(16).padStart(2,'0')).join('')
    if(hash!==meta.sha)throw Error('Git object mismatch')
    const count=validatePack(bytes)
    const cache=await caches.open('westward-tracks')
    await cache.put(trackKey,new Response(bytes,{headers:{'X-Blob':hash,'X-Groups':String(count)}}))
    saved=await cache.match(trackKey);sha=hash;archive=null
    notify('4WD atlas updated · Reopen tracks to see changes')
   }
   localStorage.atlasChecked=Date.now();localStorage.atlasBlob=sha
  }
  show(active()+' · Checked '+new Date(Number(localStorage.atlasChecked)).toLocaleDateString())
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
  const ready=(await Promise.all(['roads.bin','router.js','atlas.zip','tracks.json','directory.js','drive.js','index.html'].map(key=>cache.match('./'+key)))).every(Boolean)
  text.textContent=ready?'WA roads and tracks saved for offline use':'Preparing offline roads · Keep this page open while online'
 }catch{text.textContent='Browser storage unavailable'}
}
window.addEventListener('online',()=>updateAtlas())
window.addEventListener('focus',()=>updateAtlas())
setInterval(()=>updateAtlas(),3600000)
navigator.serviceWorker?.ready.then(roadStatus)
navigator.serviceWorker?.addEventListener('controllerchange',roadStatus)
