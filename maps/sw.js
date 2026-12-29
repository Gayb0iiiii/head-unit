const shell=['./','./index.html','./style.css','./app.js','./leaflet.js','./leaflet.css','./sprite.svg','./papaparse.min.js','./fflate.js','./atlas-format.js','./atlas-worker.js','./tracks.js','./atlas.zip','./credits.txt','./drive.js','./updates.js','./web-channel.js','./router.js','./roads.bin','./directory.js','./tracks.json','./dm.ttf','./ranges.svg']
const manifest={"./":"f243f03ac5deb5498f982974406babdd42cdae81a32883525eefa7f35f00ac59","./index.html":"f243f03ac5deb5498f982974406babdd42cdae81a32883525eefa7f35f00ac59","./style.css":"ad24e0bb0eea0028ebdf906313e4b80d161071319a08033c8545b63da5687437","./app.js":"35458f52471c4edfa8be4e21f97dd1823fc77d60e07ec8f67c65e7dd4cca3015","./leaflet.js":"db49d009c841f5ca34a888c96511ae936fd9f5533e90d8b2c4d57596f4e5641a","./leaflet.css":"a7837102824184820dfa198d1ebcd109ff6d0ff9a2672a074b9a1b4d147d04c6","./sprite.svg":"8852b1e9f8b73ea426632bddc2fa369d0cc378f185a93b20df0f6b56965f5f92","./papaparse.min.js":"d2009fd09efaec312e3174c4b6c91ea9b6bf7896cab171de79794d535cb1910a","./fflate.js":"f1207c7b7730d0138d47f46498c8fcfbf55dcfd0a9c76aeafa3c9c1d8b0abc60","./atlas-format.js":"fa0468474168b7fa90e176a71ea488b5033b7b7f504881b79ae6be1604fe6add","./atlas-worker.js":"100109e18139eb22a4208c8f77132dbff60e3a99a4d9e561e7abdc98a50897a4","./tracks.js":"016b47f487b094a37d3ca50e26da128109399edf59354dda84180352b5eea107","./atlas.zip":"018f7e5e2839a791c0473bc04426df4186b9b3abe253e37f417b77e8136d6cae","./credits.txt":"bc1c5a8c9d2bdbc15036b282c47c3b2a6c4185c9f82d3bcf345e8bfd67a66c82","./drive.js":"e0bb35d4e25b0457f4845004a35e2468b50b68bd49cbd6baf8d25510e45638b4","./updates.js":"394d47ed7a5dcf7217a16d9ed67128ac18b1e3231eff4e38a231abb6ab072398","./web-channel.js":"42424e1dcc348c42ca039216b914cb8c73f1d24db80f2659ea970d1f9cb877b6","./router.js":"f55856b4266b22cb61f07f4c55a47a38493cf442c0bcb5b3d9f27abca50cf09f","./roads.bin":"51a0b4b6b95e13f0d14996a0a7fda0acdc8dc98e143c2139bdda0663e5f52f55","./directory.js":"708b195b1a9a1cbe57be9938788e2fb9ebf54530e2afa210a6a99477139aa187","./tracks.json":"089e2c82293fff564fd8cf480a8492e9f4d9c49addd717a37aecfbdaf7fa8b51","./dm.ttf":"8cd08d97e89c24d0aa92edd2f0f4c8ee6195eee9b7c9f154865a58b02f0c1c0d","./ranges.svg":"4bea0c6c2b2bd29d812e9445febab8ce7a2c5c8355759cc22ca3727c71230ff5"}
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
