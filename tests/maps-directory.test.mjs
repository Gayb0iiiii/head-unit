import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const asset=name=>readFileSync(new URL('../maps/'+name,import.meta.url),'utf8')
const directory=JSON.parse(asset('tracks.json'))
const api=vm.createContext({
  URL,location:{href:'https://localhost/maps/'},window:{addEventListener(){}},setInterval(){},
  fetch:async()=>({json:async()=>directory}),navigator:{onLine:false},$:()=>null,
  document:{},localStorage:{},map:{on(){}},L:{layerGroup:()=>({})},offlineBase:()=>false,
  nav:{},button:()=>({}),updateAtlas(){},TextDecoder,
  atlasResponse:async()=>new Response(readFileSync(new URL('../maps/atlas.zip',import.meta.url)))
})
vm.runInContext(asset('fflate.js'),api)
vm.runInContext(asset('atlas-format.js'),api)
vm.runInContext(asset('tracks.js'),api)
vm.runInContext(asset('directory.js'),api)
const mapped=directory.tracks.find(t=>t.kind==='Mapped')
const guide=directory.tracks.find(t=>t.kind!=='Mapped'&&t.group)
const group=(id,kind='track',options={})=>({
  id,n:'Example '+id,area:['Pemberton'],a:['Road '+id],sources:['NR'],files:['34-116'],
  mapped:{kind,source:'NR',id:'rdsNg-12_a',at:[-34.4,116.2]},count:1,...options
})
const pack=(groups,osmGroups={})=>({index:{groups,osmGroups,tiles:{'34-116':[]}},cell:()=>[]})
const names=(rows,mode,query='',region='')=>Array.from(api.directoryMatches(rows,{mode,query,region}),t=>t.name)

test('mapped atlas records stay distinct from reviewed guides, search includes aliases and towns',()=>{
  const list=[guide,mapped]
  const snapshot=structuredClone(list)
  const data=pack([group('new'),group('other','4wd',{n:'<b>WA</b>'}),group('town','track',{u:true})])
  const rows=api.directoryRows(data,list)
  assert.deepEqual(names(rows,'Discover'),[guide.name])
  assert.deepEqual(names(rows,'Nearby'),[guide.name])
  assert.deepEqual(names(rows,'Discover','Road new'),['Example new'])
  assert.deepEqual(names(rows,'Mapped','Pémberton').sort(),['<b>WA</b>','Example new'].sort())
  assert.ok(names(rows,'Mapped','',mapped.region).includes(mapped.name))
  assert.deepEqual(list,snapshot)
})

test('restrictions and uncertain names need explicit searches, unnamed route sections keep labels',()=>{
  const data=pack([
    group('restricted','4wd',{r:true}),group('possible','possible',{n:'Possible · Beryl',a:['Beryl'],ambiguous:true,u:true}),
    group('route','route',{n:'Route · Canning',a:['CSR'],ambiguous:true,u:true}),
    group('unsigned','track',{n:'Unnamed near Albany',u:true}),
    group('unknown','track',{mapped:null}),group('bad','track',{mapped:{source:'NR',kind:'track',id:'123',at:[-40,175]}})
  ])
  const rows=api.directoryRows(data,[])
  assert.deepEqual(names(rows,'Mapped'),['Route · Canning'])
  assert.deepEqual(names(rows,'Discover','CSR'),['Route · Canning'])
  assert.deepEqual(names(rows,'Discover','Beryl'),['Possible · Beryl'])
  assert.deepEqual(names(rows,'Mapped','restricted'),['Example restricted'])
  assert.deepEqual(names(rows,'Nearby','restricted'),[])
  assert.deepEqual(names(rows,'Mapped','Albany'),[])
})

test('resolve exact OSM sections after regrouping without linking a same-name guide',()=>{
  const data=pack([group('replacement','4wd',{n:mapped.name}),group('other','track',{n:guide.name})],{[mapped.way]:'replacement'})
  const rows=api.directoryRows(data,[guide,mapped])
  assert.equal(rows.find(t=>t.id===mapped.id).group,'replacement')
  assert.equal(rows.find(t=>t.id===guide.id).group,'')
  assert.equal(names(rows,'Mapped').filter(n=>n===mapped.name).length,1)
  assert.ok(api.matchesSection(mapped,mapped.group,'OSM',Number(mapped.way)))
  assert.equal(api.matchesSection(mapped,mapped.group,'GA',mapped.way),false)
  assert.equal(api.matchesSection(mapped,mapped.group,'OSM','1'),false)
  assert.equal(api.matchesSection(mapped,'elsewhere','OSM',mapped.way),false)
})

