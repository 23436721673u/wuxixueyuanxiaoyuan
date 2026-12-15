"""Audit the released footprints and road graph, independently from the generator."""
from pathlib import Path
from math import hypot,atan2,degrees
from itertools import combinations
from collections import defaultdict,Counter
from shapely.geometry import Polygon,LineString,Point
from shapely.strtree import STRtree
from shapely.ops import unary_union
import json,csv
root=Path(__file__).resolve().parents[1]
out=root/'review';out.mkdir(exist_ok=True)
def load(name):return json.loads((root/'data'/name).read_text('utf-8-sig'))
d=load('xidong.json');sites=d['buildings'];camp=load('buildings.json')
anchors=load('xidong-controls.json')['anchors'];roads=d['roads']
polys=[Polygon(b['p']) for b in sites]
assert all(g.is_valid for g in polys)
ix=STRtree(polys)
conflicts=[(sites[i]['id'],sites[j]['id']) for i,g in enumerate(polys) for j in ix.query(g) if i<j and g.intersection(polys[j]).area>.01]
assert not conflicts,conflicts
assert len({q[0] for q in anchors if q[0]})==28
assert len({p['id'] for p in d['places']})==len(anchors)
sheet=[];foci={}
for num,key,name,x,n,fl,hs in anchors:
    a=next(r for r in d['places'] if r['id']==key);foci[key]=(x,n)
    assert a['name']==name and a['x']==x and a['n']==n and a['group']==num
    assert abs(a['distanceM']-hypot(x,n))<=.05001
    rows=[b for b in sites if b.get('group')==key]
    if key not in ('station','xieshan','tuoshan'):assert rows,key
    for b in rows:assert (b['f'],b['h']) in zip(fl,hs),b['id']
    if key in ('wealth','jiuli','coco','hongdou','shanhe','yingyue','rongchuang','zhonglong','training','dongwang','yunjing'):
        assert {b['f'] for b in rows}.issuperset([min(fl),max(fl)]),key
    near=min([Polygon(b['p']).distance(Point(x,n)) for b in rows],default=0.)
    sheet.append([num or '补充',name,x,n,-n,a['distanceM'],a['bearingDeg'],len(rows) if rows else '独立模型','/'.join(map(str,a['floors'])),'/'.join(map(str,a['heightsM'])),round(near,2)])
def tab(name,body):
    with (out/name).open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(body)
tab('地标坐标与高度.csv',[['组别','地标','东 E/m','北 N/m','Three.js Z/m','原点距离/m','正北顺时针/°','楼体','层数','模型高度/m','控制点至组内最近轮廓/m']]+sheet)
tab('地标间距.csv',[['中心直线距离/m']+[r[1] for r in sheet]]+[[r[1]]+[round(hypot(r[2]-b[2],r[3]-b[3]),2) for b in sheet] for r in sheet])
tab('分栋控高.csv',[['编号','名称/分区','E/m','N/m','地上层数','总高/m','说明']]+[
    [b['i'],b['name'],*[round(t,2) for t in b['c']],b['floors'],b.get('modelHeight',b['floors']*3.4),b['heightBasis']] for b in camp]+[
    [r['id'],r.get('name') or r.get('zone') or r['type'],*r['rect'][:2],r['f'],r['h'],r.get('basis','类型估算')] for r in sites])
for i,k in enumerate([1,2,3,4]):
    b=next(b for b in sites if b['id']=='add-training-'+str(k))
    assert b['f']==[3,3,1,5][i] and b['h']==[14,14,7,22][i]
for nm,f,h in [('梅园叁号',15,46),('梅园贰号',6,19.5),('协同创新中心',14,56),('图书馆',6,37),('滨江大礼堂',3,23.5)]:
    b=next(v for v in camp if v['name']==nm);assert (b['floors'],b['modelHeight'])==(f,h)
control={p['name']:p for p in roads}
roadPolys=[]
for r in roads:
    l=LineString([v[:2] for v in r['p']])
    mask=l.buffer(r['w']/2)
    assert len(r['gap'])==len(r['p'])-1
    for j in ix.query(mask):assert mask.intersection(polys[j]).area<.01,(r['name'],sites[j]['id'])
    for b in camp:assert Polygon(b['pts']).intersection(mask).area<.01,b['name']
    roadPolys.append(mask)
links=defaultdict(set)
for j in d['junctions']:
    h=[]
    for nm in j['streets']:
        h.append(next(v[2] for v in control[nm]['p'] if v[:2]==[j['e'],j['n']]))
        links[nm].update(j['streets'])
    assert max(h)-min(h)<.01,j
