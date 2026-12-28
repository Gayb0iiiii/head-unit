const version='west-ui-wa3'
const shell=['./','./index.html','./style.css','./app.js','./leaflet.js','./leaflet.css','./sprite.svg','./papaparse.min.js','./fflate.js','./tracks.js','./atlas.zip','./credits.txt','./drive.js','./updates.js','./router.js','./roads.bin']
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{
 const req=e.request,url=new URL(req.url)
 if(req.method!=='GET')return
 const local=url.origin===location.origin&&shell.find(path=>new URL(path,self.registration.scope).pathname===url.pathname)
 if(local){
  e.respondWith(caches.open(version).then(async cache=>(await cache.match(local))||fetch(req)))
  return
 }
 if(url.hostname!=='tile.openstreetmap.org')return
 e.respondWith((async()=>{
  const cache=await caches.open('west-map')
  const hit=await cache.match(req)
  if(hit&&Date.now()-Date.parse(hit.headers.get('date'))<604800000)return hit
  try{
   const res=await fetch(req)
   if(!res.ok)return hit||res
   try{
    await cache.put(req,res.clone())
    const keys=await cache.keys()
    for(const k of keys.slice(0,Math.max(0,keys.length-600)))await cache.delete(k)
   }catch{}
   return res
  }catch{return hit||Response.error()}
 })())
}
