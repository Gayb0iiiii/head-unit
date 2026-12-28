"""Build Westward's WA passenger-car graph from a Geofabrik OSM PBF with pyosmium."""
import osmium,sys,math,gzip,json,struct,re,collections,pathlib
speeds=dict(motorway=95,trunk=85,primary=75,secondary=65,tertiary=55,unclassified=45,residential=35,living_street=15,service=15,road=25)
ways=[]; blocked=set(); rules=[]; junctions=collections.Counter()
def denied(t):
    return next((t[k] for k in ('motorcar','motor_vehicle','vehicle','access') if k in t),'yes') not in ('yes','permissive','designated','official','public')
class Roads(osmium.SimpleHandler):
    def node(self,n):
        if not n.tags:return
        t=n.tags
        if t.get('barrier') in ('bollard','block','jersey_barrier','bus_trap','sump_buster','cycle_barrier','fence','wall','stile') or denied(t):blocked.add(n.id)
    def way(self,w):
        h=w.tags.get('highway','')
        kind=h.removesuffix('_link')
        if kind not in speeds:return
        t=dict(w.tags)
        if denied(t) or t.get('area')=='yes' or t.get('service') in ('driveway','parking_aisle','emergency_access') or t.get('4wd_only')=='yes' or t.get('impassable')=='yes' or t.get('ford')=='yes':return
        speed=speeds[kind]
        if h!=kind:speed=min(40,speed)
        limit=re.match(r'^(\d+)',t.get('maxspeed',''))
        if limit:speed=min(speed,max(5,int(limit[1])))
        if t.get('surface') in ('gravel','dirt','unpaved','sand','ground'):speed=min(speed,30)
        one=t.get('oneway:motor_vehicle',t.get('oneway','yes' if h=='motorway' or t.get('junction')=='roundabout' else 'no'))
        if one in ('alternating','reversible'):return
        nodes=[(p.ref,round(p.lat*100000),round(p.lon*100000)) for p in w.nodes]
        if one=='-1':nodes.reverse()
        junctions.update(n[0] for n in nodes)
        ways.append((w.id,t.get('name') or t.get('ref',''),speed,one in ('yes','true','1','-1'),nodes))
    def relation(self,r):
        if r.tags.get('type')!='restriction':return
        tag=r.tags.get('restriction:motorcar',r.tags.get('restriction',''))
        if not tag.startswith(('only_','no_')) or 'motorcar' in r.tags.get('except',''):return
        a=[m.ref for m in r.members if m.role=='from']
        b=[m.ref for m in r.members if m.role=='to']
        via=[m.ref for m in r.members if m.role=='via' and m.type=='n']
        for i in a:
            for j in b:
                for v in via:rules.append((i,v,j,int(tag.startswith('only_')),int(tag=='no_u_turn')))
Roads().apply_file(sys.argv[1],locations=True,idx='flex_mem')
print(len(ways),len(junctions),len(rules),flush=True)
ids={};names={'':0};wayids={};buf=bytearray();count=edges=0
def put(n):
    while n>127:buf.append(128|(n&127));n>>=7
    buf.append(n)
def signed(n):put(n*2 if n>=0 else -2*n-1)
a0=b0=0
for wid,name,speed,one,nodes in ways:
    part=[]
    for node in nodes+[None]:
        if node and node[0] not in blocked:
            part.append(node);continue
        if len(part)>=2:
            wayids[wid]=count;count+=1
            put(names.setdefault(name,len(names)));put(speed*2+one);put(len(part))
            edges+=(len(part)-1)*(1 if one else 2)
            for ref,a,b in part:
                if ref in ids:put(ids[ref]+1)
                else:
                    ids[ref]=len(ids);put(0);signed(a-a0);signed(b-b0);a0=a;b0=b
        part=[]
turns=[[wayids[i],ids[v],wayids[j],o,u] for i,v,j,o,u in rules if i in wayids and j in wayids and v in ids]
meta=json.dumps([list(names),turns],separators=(',',':')).encode()
raw=struct.pack('<5I',1,len(ids),edges,count,len(meta))+meta+buf
compressed=gzip.compress(raw,compresslevel=6,mtime=0)
print('nodes,edges,ways,turns,raw,gzip',len(ids),edges,count,len(turns),len(raw),len(compressed))
pathlib.Path(sys.argv[2]).write_bytes(compressed)
