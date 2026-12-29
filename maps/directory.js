// Recreational reference data only. Neither these points nor atlas lines feed the router.
let directoryStatus='Loading WA track directory…',catalogue,refreshing=false
const directoryKey=new URL('./saved-guide.json',location.href).href
const directoryBranch='westward/wa-tracks'
const allowedSources=['trailswa.com.au','www.4wdingaustralia.com','www.openstreetmap.org','exploreparks.dbca.wa.gov.au']
function validateDirectory(data){
 if(data?.schema!==1||!Number.isSafeInteger(data.revision)||data.revision<1||!Array.isArray(data.tracks)||!data.tracks.length||data.tracks.length>5000)throw Error('Invalid directory')
 const ids=new Set(),names=new Set()
 for(const t of data.tracks){
  for(const k of 'id name region terrain start end access season source grade distance time group aliases'.split(' ')){
   if(typeof t[k]!=='string'||t[k].length>500)throw Error('Invalid field')
  }
  const key=t.name.toLowerCase().replace(/[^a-z0-9]/g,'')
  if(!key||names.has(key)||ids.has(t.id)||!/^[a-z0-9-]+$/.test(t.id))throw Error('Duplicate or invalid ID')
  names.add(key);ids.add(t.id)
  if(!Number.isFinite(t.lat)||!Number.isFinite(t.lng)||t.lat< -36||t.lat> -13||t.lng<112||t.lng>129.1)throw Error('Invalid WA point')
  if(!['check','restricted','closed'].includes(t.status)||!['Guide','Mapped','Trails WA'].includes(t.kind)||!['Area reference','Guide start','Mapped section'].includes(t.point))throw Error('Unknown classification')
  if(t.kind==='Mapped'&&(!t.group||!/^\d+$/.test(t.way)))throw Error('Missing way')
  const url=new URL(t.source)
  if(url.protocol!=='https:'||url.username||url.password||url.port||!allowedSources.includes(url.hostname))throw Error('Unknown source')
 }
 return data
}
function directoryMessage(msg){
 directoryStatus=msg
 if($('#directory-status'))$('#directory-status').textContent=msg
}
const directoryReady=(async()=>{
 const bundled=await fetch('./tracks.json').then(r=>r.json()).then(validateDirectory)
 catalogue=bundled
 try{
  const saved=await (await caches.open('westward-directory')).match(directoryKey)
  if(saved){
   const d=validateDirectory(await saved.json())
   if(d.revision>bundled.revision)catalogue=d
  }
 }catch{}
 return true
})().catch(()=>{directoryMessage('Directory unavailable. Reopen Maps online.');return false})
async function updateDirectory(force=false){
 if(refreshing||!await directoryReady)return
 refreshing=true
 const summary=()=>catalogue.tracks.length+' directory entries · revision '+catalogue.revision
 try{
  if(!navigator.onLine){directoryMessage(summary()+' · Offline');return}
  const last=Number(localStorage.directoryChecked||0)
  if(force||!last||Date.now()-last>=86400000||Number(localStorage.directoryRevision)>catalogue.revision){
   directoryMessage(summary()+' · Checking GitHub…')
   const get=async url=>{
    const res=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(30000)})
    if(!res.ok||Number(res.headers.get('Content-Length'))>4000000)throw Error('Unavailable')
    const text=await res.text()
    if(text.length>4000000)throw Error('Oversize')
    return JSON.parse(text)
   }
   const api='https://api.github.com/repos/'+feed
   const {sha}=await get(api+'/commits/'+directoryBranch)
   if(!/^[a-f0-9]{40}$/.test(sha))throw Error('Invalid revision')
   if(sha!==localStorage.directoryCommit||Number(localStorage.directoryRevision)!==catalogue.revision){
    const next=validateDirectory(await get('https://raw.githubusercontent.com/'+feed+'/'+sha+'/tracks.json'))
    if(next.revision<catalogue.revision||next.tracks.length<catalogue.tracks.length*.75)throw Error('Unexpected rollback')
    if(next.revision===catalogue.revision&&JSON.stringify(next)!==JSON.stringify(catalogue))throw Error('Revision conflict')
    if(next.revision>catalogue.revision){
     const cache=await caches.open('westward-directory')
     await cache.put(directoryKey,new Response(JSON.stringify(next),{headers:{'Content-Type':'application/json'}}))
     catalogue=next
     notify('WA directory updated · Reopen 4WD tracks to refresh')
    }
    localStorage.directoryRevision=next.revision;localStorage.directoryCommit=sha
   }
   localStorage.directoryChecked=Date.now()
  }
  directoryMessage(summary()+' · Checked '+new Date(Number(localStorage.directoryChecked)).toLocaleDateString('en-AU'))
 }catch{directoryMessage(summary()+' · Update unavailable, using local copy')}
 finally{refreshing=false}
}
for(const event of ['focus','online'])window.addEventListener(event,()=>updateDirectory())
setInterval(()=>updateDirectory(),3600000)
updateDirectory()

