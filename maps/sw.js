const shell=['./','./index.html','./style.css','./app.js','./leaflet.js','./leaflet.css','./sprite.svg','./papaparse.min.js','./fflate.js','./tracks.js','./atlas.zip','./credits.txt','./drive.js','./updates.js','./router.js','./roads.bin']
const manifest={"./":"17c69c01a70ed8cbfc9925618387aa836c0749dc498429cffd295321f8057ae8","./index.html":"17c69c01a70ed8cbfc9925618387aa836c0749dc498429cffd295321f8057ae8","./style.css":"d1022426b85afbf2e2321aa0d0037e71954af122b43956f6d996b311402b8c10","./app.js":"3f178e51ddca684be63d8340c9500765821d61b38360b530ed5e853a8937e3fb","./leaflet.js":"db49d009c841f5ca34a888c96511ae936fd9f5533e90d8b2c4d57596f4e5641a","./leaflet.css":"a7837102824184820dfa198d1ebcd109ff6d0ff9a2672a074b9a1b4d147d04c6","./sprite.svg":"8852b1e9f8b73ea426632bddc2fa369d0cc378f185a93b20df0f6b56965f5f92","./papaparse.min.js":"d2009fd09efaec312e3174c4b6c91ea9b6bf7896cab171de79794d535cb1910a","./fflate.js":"f1207c7b7730d0138d47f46498c8fcfbf55dcfd0a9c76aeafa3c9c1d8b0abc60","./tracks.js":"f9edc9359d33d914228bc507d100c0ff0721639786fc49d68f7b564ee834751c","./atlas.zip":"b2f1abf084904b09f04f95c44f09109369749c0adfe0543d91fed60467152964","./credits.txt":"1066315c6627b49ed86509e1509371549f315c656fda23d60b485eab2ec360e2","./drive.js":"e0bb35d4e25b0457f4845004a35e2468b50b68bd49cbd6baf8d25510e45638b4","./updates.js":"0c7dfd0470595e3860f7f4035a7f91d58ad82b4515a0c1717423f46c51026d48","./router.js":"f55856b4266b22cb61f07f4c55a47a38493cf442c0bcb5b3d9f27abca50cf09f","./roads.bin":"51a0b4b6b95e13f0d14996a0a7fda0acdc8dc98e143c2139bdda0663e5f52f55"}
const version='west-ui-'+Object.values(manifest).map(h=>h.slice(0,6)).join('')
async function prepare(){
 const cache=await caches.open(version)
 await Promise.all(shell.map(async path=>{
  for(let retry=0;retry<5;retry++){
   try{
    const response=await fetch(path,{cache:'no-store'})
    if(!response.ok)throw Error('Download failed')
    const data=await response.clone().arrayBuffer()
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('')
    if(hash!==manifest[path])throw Error('Inconsistent offline release')
    await cache.put(path,response)
    return
   }catch(e){
    if(retry===4)throw e
    await new Promise(resolve=>setTimeout(resolve,1000*2**retry))
   }
  }
 }))
 await self.skipWaiting()
}
self.oninstall=e=>e.waitUntil(prepare())
self.onactivate=e=>e.waitUntil((async()=>{
 await self.clients.claim()
 for(const key of await caches.keys())if((key==='west-ui'||key.startsWith('west-ui-'))&&key!==version)await caches.delete(key)
})())
self.onmessage=e=>{if(e.data==='offline-version')e.ports[0]?.postMessage(version)}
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
