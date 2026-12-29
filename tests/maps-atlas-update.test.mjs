import assert from 'node:assert/strict'
import {createHash,generateKeyPairSync,sign} from 'node:crypto'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const asset=name=>readFileSync(new URL('../maps/'+name,import.meta.url))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const fixtureKey=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('hex')
const pin='c47d23ea5dd24c7d0a85c8d742d759d82c95fbb03badde8ee1d74d043662c0f0'
const api='https://api.github.com/repos/Gayb0iiiii/wa-maps-data/releases/'
function fixture(){
 const cache=new Map(),requests=[],replies=new Map(),messages=[]
 const context=vm.createContext({
  AbortSignal,Uint8Array,TextEncoder,TextDecoder,Response,URL,crypto,atob,btoa,setInterval(){},
  location:{href:'https://localhost/maps/'},window:{addEventListener(){}},
  navigator:{onLine:true,locks:{request:(_,fn)=>fn()}},$:()=>null,notify:m=>messages.push(m),
  localStorage:{getItem(k){return this[k]??null},setItem(k,v){this[k]=v}},
  caches:{open:async name=>{
   assert.equal(name,'westward-tracks-v2')
   return {match:k=>cache.get(k)?.clone(),put:async(k,r)=>cache.set(k,r)}
  }},
  fetch:async(url,options)=>{
   requests.push(url)
   if(url==='./atlas.zip')return new Response(asset('atlas.zip'))
   assert.equal(options.credentials,'omit')
   assert.ok(url.startsWith(api))
   const reply=replies.get(url.slice(api.length))
   return reply?new Response(reply):new Response(null,{status:404})
  }
 })
 const run=script=>vm.runInContext(script,context)
 run(asset('fflate.js').toString())
 run(asset('atlas-format.js').toString())
 run(asset('tracks.js').toString().split('function trackRow(')[0])
 const source=asset('web-channel.js').toString()
 assert.ok(source.includes(pin))
 run('globalThis.verifier=(()=>{'+source.replace(pin,fixtureKey).replaceAll('export ','')+';return {checkFeed,readAtlas,commitAtlas}})()')
 run(asset('updates.js').toString().replace("import('./web-channel.js')",'Promise.resolve(verifier)'))
 function release(n,data,patch={}){
  const signed={manifest_sha256:'b'.repeat(64),manifest_size:120,
   manifest_url:'https://github.com/Gayb0iiiii/wa-maps-data/releases/download/wa-'+n+'/manifest.json',
   osm:'2026-12-30',schema:'wa-regions-v1',sequence:n,
   sources:{tracks:{archive:{sha256:hash(data),size:data.length},stale:false}},valhalla:'3.9.3',...patch}
  const signature=sign(null,Buffer.from(JSON.stringify(signed)),privateKey).toString('base64')
  const channel=Buffer.from(JSON.stringify({signature,signed}))
  for(const [name,body,id,kind] of [['channel.json',channel,10,'channel'],['atlas.zip',data,12,'database']]){
   const tag_name='wa-'+n+'-'+kind,prerelease=id===12
   const a={name,id,state:'uploaded',size:body.length,digest:'sha256:'+hash(body)}
   replies.set(prerelease?'tags/'+tag_name:'latest',JSON.stringify({tag_name,prerelease,immutable:true,draft:false,assets:[a]}))
   replies.set('assets/'+id,body)
  }
 }
 return {context,run,release,replies,requests,messages,cache}
}

test('offline bundle matches declared digest and passes the same full validation as a release',async()=>{
 const {run,context,requests}=fixture()
 const bytes=asset('atlas.zip')
 assert.equal(hash(bytes),run('bundle.sha256'))
 assert.equal(context.validatePack(bytes),run('bundle.groups'))
 context.navigator.onLine=false
 await context.updateAtlas()
 assert.deepEqual(requests,[])
 assert.match(run('atlasStatus'),/Offline/)
})

test('only authenticated, newer, valid flat atlases replace the offline copy',async()=>{
 const {run,context:c,release,replies,requests,cache,messages}=fixture()
 const pack=run(`fflate.zipSync({
  'index.json':fflate.strToU8(JSON.stringify({collectionVersion:1,osmGroups:{},tiles:{'32-115':[]},
   groups:[{id:'a',n:'Example Track',a:[],area:[],files:['32-115'],sources:['NR'],
     mapped:{at:[-32,115],id:'rds111111111111',source:'NR',kind:'track'}}]})),
  'overview.json':fflate.strToU8('{"places":[],"roads":[]}'),
  '32-115.json':fflate.strToU8(JSON.stringify([['a','NR','rds111111111111','track',0,'~~b\`|@_k\`jzE@A']]))
 })`)
 await c.updateAtlas()
 assert.match(run('atlasStatus'),/No signed atlas/)
 release(1,pack)
 await c.updateAtlas(true)
 assert.equal(cache.size,1,run('atlasStatus'))
 assert.equal((await c.atlas()).index.groups[0].n,'Example Track')
 assert.equal(messages.length,1)
 const current=[...cache.values()][0]
 const installed=await c.atlas()
 const last=requests.length
 await c.updateAtlas()
 assert.equal(requests.length,last)
 release(2,pack)
 await c.updateAtlas(true)
 assert.deepEqual(requests.slice(last),[api+'latest',api+'assets/10'])
 release(1,pack)
 await c.updateAtlas(true)
 assert.match(run('atlasStatus'),/unavailable/)
 release(3,pack,{osm:'2026-12-27'})
 await c.updateAtlas(true)
 assert.match(run('atlasStatus'),/unavailable/)
 for(const [i,fault] of ['tamper','mutable','bad zip','bad signature'].entries()){
  release(4+i,Buffer.from('invalid'))
  if(fault==='tamper')replies.set('assets/12','changed')
  if(fault==='mutable'){
   const k='tags/wa-5-database'
   replies.set(k,replies.get(k).replace('"immutable":true','"immutable":false'))
  }
  if(fault==='bad signature')replies.set('assets/10',replies.get('assets/10').toString().replace('12-30','12-31'))
  await c.updateAtlas(true)
  assert.match(run('atlasStatus'),/unavailable/,fault)
  assert.equal([...cache.values()][0],current)
  assert.equal(await c.atlas(),installed)
 }
 release(8,pack)
 const earlier=await c.verifier.checkFeed()
 release(9,pack)
 await c.verifier.checkFeed()
 await assert.rejects(c.verifier.commitAtlas(earlier,()=>assert.fail('racing update')))
})