test('archive refresh never reuses earlier rows and a missing archive leaves the directory usable',()=>{
  const first=pack([group('first')]),second=pack([group('second')])
  const list=[guide]
  assert.ok(names(api.directoryRows(first,list),'Mapped').includes('Example first'))
  assert.deepEqual(names(api.directoryRows(second,list),'Mapped'),['Example second'])
  assert.deepEqual(names(api.directoryRows(second,[mapped]),'Discover'),[])
  assert.deepEqual(names(api.directoryRows(null,list),'Discover'),[guide.name])
})

test('only explicitly mapped OSM ways can enter the curated directory, caution flags remain visible',()=>{
  assert.throws(()=>api.validateDirectory({schema:1,revision:1,tracks:[{...mapped,way:'rdsABC'}]}),/Missing way/)
  assert.equal(api.sectionWarning(2,''),true)
  assert.equal(api.sectionWarning(3,'sand'),true)
  assert.equal(api.sectionWarning(0,'access private'),true)
  assert.equal(api.sectionWarning(1,'gravel'),false)
})

test('polyline6 accepts complete points and rejects bad characters, partial points and overlong deltas',()=>{
  assert.deepEqual(Array.from(api.decodeLine('??AA'),p=>Array.from(p)),[[0,0],[.000001,.000001]])
  for(const bad of [null,'','?','?_','?\u007f',' ?','?é','______??','?????']){
    assert.throws(()=>api.decodeLine(bad),/polyline/i)
  }
})

test('a preserved guide ID can highlight its exact group even when other sections share a title',()=>{
  const data=pack([group(guide.group,'track',{n:guide.name,ambiguous:true}),group('same','track',{n:guide.name})])
  const rows=api.directoryRows(data,[guide])
  assert.equal(rows[0].group,guide.group)
  assert.equal(names(rows,'Discover',guide.name).length,2)
  assert.equal(names(rows,'Mapped',guide.name).length,2)
  assert.equal(names(rows,'Discover','Road '+guide.group).length,1)
  assert.equal(names(rows,'Discover','Road '+guide.group)[0],guide.name)
})

test('same-name sections in the same area are distinguishable without guessing access points',()=>{
  const a=group('a','track',{n:'Sand Track',ambiguous:true})
  const b=group('b','track',{n:'Sand Track',ambiguous:true})
  b.mapped.at=[-34.4002,116.2]
  const rows=api.directoryRows(pack([a,b]),[])
  assert.notEqual(api.sectionSummary(rows[0]),api.sectionSummary(rows[1]))
  assert.ok(rows.every(t=>!t.point))
})

test('recover a regrouped way from a legacy archive and ignore a matching number from another source',()=>{
  const old=pack([group('wrong'),group('right')])
  delete old.index.osmGroups
  old.cell=()=>[['wrong','GA',mapped.way],['right','OSM',Number(mapped.way)]]
  const rows=api.directoryRows(old,[mapped])
  assert.equal(rows.find(t=>t.kind==='Mapped').group,'right')
  assert.deepEqual(names(rows,'Mapped','Road right'),[mapped.name])
  assert.deepEqual(names(rows,'Mapped','Example right'),[mapped.name])
})

test('bundled pack resolves reviewed OSM geometry and keeps atlas references off Nearby',async()=>{
  const data=await api.atlas()
  const rows=api.directoryRows(data,directory.tracks)
  const groups=new Map(data.index.groups.map(g=>[g.id,g]))
  const linked=rows.filter(t=>t.kind==='Mapped'&&t.group)
  assert.ok(linked.length>0)
  for(const t of linked){
    const g=groups.get(t.group)
    assert.ok(g.files.some(file=>data.cell(file).some(row=>api.matchesSection(t,...row))),t.name)
  }
  assert.ok(api.directoryMatches(rows,{mode:'Nearby',query:''}).every(t=>['Guide','Trails WA'].includes(t.kind)))
  if(data.index.collectionVersion){
    assert.ok(rows.some(t=>t.kind==='Atlas'&&t.atlasGroup.mapped.source==='NR'))
    assert.ok(api.directoryMatches(rows,{mode:'Mapped',query:''}).every(t=>!t.flagged&&!t.uncertain))
  }
})
