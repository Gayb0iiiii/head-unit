// Dedicated worker. Each road segment is directed. OSM via-node rules depend
// on the incoming way, so those junctions retain more than one search state.
let ready
async function load(){
 const response=await fetch('./roads.bin')
 if(!response.ok)throw Error('WA road download unavailable')
 const raw=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const [version,n,m,w,size]=new Uint32Array(raw,0,5)
 if(version!==1)throw Error('Unsupported road data')
 const bytes=new Uint8Array(raw)
 const [names,turns]=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+size)))
 let pos=20+size
 function read(){
  let a=0,s=0,b
  do{b=bytes[pos++];a|=(b&127)<<s;s+=7}while(b&128)
  return a
 }
 function delta(){const v=read();return (v>>>1)^-(v&1)}
 const lat=new Int32Array(n),lon=new Int32Array(n),head=new Int32Array(n).fill(-1)
 const next=new Int32Array(m),to=new Int32Array(m),way=new Int32Array(m)
 const speed=new Uint8Array(w),name=new Int32Array(w)
 let nodes=0,edges=0,y=0,x=0
 function add(i,j,k){to[edges]=j;way[edges]=k;next[edges]=head[i];head[i]=edges++}
 for(let k=0;k<w;k++){
  name[k]=read();const flags=read(),length=read();speed[k]=flags>>1
  let prev
  for(let t=0;t<length;t++){
   let id=read()-1
   if(id<0){id=nodes++;lat[id]=y+=delta();lon[id]=x+=delta()}
   if(t){add(prev,id,k);if(!(flags&1))add(id,prev,k)}
   prev=id
  }
 }
 if(nodes!==n||edges!==m||pos!==bytes.length)throw Error('Incomplete road data')
 const rules=new Map(),extra=new Map()
 let states=n
 for(const [a,v,b,only,u] of turns){
  if(!rules.has(v))rules.set(v,[])
  rules.get(v).push({a,b,only,u})
 }
 for(let i=0;i<m;i++)if(rules.has(to[i]))extra.set(i,states++)
 // Identify roads reachable both to and from central Perth. This avoids
 // snapping to disconnected car parks without eliminating island routes.
 let root=0,nearest=Infinity
 for(let i=0;i<n;i++){
  const d=(lat[i]+3195230)**2+(lon[i]-11586130)**2
  if(d<nearest){nearest=d;root=i}
 }
 function reach(head,to,next){
  const visited=new Uint8Array(n),queue=new Int32Array(n)
  queue[0]=root;visited[root]=1
  for(let i=0,end=1;i<end;i++){
   for(let e=head[queue[i]];e!==-1;e=next[e]){
    const v=to[e]
    if(!visited[v]){visited[v]=1;queue[end++]=v}
   }
  }
  return visited
 }
 const revHead=new Int32Array(n).fill(-1),revNext=new Int32Array(m),revTo=new Int32Array(m)
 for(let i=0;i<n;i++)for(let e=head[i];e!==-1;e=next[e]){
  revNext[e]=revHead[to[e]];revHead[to[e]]=e;revTo[e]=i
 }
 const main=reach(head,to,next),back=reach(revHead,revTo,revNext)
 for(let i=0;i<n;i++)main[i]&=back[i]
 return {n,lat,lon,head,next,to,way,speed,name,names,states,rules,extra,main}
}
const metres=1.11195
const cos=a=>Math.cos(a*Math.PI/18000000)
function route(g,from,dest){
 const {n,lat,lon,head,next,to,way,speed,name,names,states,rules,extra}=g
 const point=i=>[lat[i]/1e5,lon[i]/1e5]
 function snap(p){
  const y=p[0]*1e5,x=p[1]*1e5,c=cos(y)
  let best=Infinity,v,road=Infinity,r
  for(let i=0;i<n;i++){
   const dy=lat[i]-y
   if(dy*dy>=road)continue
   const dx=(lon[i]-x)*c,d=dy*dy+dx*dx
   if(d<best){v=i;best=d}
   if(g.main[i]&&d<road){r=i;road=d}
  }
  if(Math.sqrt(road)<Math.sqrt(best)+250){v=r;best=road}
  const gap=Math.sqrt(best)*metres
  if(gap>1500)throw Error('No mapped car road within 1.5 km. Choose a point closer to a road.')
  return [v,Math.round(gap)]
 }
 const [a,first]=snap(from),[b,last]=snap(dest)
 if(a===b)throw Error('Both pins match the same road point. Choose points farther apart.')
 const cost=new Float64Array(states).fill(Infinity),prev=new Int32Array(states),incoming=new Int32Array(states)
 const vertex=s=>s<n?s:to[incoming[s]]
 const length=(i,j)=>Math.hypot(lat[i]-lat[j],(lon[i]-lon[j])*cos((lat[i]+lat[j])/2))*metres
 const heap=[]
 function push(s,v,t){
  const score=t+length(v,b)*3.6/110
  let i=heap.length
  while(i&&heap[(i-1)>>1].score>score){heap[i]=heap[(i-1)>>1];i=(i-1)>>1}
  heap[i]={s,t,score}
 }
 function pop(){
  const first=heap[0],tail=heap.pop()
  if(heap.length){
   let i=0
   while(i*2+1<heap.length){
    let j=i*2+1
    if(j+1<heap.length&&heap[j+1].score<heap[j].score)j++
    if(heap[j].score>=tail.score)break
    heap[i]=heap[j];i=j
   }
   heap[i]=tail
  }
  return first
 }
 cost[a]=0;incoming[a]=-1;push(a,a,0)
 while(heap.length){
  const {s,t}=pop()
  if(t!==cost[s])continue
  const v=vertex(s)
  if(v===b){
   let distance=0,steps=[],points=[point(v)]
   for(let k=s;k!==a;k=prev[k]){
    const i=vertex(prev[k]),j=vertex(k),d=length(i,j),road=names[name[way[incoming[k]]]]||'Unnamed road'
    distance+=d;points.push(point(i))
    if(steps.at(-1)?.road===road)steps.at(-1).distance+=d
    else steps.push({road,distance:d})
   }
   return {points:points.reverse(),steps:steps.reverse(),distance,seconds:t,first,last}
  }
  const inWay=way[incoming[s]],restrictions=rules.get(v)
  for(let e=head[v];e!==-1;e=next[e]){
   const j=to[e],k=way[e]
   if(restrictions?.some(r=>r.a===inWay&&(r.only?k!==r.b:k===r.b&&(!r.u||vertex(prev[s])===j))))continue
   const target=extra.get(e)??j
   const time=t+length(v,j)*3.6/speed[k]+(inWay!=null&&name[k]!==name[inWay]?4:0)
   if(time>=cost[target])continue
   cost[target]=time;prev[target]=s;incoming[target]=e;push(target,j,time)
  }
 }
 throw Error('No connected car route found. Move a pin to a nearby public road.')
}
function streets(g,[south,west,north,east],zoom){
 const lines=[]
 for(let i=0;i<g.n;i++){
  if(g.lat[i]<south*1e5||g.lat[i]>north*1e5||g.lon[i]<west*1e5||g.lon[i]>east*1e5)continue
  for(let e=g.head[i];e!==-1;e=g.next[e]){
   const k=g.way[e],j=g.to[e]
   if(zoom<12&&g.speed[k]<45)continue
   lines.push(g.lat[i],g.lon[i],g.lat[j],g.lon[j],g.speed[k])
   if(lines.length>=250000)return new Int32Array(lines)
  }
 }
 return new Int32Array(lines)
}
function findRoads(g,q,center){
 const matches=new Uint8Array(g.names.length)
 for(let i=1;i<g.names.length;i++)if(g.names[i].toLowerCase().includes(q))matches[i]=1
 const near=new Map()
 for(let e=0;e<g.to.length;e++){
  const key=g.name[g.way[e]]
  if(!matches[key])continue
  const v=g.to[e],lat=g.lat[v]/1e5,lng=g.lon[v]/1e5
  const d=Math.hypot(lat-center.lat,(lng-center.lng)*cos(g.lat[v]))*111
  if(!near.has(key)||d<near.get(key).d)near.set(key,{d,lat,lng,road:g.names[key]})
 }
 return [...near.values()].sort((a,b)=>Number(b.road.toLowerCase()===q)-Number(a.road.toLowerCase()===q)||a.d-b.d)
  .slice(0,8).map(({road,lat,lng,d})=>[road,lat,lng,'route',null,'Road · '+d.toFixed(1)+' km from map centre'])
}
self.onmessage=async({data:{id,from,dest,bounds,zoom,query,center}})=>{
 try{
  if(!ready)ready=load().catch(e=>{ready=null;throw e})
  const graph=await ready
  if(query){self.postMessage({id,result:findRoads(graph,query,center)});return}
  if(bounds){const result=streets(graph,bounds,zoom);self.postMessage({id,result},[result.buffer]);return}
  self.postMessage({id,result:route(graph,from,dest)})
 }catch(e){self.postMessage({id,error:e.message})}
}
