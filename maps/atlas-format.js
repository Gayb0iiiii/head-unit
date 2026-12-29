const decodeJSON=buf=>JSON.parse(fflate.strFromU8(buf))
function decodeLine(text){
 if(typeof text!=='string'||!text.length||text.length>2000000)throw Error('Invalid polyline length')
 let offset=0,lat=0,lng=0
 function delta(){
  // Even a 360° delta at precision 6 fits in six five-bit groups.
  let bits=0
  for(let shift=0;shift<30;shift+=5){
   if(offset>=text.length)throw Error('Truncated polyline')
   const c=text.charCodeAt(offset++)-63
   if(c<0||c>63)throw Error('Invalid polyline character')
   bits|=(c&31)<<shift
   if(c<32)return (bits&1)?~(bits>>1):bits>>1
  }
  throw Error('Oversized polyline delta')
 }
 const points=[]
 while(offset<text.length){lat+=delta();lng+=delta();points.push([lat/1e6,lng/1e6])}
 return points
}
function validatePack(bytes){
 let size=0
 const names=new Set()
 const files=fflate.unzipSync(bytes,{filter:f=>{
  size+=f.originalSize
  if(size>112000000||names.has(f.name)||!/^(index|overview|[0-9]{1,2}-[0-9]{3})[.]json$/.test(f.name))throw Error('Invalid atlas archive')
  names.add(f.name)
  return true
 }})
 const index=decodeJSON(files['index.json']),overview=decodeJSON(files['overview.json'])
 if(index.collectionVersion!==1||!Array.isArray(overview.roads)||!Array.isArray(overview.places)||
    !index.groups?.length||!index.osmGroups||Object.keys(index.tiles).length+2!==names.size)throw Error('Missing atlas index')
 const groups=new Map(),ways=new Map(),anchors=new Set()
 for(const g of index.groups){
  if(typeof g.id!=='string'||groups.has(g.id)||typeof g.n!=='string'||![g.a,g.area,g.sources,g.files].every(x=>Array.isArray(x)&&x.every(s=>typeof s==='string'))||!g.files.every(f=>files[f+'.json']))throw Error('Bad track entry')
  groups.set(g.id,g)
  const m=g.mapped
  if(m){
   if(!['4wd','track','possible','route'].includes(m.kind)||!g.sources.includes(m.source)||
      typeof m.id!=='string'||!Array.isArray(m.at)||m.at.length!==2||!m.at.every(Number.isFinite)||
      m.at[0]<-37||m.at[0]>-12||m.at[1]<110||m.at[1]>131)throw Error('Invalid mapped section')
   anchors.add(g.id)
  }
 }
 for(const key of Object.keys(index.tiles)){
  for(const [id,source,uid,info,flags,line] of decodeJSON(files[key+'.json'])){
   const g=groups.get(id)
   if(!g?.files.includes(key)||!g.sources.includes(source)||typeof uid!=='string'||typeof info!=='string'||
      !Number.isInteger(flags)||flags<0||flags>3||typeof line!=='string'||!line.length||line.length>2000000)throw Error('Bad section')
   const points=decodeLine(line)
   if(points.length<2||points.some(([a,b])=>!(a>=-37&&a<=-12&&b>=110&&b<=131)))throw Error('Invalid WA coordinates')
   if(g.mapped?.source===source&&g.mapped.id===uid)anchors.delete(id)
   if(source==='OSM'&&!g.u)ways.set(uid,id)
  }
 }
 if(anchors.size||ways.size!==Object.keys(index.osmGroups).length||
    [...ways].some(([uid,id])=>index.osmGroups[uid]!==id))throw Error('Inconsistent mapped references')
 return groups.size
}
function unpackAtlas(bytes,verify=false){
 if(typeof Worker==='undefined')return verify?{groups:validatePack(bytes),bytes}:{files:fflate.unzipSync(bytes)}
 return new Promise((resolve,reject)=>{
  const worker=new Worker('./atlas-worker.js')
  function fail(){finish();reject(Error('Cannot open atlas'))}
  const timer=setTimeout(fail,120000)
  function finish(){clearTimeout(timer);worker.terminate()}
  worker.onerror=fail
  worker.onmessageerror=fail
  worker.onmessage=({data})=>{
   if(data.error){fail();return}
   finish();resolve(data)
  }
  worker.postMessage({bytes,verify},[bytes.buffer])
 })
}