function textButton(parent,label,handler){
 const b=el('button',label,parent);b.type='button';b.onclick=handler;return b
}
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g,'').trim()
const atlasKinds={'4wd':'4WD indicated',track:'Mapped track',route:'Route sections',possible:'Possible name'}
const mergedDirectories=new WeakMap()

// The optional way index avoids opening every tile on a cold start. Older packs
// can recover a missing group only from the original, explicitly linked OSM way.
function mappedGroups(data,tracks,groups){
 const links=new Map(),missing=new Set()
 for(const t of tracks){
  if(t.kind!=='Mapped')continue
  const id=data.index.osmGroups?.[t.way]
  if(groups.has(id))links.set(t.way,id)
  else if(groups.has(t.group))links.set(t.way,t.group)
  else missing.add(t.way)
 }
 if(missing.size&&!data.index.osmGroups){
  for(const tile of Object.keys(data.index.tiles)){
   for(const [key,src,ref] of data.cell(tile)){
    if(src==='OSM'&&missing.has(String(ref))&&groups.has(key)){
     links.set(String(ref),key);missing.delete(String(ref))
    }
   }
   if(!missing.size)break
  }
 }
 return links
}
function matchesSection(t,key,source,ref){
 return key===t.group&&(!t.way||(source==='OSM'&&String(ref)===t.way))
}
function directoryRows(data,tracks){
 const cached=mergedDirectories.get(data)
 if(cached?.tracks===tracks)return cached.rows
 const groups=new Map((data?.index.groups||[]).map(g=>[g.id,g]))
 const links=data?mappedGroups(data,tracks,groups):new Map()
 const reviewed=new Set(),restricted=new Set(),summaries=new Map()
 const rows=tracks.map(t=>{
  const mapped=t.kind==='Mapped'
  const g=groups.get(mapped?links.get(t.way):t.group)
  // Never attach an unreviewed geometry to a guide by matching a title.
  const group=g&&(mapped||!g.u)?g.id:''
  if(mapped&&group)reviewed.add(group)
  if(t.status!=='check')restricted.add(group||t.group)
  return {...t,group,flagged:mapped&&!!g?.r,
   search:fold([t.name,t.region,t.aliases,t.start,t.end,t.terrain,...(mapped&&g?[g.n,...g.a,...g.area]:[])].join(' '))}
 })
 for(const g of groups.values()){
  const m=g.mapped
  if(!m||typeof m.kind!=='string'||!Object.hasOwn(atlasKinds,m.kind)||
     typeof m.source!=='string'||!Object.hasOwn(atlasSources,m.source)||
     typeof m.id!=='string'||!m.id||!Array.isArray(m.at)||m.at.length!==2||!m.at.every(Number.isFinite)||
     m.at[0]<-37||m.at[0]>-12||m.at[1]<110||m.at[1]>131||!g.files.length||!g.n.trim()||
     (g.u&&m.kind!=='route'&&m.kind!=='possible')||/^unnamed near /i.test(g.n)||reviewed.has(g.id))continue
  // These rows exist only for display. They never become guides, waypoints or destinations.
  const row={kind:'Atlas',name:g.n,atlasGroup:g,
   flagged:!!g.r||restricted.has(g.id),uncertain:m.kind==='possible',
   search:fold([g.n,...g.a,...g.area].join(' '))}
  const key=fold(g.n)+'\n'+sectionSummary(row)
  const other=summaries.get(key)
  if(other)other.showLocation=row.showLocation=true
  else summaries.set(key,row)
  rows.push(row)
 }
 if(data)mergedDirectories.set(data,{tracks,rows})
 return rows
}
function directoryMatches(rows,state){
 const q=fold(state.query),near=state.mode==='Nearby',mapped=state.mode==='Mapped'
 const matches=rows.filter(t=>{
  if(state.region&&state.region!==t.region)return false
  const section=t.kind==='Mapped'||t.kind==='Atlas'
  if((near&&section)||(mapped&&!section))return false
  if(!near&&!mapped&&section&&!q)return false
  if((t.flagged||t.uncertain||(t.kind!=='Atlas'&&t.status!=='check'))&&(!q||near))return false
  return !q||t.search.includes(q)
 })
 if(!q||mapped||near)return matches
 const shown=new Set(matches.filter(t=>t.group).map(t=>t.group))
 return matches.filter(t=>t.kind!=='Atlas'||!shown.has(t.atlasGroup.id))
}
function sectionSummary(t){
 const g=t.atlasGroup,m=g.mapped
 return [g.area[0]?'Near '+g.area[0]:'',t.flagged?'Check restrictions':'',
  g.ambiguous?g.count+' section'+(g.count===1?'':'s'):atlasKinds[m.kind],atlasSources[m.source],
  t.showLocation?m.at.map(v=>v.toFixed(4)).join(', '):''].filter(Boolean).join(' · ')
}
async function tracks(state={mode:'Discover',region:'',query:'',scroll:0,limit:25}){
 reset();searchReturn=null
 field.value=state.query;field.placeholder='Find a drive, town or region'
 field.form.onsubmit=e=>{e.preventDefault();field.blur()}
 field.oninput=()=>{state.query=field.value;state.limit=25}
 const token=serial
 const remember=()=>{state.scroll=$('aside').scrollTop}
 const restore=()=>tracks(state)
 backToList=restore
 const bar=el('footer','')
 button(bar,'Explore','arrow-left',()=>home()).append('Explore')
 button(bar,'Trips','route',()=>{remember();returnTracks=restore;trips()}).append('Trips')
 const loading=el('small','Opening WA tracks…')
 const [ready,data]=await Promise.all([directoryReady,atlas().catch(()=>null)])
 if(token!==serial)return
 loading.remove()
 if(!ready){el('p',directoryStatus);textButton(out,'Explore all atlas entries',()=>rawTracks());return}
 const rows=directoryRows(data,catalogue.tracks)
 if(!data)el('p','Atlas unavailable. Showing the local directory.')
 const modes=el('div','');modes.className='modes'
 const region=el('select','');region.className='region';region.ariaLabel='Filter by WA region'
 region.add(new Option('All WA regions',''))
 for(const name of [...new Set(catalogue.tracks.map(t=>t.region))].sort())region.add(new Option(name,name))
 region.value=state.region
 const count=el('small','')
 const list=el('div','');list.className='track-list discover'
 const raw=textButton(out,'Explore all · Raw atlas',()=>rawTracks());raw.className='raw-link'
 const hint=el('p','')
 hint.className='guide-note'
 function draw(){
  list.replaceChildren()
  const q=fold(state.query),near=state.mode==='Nearby',mapped=state.mode==='Mapped'
  const center=state.center||map.getCenter()
  hint.textContent=state.region?'Regions filter reviewed entries. Choose All WA regions to search the full atlas.':
   'Search by name or town for mapped sections. Nearby shows guides only. Unnamed tracks are in the raw atlas.'
  const matches=directoryMatches(rows,state).map(t=>({t,d:near?map.distance(center,[t.lat,t.lng]):null,
   prefix:!!q&&fold(t.name).startsWith(q)}))
  const priority=t=>t.kind==='Atlas'?0:t.kind==='Mapped'?1:t.kind==='Trails WA'?3:2
  matches.sort((a,b)=>near?a.d-b.d:
   Number(b.prefix)-Number(a.prefix)||
   priority(b.t)-priority(a.t)||a.t.name.localeCompare(b.t.name))
  count.textContent=near?'From map centre · Tap Nearby again after panning':mapped?matches.length+' mapped entries · Access unverified':q?matches.length+' results · Guides and mapped sections':matches.length+' guide-backed drives · Check access'
  if(!matches.length)el('p','No matches. Try another region or list.',list)
  for(const {t,d} of matches.slice(0,state.limit)){
   const b=textButton(list,'',()=>{
    remember()
    if(t.kind==='Atlas')detailView(t.atlasGroup,data.cell,'',null,restore)
    else showDrive(t,restore,data)
   })
   const badge=el('i','',b);badge.className='terrain-icon'
   badge.innerHTML=icon(/beach|bay|coast|reef|river|lagoon/i.test(t.name)?'waves':/forest|woodland|bush/i.test(t.terrain||'')?'trees':'mountain')
   el('strong',t.name,b).style.overflowWrap='anywhere'
   if(t.kind==='Atlas'){el('small',sectionSummary(t),b);continue}
   el('small',[near?distance(d)+' to '+t.point.toLowerCase():'',t.region,t.status!=='check'?t.status:t.flagged?'Check restrictions':t.grade,t.distance||t.terrain.split(' · ')[0]].filter(Boolean).join(' · '),b)
  }
  if(matches.length>state.limit)textButton(list,'More results',()=>{state.limit+=25;draw()})
  for(const btn of modes.children)btn.setAttribute('aria-pressed',String(btn.textContent===state.mode))
 }
 for(const label of ['Discover','Nearby','Mapped'])textButton(modes,label,()=>{
  state.mode=label;state.limit=25;state.center=map.getCenter();draw()
 })
 region.onchange=()=>{state.region=region.value;state.limit=25;draw()}
 field.oninput=()=>{state.query=field.value;state.limit=25;draw()}
 draw();$('aside').scrollTop=state.scroll
}
function showDrive(t,restore,data){
 reset();backToList=restore;field.value=''
 button(out,'4WD tracks','arrow-left',restore).append('4WD tracks')
 el('h2',t.name)
 el('small',t.region+' · '+(t.kind==='Mapped'?'OSM 4WD section':t.kind==='Guide'?'4WDing Australia':t.kind))
 const alert=el('p',(t.status==='check'?'Access unverified':t.status.toUpperCase())+' · '+t.access)
 alert.className='warning'
 const facts=el('dl','');facts.className='facts'
 const fact=(label,value)=>{el('dt',label,facts);el('dd',value||'Not reported',facts)}
 fact('Terrain',t.terrain);fact('Difficulty',t.grade);fact('Distance',t.distance);fact('Duration',t.time)
 fact('Access area',t.start);if(t.end)fact('End',t.end)
 fact('Season',t.season)
 fact(t.point,t.lat.toFixed(5)+', '+t.lng.toFixed(5))
 const where=[t.lat,t.lng]
 const marker=L.marker(where,{icon:L.divIcon({html:'<span class="pin">'+icon('mountain')+'</span>',className:'',iconSize:[44,44]})}).addTo(pins)
 marker.bindTooltip(t.point,{direction:'top',offset:[0,-22]})
 const caption=el('p',t.point==='Guide start'?'Published start. Check access before travelling.':'Reference location only. Confirm the actual entry before travelling.')
 if(t.kind!=='Mapped'&&t.status==='check'&&t.point==='Guide start'){
  button(out,'Plan to start','car',()=>select([t.name+' · Guide start',...where,'mountain',null,t.access]),'primary').append('Plan to start')
 }
 const source=el('a','View source ↗');source.href=t.source;source.target='_blank';source.rel='noopener noreferrer'
 if(window.westwardHost){source.replaceWith(document.createTextNode(t.source));out.style.overflowWrap='anywhere'}
 const checks=el('details','');el('summary','Before you drive',checks)
 el('p','Check gates and closures with the land manager. Confirm permits, fuel range and recovery options. Road routing does not assess off-road sections.',checks)
 for(const [name,url] of [['DBCA park alerts','https://alerts.dbca.wa.gov.au/'],['Main Roads Travel Map','https://travelmap.mainroads.wa.gov.au/'],['Emergency WA','https://www.emergency.wa.gov.au/']]){
  if(window.westwardHost)el('p',name+' · '+url,checks)
  else{const a=el('a',name+' ↗',checks);a.href=url;a.rel='noopener noreferrer';a.target='_blank'}
 }
 fit([where],t.point==='Guide start'?13:10)
 if(!t.group||!data)return
 const g=data.index.groups.find(g=>g.id===t.group)
 if(!g)return
 const bounds=L.latLngBounds([]),renderer=L.canvas({padding:.3})
 pins.addLayer(renderer)
 for(const f of g.files)for(const [key,src,ref,info,flag,encoded] of data.cell(f)){
  if(!matchesSection(t,key,src,ref))continue
  const path=L.polyline(decodeLine(encoded),{renderer,color:sectionWarning(flag,info)?'#ba2933':'#ab5011',weight:5,bubblingMouseEvents:false}).addTo(pins)
  bounds.extend(path.getBounds())
  path.on('click',()=>{expand();caption.textContent=src+' '+ref+' · '+sectionInfo(flag,info);caption.scrollIntoView({block:'nearest'})})
 }
 if(bounds.isValid()){
  if(g.r)alert.append(' Check flagged sections for access restrictions and hazards.')
  if(g.ambiguous&&!t.way)caption.append(' Other sections may share this name.')
  caption.append(' Highlighted sections may be incomplete. Tap a line for map tags.')
  const zoom=()=>fit(bounds)
  textButton(out,'Show mapped sections',zoom)
  if(t.kind==='Mapped')zoom()
 }
}
