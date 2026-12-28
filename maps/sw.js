const shell=['./','./index.html','./style.css','./app.js','./leaflet.js','./leaflet.css','./sprite.svg','./papaparse.min.js','./fflate.js','./tracks.js','./atlas.zip','./credits.txt','./drive.js','./updates.js','./web-channel.js','./router.js','./roads.bin','./directory.js','./tracks.json','./dm.ttf','./ranges.svg']
const manifest={"./":"a6e91503c306a93ac4b3dd20e273119eb0f3a2f4ee7f7bd141ed4cd6daee6d91","./index.html":"a6e91503c306a93ac4b3dd20e273119eb0f3a2f4ee7f7bd141ed4cd6daee6d91","./style.css":"ad24e0bb0eea0028ebdf906313e4b80d161071319a08033c8545b63da5687437","./app.js":"1bd38cf622356141b0b2bdb46b5553c296d0586735334ba64df367c7298c94e4","./leaflet.js":"db49d009c841f5ca34a888c96511ae936fd9f5533e90d8b2c4d57596f4e5641a","./leaflet.css":"a7837102824184820dfa198d1ebcd109ff6d0ff9a2672a074b9a1b4d147d04c6","./sprite.svg":"8852b1e9f8b73ea426632bddc2fa369d0cc378f185a93b20df0f6b56965f5f92","./papaparse.min.js":"d2009fd09efaec312e3174c4b6c91ea9b6bf7896cab171de79794d535cb1910a","./fflate.js":"f1207c7b7730d0138d47f46498c8fcfbf55dcfd0a9c76aeafa3c9c1d8b0abc60","./tracks.js":"073bfd6d19068d93f25cbaf4493afca2231acf50829d617a9df864aceccab711","./atlas.zip":"b2f1abf084904b09f04f95c44f09109369749c0adfe0543d91fed60467152964","./credits.txt":"1610a7601de4e2ac4f82de7301e1f15d230a77e299002e23617d110d1fbae6ff","./drive.js":"e0bb35d4e25b0457f4845004a35e2468b50b68bd49cbd6baf8d25510e45638b4","./updates.js":"d0703d4884e335585ed30598e96a9ac6a4cbad76484ca59949015e2426510131","./web-channel.js":"a277a7ea3bbfbbbf3d252cab71cb8d371c547a5ef9ba5f22a6a37eb0528f8af9","./router.js":"f55856b4266b22cb61f07f4c55a47a38493cf442c0bcb5b3d9f27abca50cf09f","./roads.bin":"51a0b4b6b95e13f0d14996a0a7fda0acdc8dc98e143c2139bdda0663e5f52f55","./directory.js":"fa3e0241e6b7fc938808f020a8c3ad3c9abb8f7ed6a6378579ed70a014047b2e","./tracks.json":"089e2c82293fff564fd8cf480a8492e9f4d9c49addd717a37aecfbdaf7fa8b51","./dm.ttf":"8cd08d97e89c24d0aa92edd2f0f4c8ee6195eee9b7c9f154865a58b02f0c1c0d","./ranges.svg":"4bea0c6c2b2bd29d812e9445febab8ce7a2c5c8355759cc22ca3727c71230ff5"}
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