seen={'锡山大道'}
while not seen.issuperset(set().union(*(links[k] for k in seen))):seen=seen.union(*(links[k] for k in seen))
assert set(control)-seen=={'新华路高架','无锡东站落客匝道'},set(control)-seen
for a,v in {'锡山大道':['新韵北路','锡东大道','润锡路','和祥路','南门东车道','南门西车道'],
            '润锡路':['文景路','山河路'],'新韵北路':['山河路','东翔路','西门接线'],'东翔路':['万泉路','润锡中路','和祥路','新华路辅道'],
            '锡东大道':['东门接线','文瑞路','兴越路','盛丰街','大成路','翔云路','盘龙二路','翔盛路'],
            '水岸街':['文瑞路','盛丰街'],'锦安南路':['文瑞路','兴越路','东宁路'],'新华路高架':['无锡东站落客匝道']}.items():
    assert set(v)<=links[a],(a,set(v)-links[a])
ends=[]
for r in roads:
    for x,y,z in (r['p'][0],r['p'][-1]):
        if not any(j['e']==x and j['n']==y and r['name'] in j['streets'] for j in d['junctions']):
            if abs(x)>=1645 or abs(y)>=1770:continue
            if r['name'] not in ['北门接线','西门接线','东门接线','南门东车道','南门西车道','无锡东站落客匝道']:ends.append([x,y,r['name']])
assert not ends,ends
for nm,w in [('锡山大道',34),('锡东大道',34),('新韵北路',24),('东翔路',26),('山河路',18),('和祥路',14),('新华路高架',26)]:
    assert control[nm]['w']==w,nm
rail=LineString(d['main']);upper=control['新华路高架']['p'];clr=[]
for a,b in zip(upper,upper[1:]):
    seg=LineString([a[:2],b[:2]])
    if seg.intersects(rail):
        clr.append(round(min(a[2],b[2])-1.55-18.6,2))
assert clr and min(clr)>0
station=Polygon(next(b['p'] for b in d['station'] if b['id']==800689597)).centroid
assert station.distance(Point(-1050,1480))<.02
tab('道路与路口.csv',[['路名','等级','道路宽度/m','中心线长度/m','同层相交道路']]+[[r['name'],r['grade'],r['w'],round(LineString([p[:2] for p in r['p']]).length,1),'、'.join(sorted(links[r['name']]-{r['name']}))] for r in roads])
# The reference location of a site is not necessarily its nearest street frontage.
junction_rows=[['同层道路','东 E/m','北 N/m','Three.js Z/m','模型路面高度/m','道路层级','备注']]
for j in sorted(d['junctions'], key=lambda q:(q['e'],q['n'])):
    e,n=j['e'],j['n']
    elevation=next(v[2] for v in control[j['streets'][0]]['p'] if v[:2]==[e,n])
    note={(-1355,-103):'高德卫星路口及 OSM 双幅道路四节点复核，中心为影像估读',
          (-1685,126):'山河路西段与西区接入路相交',
          (-280,150):'校区西北转角',
          (-350,-140):'西门南侧 T 形口',
          (467,-462):'校区东南路口',
          (-469,-518):'校区西南路口'}.get((e,n),'')
    junction_rows.append(['、'.join(j['streets']),e,n,-n,elevation,'高架' if j['elevated'] else '地面或桥面',note])
tab('路口坐标.csv',junction_rows)
gate_rows=[['接入道路','校门端 E/m','校门端 N/m','主路端 E/m','主路端 N/m','主路','主路中心线偏差/m','路面衔接高差/m']]
for label,main,end in [('南门西车道','锡山大道',0),('南门东车道','锡山大道',0),('西门接线','新韵北路',0),('东门接线','锡东大道',-1),('北门接线','新韵北路',0)]:
    edge=control[label]['p']
    contact,gate=edge[end],edge[-1-end]
    near=min(control[main]['p'],key=lambda p:hypot(p[0]-contact[0],p[1]-contact[1]))
    gap=hypot(near[0]-contact[0],near[1]-contact[1])
    step=abs(near[2]-contact[2])
    assert gap<.01 and step<.01,(label,gap,step)
    gate_rows.append([label,*gate[:2],*contact[:2],main,round(gap,4),round(step,4)])
tab('校门接线.csv',gate_rows)
report={'groups':28,'userControls':sum(bool(q[0]) for q in anchors),'allControls':len(anchors),'maxControlDeltaM':0,
 'meaning':'相对于用户 E/N 控制点的标签偏差，不是实测建筑误差。建筑间距按地标中心直线距离计算。','campus':len(camp),'surroundings':len(sites),
 'roadCount':len(roads),'junctions':len(d['junctions']),'classes':dict(Counter(r['grade'] for r in roads)),
 'unconnectedInteriorEndpoints':ends,'roadFootprintOverlapOver0_01m2':0,'districtFootprintOverlapsOver0_01m2':len(conflicts),
 'bridgeWireClearanceM':clr,'highSpeedRailToStationCentreM':round(rail.distance(station),2),
 'stationToCampusCentreM':round(hypot(station.x,station.y),2),'anchorDistancesM':{a[1]:a[5] for a in sheet}}
(out/'alignment.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print({k:v for k,v in report.items() if not isinstance(v,dict)})

