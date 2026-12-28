const shell=['./','./index.html','./style.css','./app.js','./leaflet.js','./leaflet.css','./sprite.svg','./papaparse.min.js','./fflate.js','./tracks.js','./atlas.zip','./credits.txt']
self.oninstall=e=>e.waitUntil(caches.open('west-ui').then(c=>c.addAll(shell)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{
 const req=e.request,url=new URL(req.url)
 const local=url.origin===location.origin&&shell.some(path=>new URL(path,self.registration.scope).href===url.href)
 const tile=url.hostname==='tile.openstreetmap.org',route=url.hostname==='router.project-osrm.org'
 if(!local&&!tile&&!route)return
 e.respondWith((async()=>{
 const cache=await caches.open(local?'west-ui':tile?'west-map':'west-drive')
 const hit=await cache.match(req)
 if(hit&&tile&&Date.now()-Date.parse(hit.headers.get('date'))<604800000)return hit
 try{
 const res=await fetch(req)
 if(!res.ok)return hit||res
 try{
 await cache.put(req,res.clone())
 if(!local){const keys=await cache.keys();for(const k of keys.slice(0,Math.max(0,keys.length-(tile?600:20))))await cache.delete(k)}
 }catch{}
 return res
 }catch{return hit||Response.error()}
 })())
}
