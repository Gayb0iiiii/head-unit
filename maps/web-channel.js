// Pin the channel verifier independently of the feed.
const pin='c47d23ea5dd24c7d0a85c8d742d759d82c95fbb03badde8ee1d74d043662c0f0'
const bytes=new TextEncoder()
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')
const requireOK=x=>{if(!x) throw Error('WA channel refused')}
const hash=x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x)
function canonical(x) {
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']'
  if(x && typeof x==='object')
    return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'
  return JSON.stringify(x)
}

// floor is a trusted {sequence, digest} checkpoint, never supplied by the feed.
export async function verifyChannel(input,floor) {
  requireOK(input instanceof Uint8Array && input.length>0 && input.length<=65536)
  const raw=new Uint8Array(input)
  const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw)
  const envelope=JSON.parse(text)
  requireOK(Object.keys(envelope).join(',')==='signature,signed' && canonical(envelope)===text)
  const {signed:c,signature}=envelope
  requireOK(typeof signature==='string' && signature.length===88)
  const sig=Uint8Array.from(atob(signature),x=>x.charCodeAt(0))
  requireOK(sig.length===64 && btoa(String.fromCharCode(...sig))===signature)
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(pin.match(/../g),s=>parseInt(s,16)),
    'Ed25519',false,['verify'])
  requireOK(await crypto.subtle.verify('Ed25519',key,sig,bytes.encode(canonical(c))))
  requireOK(c.schema==='wa-regions-v1' && c.valhalla==='3.9.3' &&
    Number.isSafeInteger(c.sequence) && c.sequence>0 &&
    typeof c.osm==='string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(c.osm) &&
    new Date(c.osm).toISOString().slice(0,10)===c.osm &&
    c.sources && typeof c.sources==='object' && !Array.isArray(c.sources) && Object.keys(c.sources).length &&
    c.manifest_url==='https://github.com/Gayb0iiiii/wa-maps-data/releases/download/wa-'+c.sequence+'/manifest.json' &&
    hash(c.manifest_sha256) && Number.isSafeInteger(c.manifest_size) &&
    c.manifest_size>0 && c.manifest_size<=8388608)
  const digest=hex(await crypto.subtle.digest('SHA-256',raw))
  requireOK(floor && Number.isSafeInteger(floor.sequence) && floor.sequence>0 && hash(floor.digest) &&
    (c.sequence>floor.sequence || (c.sequence===floor.sequence && digest===floor.digest)))
  const result={sequence:c.sequence,digest,osm:c.osm}
  if(Object.hasOwn(c.sources,'tracks')){
    const t=c.sources.tracks,a=t?.archive
    requireOK(hash(a?.sha256) && Number.isSafeInteger(a.size) && a.size>0 && a.size<=48000000 &&
      typeof t.stale==='boolean')
    result.atlas=Object.freeze({sha256:a.sha256,size:a.size,stale:t.stale||c.sources.ga?.stale===true})
  }
  return Object.freeze(result)
}

// Public status only. Require both the current immutable GitHub release and
// the pinned signature. Never use this as installation or download consent.
const api='https://api.github.com/repos/Gayb0iiiii/wa-maps-data/releases/'
async function read(url,limit,accept,signal){
  const res=await fetch(url,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
    headers:{Accept:accept}})
  if(res.status===404 && url===api+'latest')return null
  requireOK(res.status===200 && Number(res.headers.get('content-length'))<=limit)
  const reader=res.body.getReader(), data=new Uint8Array(limit)
  let n=0
  try{
    while(true){
      const {done,value}=await reader.read()
      if(done)return n===limit?data:data.slice(0,n)
      requireOK(n+value.length<=limit)
      data.set(value,n)
      n+=value.length
    }
  }finally{await reader.cancel()}
}

export async function checkFeed(){
  const signal=AbortSignal.timeout(20000)
  const meta=await read(api+'latest',262144,'application/vnd.github+json',signal)
  if(!meta)return null
  const release=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(meta))
  const tag=/^wa-([1-9][0-9]{0,15})-channel$/.exec(release.tag_name)
  requireOK(tag && release.immutable===true && release.draft===false && release.prerelease===false)
  const assets=release.assets.filter(a=>a.name==='channel.json')
  const a=assets[0]
  requireOK(assets.length===1 && a.state==='uploaded' && Number.isSafeInteger(a.id) && a.id>0 &&
    Number.isSafeInteger(a.size) && a.size>0 && a.size<=65536 && /^sha256:[a-f0-9]{64}$/.test(a.digest))
  const raw=await read(api+'assets/'+a.id,a.size,'application/octet-stream',signal)
  requireOK(raw.length===a.size)
  const expected={sequence:Number(tag[1]),digest:a.digest.slice(7)}
  const result=await verifyChannel(raw,expected)
  requireOK(result.sequence===expected.sequence && result.digest===expected.digest)
  const key='westward.verified-channel.v1'
  return navigator.locks.request(key,async()=>{
    const previous=localStorage.getItem(key)
    if(previous!==null)await verifyChannel(raw,JSON.parse(previous))
    localStorage.setItem(key,JSON.stringify(result))
    return result
  })
}

// Accept only the data companion in the matching immutable database release.
// URLs are constructed locally. Never fetch code, graph tiles or arbitrary URLs.
export async function readAtlas(channel){
  const {sequence,atlas}=channel
  const tag='wa-'+sequence+'-database'
  const signal=AbortSignal.timeout(180000)
  const meta=await read(api+'tags/'+tag,262144,'application/vnd.github+json',signal)
  const release=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(meta))
  requireOK(release.tag_name===tag && release.immutable===true && release.draft===false && release.prerelease===true)
  const assets=release.assets.filter(a=>a.name==='atlas.zip')
  const a=assets[0]
  requireOK(assets.length===1 && a.state==='uploaded' && Number.isSafeInteger(a.id) && a.id>0 &&
    a.size===atlas.size && a.digest==='sha256:'+atlas.sha256)
  const data=await read(api+'assets/'+a.id,a.size,'application/octet-stream',signal)
  requireOK(data.length===a.size && hex(await crypto.subtle.digest('SHA-256',data))===atlas.sha256)
  return data
}

// A second tab may have verified a newer channel during the download.
export function commitAtlas(channel,install){
  const key='westward.verified-channel.v1'
  return navigator.locks.request(key,async()=>{
    requireOK(JSON.parse(localStorage.getItem(key))?.digest===channel.digest)
    await install()
  })
}
