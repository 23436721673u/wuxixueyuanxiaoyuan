"""Build the outside district in the same east/north metres as the campus.
Run python scripts/xidong.py after changing the source OSM or supplementary traces.
"""
from collections import Counter
from pathlib import Path
from math import sin, cos, atan2, pi, hypot
from random import Random
from elevations import campus as set_heights,adjust,make_places,controls,single
from road_graph import paths
import json, shutil
from shapely.geometry import LineString, Polygon, Point, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.affinity import rotate, translate

root=Path(__file__).resolve().parents[1]
data=root/'data'
ref=root/'wuxi_surroundings_ref'
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def write(name,d):
    (data/name).write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf8')
raw=read(ref/'osm/wuxi_surroundings_local_meters.json')
survey=read(data/'survey.json')
for a,b in [('origin_lonlat','originLonLat'),('metres_per_degree','metresPerDegree')]:
    assert max(abs(x-y) for x,y in zip(raw[a],survey[b]))<(1e-10 if 'origin' in a else 1e-5)
base=ref/'satellite/01_surroundings_full_3km_z16.jpg'
bounds=read(base.with_suffix('.json'))['local_bounds_m']
w,e,s,n=[bounds[k] for k in ['x_min','x_max','y_min','y_max']]
extent=box(w,s,e,n)
write('buildings.json',set_heights(read(data/'buildings.json')))
campus=Polygon(read(data/'plan-traces.json')['boundary'])
inside=unary_union([campus]+[Polygon(r['pts']).buffer(0) for r in read(data/'buildings.json')])
rng=Random(8307)
def pieces(geom,typ):
    if geom.is_empty:return
    if geom.geom_type==typ:yield geom
    elif hasattr(geom,'geoms'):
        for i in geom.geoms:yield from pieces(i,typ)
def coords(seq):return [[round(x,2),round(y,2)] for x,y in seq]
def linear(g):return list(pieces(g,'LineString'))
def outer(g):return coords(list(orient(g,sign=1).exterior.coords)[:-1])
def draw(x,y,a,b,angle):
    return translate(rotate(box(-a/2,-b/2,a/2,b/2),angle,origin=(0,0)),x,y)
land=[(Polygon(a['pts_m']).buffer(0),a['name'],a['kind']) for a in raw['landuse']]
# Keep ways that touch the edge in full, particularly the northern station canopies.
station=[302556061,800689597,1004684649]
osm=[];removed=[];supp=[];solids=[];station_parts=[]
def classify(a,poly,x,y,area,place,zone):
    if a.get('name','')=='锡东教学楼' or -1440<x<-1100 and -406<y<-179:return 'school'
    if '大厦' in a['name'] or '华为' in a['name'] or '财富广场' in place:return 'office'
    if x<-930 and y>760 and area>500 and zone!='residential':return 'office'
    if '九里香醍' in place or 307<x<650 and 832<y<1110 or -1160<x<-790 and -166<y<70:return 'villa'
    if zone=='industrial' or a['building_type']=='industrial' or x>663 and -445<y<705 or y<-1180 and x>765 and area>520:return 'factory'
    if '养老服务中心' in a['name']:return 'podium'
    if y<-494 or x>170 and y<610 and area<500:return 'village'
    if x<-935 and 450<y<780 and a['building_type']=='yes':return 'factory'
    if area<155:return 'villa'
    if a['building_type']=='apartments' or ('住宅' in place or zone=='residential') or y>840:return 'tower'
    return 'midrise' if area>=350 else 'villa'
def add(poly,kind,source,name='',levels=None,place=''):
    poly=orient(poly,sign=1)
    x,y=poly.centroid.coords[0]
    floor=levels or rng.randint(*{'tower':(15,28),'midrise':(6,11),'office':(18,32),'school':(4,5),
                    'villa':(3,4),'factory':(1,3),'village':(2,3),'podium':(2,4),'mall':(2,4)}[kind])
    height=round(floor*{'office':3.6,'tower':3.08,'school':3.95,'midrise':3.15}.get(kind,3.1),1)
    if kind=='factory':height=[8.5,11.4,14][floor-1]
    if source in [965097476,965097477]:
        kind='podium';floor=2;height=8.0
    if kind=='office':
        floor={'华夏大厦':20,'华为无锡软件开发云创新中心':27,'宁泰华辰大厦':23,'锡东创融大厦-A座':32,
             '锡东创融大厦-D座':26}.get(name,floor)
        height=round(3.59*floor,2)
    rect=list(poly.minimum_rotated_rectangle.exterior.coords)
    a,b=max(zip(rect,rect[1:]),key=lambda p:hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]))
    angle=atan2(b[1]-a[1],b[0]-a[0])%pi
    c=poly.minimum_rotated_rectangle.centroid
    x1,y1,x2,y2=rotate(poly,-angle,origin=c,use_radians=True).bounds
    ring=outer(poly)
    assert not Polygon(ring).intersects(inside)
    row={'id':source,'type':kind,'p':ring,'h':height,'f':floor,
         'rect':[round(c.x,2),round(c.y,2),round(x2-x1,2),round(y2-y1,2),round(angle,5)]}
    if name:row['name']=name
    if place:row['zone']=place
    if levels:row['levelsOSM']=True
    (osm if isinstance(source,int) else supp).append(row)
    solids.append(poly)
retired=[]; buffer_ids=[]
for a in raw['buildings']+read(data/'osm-buffer.json')['buildings']:
    if 'place' in a:buffer_ids.append(a['osm_id'])
    # The disused compound is superseded by the four-building training project.
    if 965105542<=a['osm_id']<=965105553:
        retired.append(a['osm_id']);continue
    poly=Polygon(a['pts_m']).buffer(0)
    if poly.intersects(inside):
        removed.append(a['osm_id']);continue
    if a['osm_id'] in station:
        poly=translate(poly,-98.03,-29.45)
        station_parts.append({'id':a['osm_id'],'p':outer(poly)});solids.append(poly);continue
    # The two joined volumes of the southwest school share a patch in OSM.
    if a['osm_id']==1119702623:poly=poly.difference(Polygon(next(v for v in raw['buildings'] if v['osm_id']==1119702619)['pts_m']))
    poly=max(pieces(poly,'Polygon'),key=lambda p:p.area)
    x,y=poly.centroid.coords[0]
    place,zone=next(((nm,z) for p,nm,z in land if p.covers(poly.centroid)),('',''))
    a.setdefault('name','')
    kind=classify(a,poly,x,y,poly.area,place,zone)
    if a['osm_id'] in single:
        g=controls[single[a['osm_id']]]; c=poly.minimum_rotated_rectangle.centroid
        poly=translate(poly,g[3]-c.x,g[4]-c.y)
    add(poly,kind,a['osm_id'],a.get('name',''),a.get('levels'),a.get('place',place))
print('classified',len(osm),len(removed),len(station_parts))
# Water centre lines carry no measured widths. Trim the banks at the campus.
rivers=[];wet=[]
for i,a in enumerate(raw['water']):
    line=LineString(a['pts_m'])
    width=[49,45,44,17,21,12,27,32][i]
    for part in linear(line.intersection(extent).difference(inside.buffer(width*.51+.4))):
        if part.length<1:continue
        rivers.append({'id':a['osm_id'],'p':coords(part.coords),'w':width,'main':i==0})
        wet.append(part.buffer(width*.5))
# Satellite 03 shows the widened mouth and 04/05 show the narrow field drains.
for width,pts in [(32,[[-125,863],[-58,831],[-17,812],[42,817],[97,841]]),
 (8,[[476,-477],[469,-702],[447,-982],[430,-1322],[420,-1579]]),
 (5,[[481,-716],[1400,-732],[1567,-760]]),(7,[[-595,-964],[-339,-1005],[-268,-1098],[-84,-1041],[238,-978]]),
 (6,[[-1360,-1210],[-1160,-1145],[-804,-1044]]),(5,[[950,-426],[946,-603],[987,-788]])]:
    line=LineString(pts).intersection(extent).difference(inside.buffer(width))
    for part in linear(line):
        rivers.append({'id':'image','p':coords(part.coords),'w':width})
        wet.append(part.buffer(width*.5))
water=unary_union(wet)
net=read(data/'campus-roads.json')
roads,asphalt,junctions=paths(water)
roadArea=unary_union(asphalt)
rails=[]
for a in raw['railways']:
    for seg in linear(LineString(a['pts_m']).intersection(extent.buffer(134))):
        rails.append({'id':a['osm_id'],'metro':a['railway']=='subway','p':coords(seg.coords)})
def chain(ids):
    points=[]
    for i in ids:
        rev=i<0
        seq=raw['railways'][abs(i)]['pts_m']
        if rev:seq=seq[::-1]
        if points:assert points[-1]==seq[0]
        points+=seq[1:] if points else seq
    return coords(LineString(points).intersection(extent.buffer(134)).coords)
main=chain([0,20,21])
line2=chain([-16,-4,-2,-19,-24,-23,-22])
# Move the entire station throat and keep the existing east viaduct fixed.
def corridor(line):
    out=[]
    for x,y in line:
        t=max(0,min(1,(y-955)/383))
        t=t*t*(3-2*t)
        out.append([x-t*98.03,y-t*29.45])
    return coords(out)
main=corridor(main)
line2=corridor(line2)
sub=[r for r in rails if r['metro']]
for r in rails:
    if r['metro']:
        off=sub.index(r)*5.6
        r['p']=[[x+off,y] for x,y in [(-1810,670),(-1550,950),(-1200,1315),(-1050,1480),(-814,1758)]]
    else:r['p']=corridor(r['p'])
trackArea=unary_union([LineString(a['p']).buffer(6.7) for a in rails if not a['metro']])
# Clip obsolete, encroaching outlines at the calibrated road reserves.
tracks=[(-150,1087,36.5,84.39,.018),(-1330,-244,38,53,-.39),(-1446,-570,42,60,.20),(466,1440,24,73,0)]
pads=[rotate(LineString([(x,y-d/2),(x,y+d/2)]).buffer(r+9),a,use_radians=True) for x,y,r,d,a in tracks]
approach=rotate(box(-1050-217,1480-95,-1050+217,1480+95),-42.405,origin=(-1050,1480))
clear=unary_union([roadArea.buffer(.75),trackArea,water,inside,approach]+pads+[Polygon(x['p']) for x in station_parts])
initial_osm=osm.copy();osm.clear();solids=[Polygon(x['p']) for x in station_parts]
excluded=[]; adjusted=[]
prior=[]
for b in sorted(initial_osm,key=lambda v:v['id'] not in single):
    shape=Polygon(b['p']).buffer(0)
    remainder=shape.difference(clear)
    for g in prior:
        if remainder.intersects(g):remainder=remainder.difference(g.buffer(.18))
    geom=max(pieces(remainder,'Polygon'),key=lambda g:g.area,default=None)
    if geom is None or geom.area<max(26,.36*shape.area):
        excluded.append(b['id']);continue
    if geom.area<shape.area-.02:adjusted.append(b['id'])
    if b['id'] in single or b['id']==1119702619:prior.append(geom)
    add(geom,b['type'],b['id'],b.get('name',''),b['f'] if b.get('levelsOSM') else None,b.get('zone',''))
blocked=unary_union([clear,inside.buffer(3),water.buffer(1.6)]+solids);blocked=blocked.buffer(.11)
# These are roof traces from the registered z17 frames. Each [E,N,length,depth,yaw°]
# is editable, and each new outline is checked against imagery neighbours and OSM.
def trace(code,kind,rows):
    for j,row in enumerate(rows):
        poly=draw(*row)
        if not extent.contains(poly.centroid):continue
        remainder=poly.difference(blocked)
        for other in new:
            if remainder.intersects(other):remainder=remainder.difference(other.buffer(.65))
        if remainder.is_empty:continue
        target=max(pieces(remainder,'Polygon'),key=lambda k:k.area)
        if target.area<.55*poly.area:continue
        if len(target.interiors):
            # An outline containing another building cannot be serialized as a simple ring.
            from shapely.ops import split
            while len(target.interiors):
                pt=Polygon(target.interiors[0]).representative_point()
                target=max(split(target,LineString([(pt.x,-3000),(pt.x,3000)])).geoms,key=lambda g:g.area)
            if target.area<poly.area*.46:continue
        new.append(target)
        add(target,kind,code+'-'+str(j+1))
new=[]
# Ground controls read from z17. Coordinates are footprint centres, not image
# roof centres. Keep the shop forecourt free of inherited tree placements.
trace('02-jiuli','mall',[(-542,-258,77,26,78),(-496,-221,53,27,-12),(-515,-295,52,24,-12),
                         (-499,-259,35,19,72),(-466,-241,31,13,72)])
trace('add-yixin','school',[(-561,-202,34,16,6),(-626,-208,87,21,6),(-678,-259,42,19,90),(-619,-273,54,17,5)])
trace('add-corner','mall',[(-315,141,35,12,48),(-287,188,37,13,45),(-333,107,38,15,72)])
trace('add-wealth','office',[(-1118,1128,44,37,47)])
trace('add-training','school',[(624,-214,76,30.83,-16),(697,-236,68,31.96,-16),(695,-312,50,24,0),(595,-324,78,32.95,72)])
trace('add-haier','office',[(-620,1580,63,31,-43),(-572,1511,55,31,-43)])
trace('add-yingbin','podium',[(-1550,950,25,7,46),(-1519,928,17,6,46)])
trace('add-siji','midrise',[(-544,1346,57,15,-5),(-465,1335,53,14,1),(-491,1304,48,14,1),(-501,1372,53,15,0),(-513,1301,46,14,-3)])
trace('add-tianyi','school',[(345,y,72,18,2) for y in [1305,1348,1390,1427,1471,1508]]+[(397,1422,126,12,90),(561,1380,88,17,0),(569,1304,95,16,0)])
trace('add-jinjian','factory',[(853,-69,104,42,-11),(941,-54,85,44,-9)])
trace('add-saiying','factory',[(1133,207,76,39,-9),(1236,235,94,38,-3)])
# The elongated roof across the avenue north of the entrance court is
# visible in frame 02. Keep it low and separate from the residential towers.
trace('02-shops','podium',[(-351,37,61,21,72),(-384,58,27,16,0)])
trace('02-shanhe','midrise',[
 (-638,378,45,15,-4),(-598,345,48,15,-4),(-639,317,49,16,-4),(-558,310,46,15,-4),(-637,263,47,16,-3),
 (-564,255,47,16,-4),(-512,273,54,16,-4),(-467,231,52,15,-4),(-447,198,52,16,-6),(-381,161,45,15,-6),
 (-354,120,47,16,-6),(-442,143,49,16,-5),(-487,98,50,16,-5),(-382,97,44,16,-3),(-433,63,50,17,-4),
 (-487,36,46,16,-5),(-439,5,49,16,-4),(-547,197,50,14,-2),(-631,198,43,14,5),
 (-628,148,50,14,5),(-559,149,51,14,5),(-492,152,41,14,3),(-636,94,47,14,5),(-561,96,51,14,5),
 (-635,42,51,14,5),(-564,45,48,13,5),(-532,3,43,13,5),(-430,-35,52,14,-5),(-392,-63,37,14,5),(-436,-93,49,15,6),(-399,-107,35,14,6)])
trace('02-garden','midrise',[(x,y,43,12,5) for y in (-29,-62,-95,-128,-161) for x in (-664,-605,-545,-496)])
trace('02-west','tower',[(-217,423,56,16,7),(-194,372,61,16,5),(-126,393,53,16,4),(-243,303,60,16,7),
 (-202,280,51,15,10),(-168,330,48,16,6),(-315,351,54,17,1),(-283,292,53,17,0),(-107,343,48,17,7),
 (-127,461,51,16,5),(-266,261,45,14,7),(-161,413,46,16,6)])
trace('03-dongwang','tower',[
 (-458,430,43,20,2),(-397,406,47,20,3),(-515,466,46,19,1),(-455,469,46,19,1),(-384,463,48,19,1),
 (-555,502,48,18,3),(-490,516,47,19,3),(-425,521,46,20,2),(-356,518,46,20,2),
 (-471,579,46,21,1),(-405,583,48,21,1),(-338,571,46,19,2),(-272,556,46,19,2),
 (-423,628,42,22,2),(-358,628,44,21,2),(-297,622,47,21,2),
 (-373,676,45,21,2),(-314,690,43,21,2),(-477,553,43,16,2)])

trace('02-southwest','tower',[(x,y,62,16,5) for y,xx in [(-342,[-655,-574,-491]),(-385,[-661,-578,-481]),(-424,[-666,-580,-493])] for x in xx])
trace('02-homes','tower',[(x,y,70,17,-3 if y>-490 else 12) for x in [-1060,-989,-894,-831]
 for y in [-253,-325,-390,-455,-538]]+[(x,y,62,16,4) for x in [-1266,-1190,-1117] for y in [-446,-499,-554]])
trace('02-river','tower',[(x,y,66,16,7) for x in [-915,-845,-784] for y in [322,376,424,468,530]]+
 [(x,y,61,15,5) for x in [-1336,-1266,-1192,-1132] for y in [295,338,387,431,494]])
trace('02-campus','school',[(-1427,-445,97,20,2),(-1376,-481,69,20,4),(-1367,-520,67,20,5),
 (-1350,-569,84,18,6),(-1431,-473,38,17,89),(-1082,-330,43,15,1)])
trace('03-school','school',[(-184,1224,48,34,1),(20,1182,68,16,0),(27,1149,66,16,0),(27,1109,67,15,0),
 (26,1063,68,16,0),(20,1010,61,19,0),(27,945,67,16,1),(82,998,80,15,90),
 (132,980,68,14,90),(-60,1004,63,50,-1),(134,1165,99,16,0),(141,1107,89,14,0),
 (146,1065,86,14,0),(231,1130,113,17,90),(167,1198,93,15,1),(73,1140,92,13,90)])
trace('03-bank','podium',[(171,754,130,18,-6),(169,716,140,17,-6),(105,738,55,15,84),(247,729,61,15,84),
 (454,648,62,33,-7),(-249,853,46,23,-42),(63,1360,100,15,1)])

trace('04-park','factory',[(1099,-297,95,48,-2),(1233,-313,136,78,-4),(1386,-340,125,130,-3),
 (1240,-413,100,44,0),(1470,137,29,67,2),(1015,88,71,25,-4),(1048,411,34,74,-6)])
trace('05-village','village',[(x,y,20,10,11) for x,y in [(-1107,-860),(-1083,-851),(-1057,-846),
 (-1018,-873),(-1085,-886),(-400,-909),(-426,-923),(-363,-903),(-380,-959),(-349,-972),
 (-311,-1028),(-267,-1106),(-198,-1183),(-106,-1157),(531,-1230),(571,-1221),(615,-1188),
 (634,-1200),(562,-1273),(601,-1313),(642,-1306),(660,-1320),(675,-1295)]])
# Plant continuous verge trees and riparian groves only on free ground.
avoid=unary_union([blocked]+new)
trees=[];keys=set()
from shapely import prepare
prepare(avoid)
def plant(x,y,h):
    cell=round(x/6),round(y/6)
    if any(((x-cx)/rx)**2+((y-cy)/ry)**2<1 for cx,cy,rx,ry in [(-150,1087,62,112),(-1330,-244,55,79),(-1446,-570,57,88)]):return
    if ((x+350)/87)**2+((y+780)/62)**2<1 or ((x+1050)/86)**2+((y+780)/53)**2<1:return
    if cell not in keys and w-230<x<e and s<y<n+285 and not avoid.contains(Point(x,y)):
        keys.add(cell);trees.append([round(x,1),round(y,1),round(h,1)])
for seg in roads:
    if seg['w']<8:continue
    line=LineString([p[:2] for p in seg['p']])
    for side in [-1,1]:
        verge=line.offset_curve(side*(seg['w']/2+5.8))
        for j in range(5,int(verge.length),15):
            p=verge.interpolate(j);plant(p.x,p.y,rng.uniform(5.2,8.7))
for row in rivers:
    line=LineString(row['p'])
    for side in [-1,1]:
        fringe=line.offset_curve(side*(row['w']/2+13))
        for j in range(0,int(fringe.length),8 if row['w']>=30 else 18):
            p=fringe.interpolate(j);plant(p.x+rng.uniform(-5,5),p.y+rng.uniform(-5,5),rng.uniform(5,11))
for b in osm+supp:
    if b['type'] not in ['tower','school','office','midrise']:continue
    x,y,L,D,angle=b['rect']
    for j in range(7):
        u=rng.uniform(-L*.58,L*.58);v=(D*.5+rng.uniform(5,17))*rng.choice([-1,1])
        plant(x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),rng.uniform(5.5,9.4))
# Fill tree groups close to the school, the bridge approach and along housing paths.
for x,y,wx,wy,count in [(-350,190,330,400,900),(-517,-328,352,169,560),
        (-252,856,490,176,760),(-58,547,330,130,610),(-922,1336,403,260,450),
        (1108,-294,304,130,300),(264,706,348,101,260)]:
    for i in range(count):
        plant(x+rng.uniform(-wx,wx),y+rng.uniform(-wy,wy),rng.uniform(6.4,13))
for i in range(1650):
    x=rng.uniform(w,e);y=rng.uniform(s,-630)
    if x>500 and y>-775:continue
    plant(x,y,rng.uniform(4,8))
allbuild=osm+supp
gates=net['gates']
def near_gate(x,y):
    for gx,gz,a,half in [(75.9,411,0,42),(*gates['westgate'],-1.39,23),(*gates['northgate'],-2.4,17)]:
        u=(x-gx)*cos(a)+(y+gz)*sin(a)
        v=(x-gx)*sin(a)-(y+gz)*cos(a)
        if abs(u)<half+16 and -17<v<52:return True
    return False
trees=[t for t in trees if not any((t[0]-j['e'])**2+(t[1]-j['n'])**2<24**2 for j in junctions)]
trees=[t for t in trees if not near_gate(*t[:2]) and not (-570<t[0]<-421 and -320<t[1]<-188) and not (-706<t[0]<-598 and -299<t[1]<-207)]
for b in allbuild:
    adjust(b)
    if b['id']==1017714048:
        b.update(f=5,h=20,levelsOSM=True,basis='OSM building:levels=5，教学层高按 4 米估算')
places=make_places(allbuild)
for pl in places:
    if pl['id'] not in ('station','tuoshan','xieshan'):assert pl['count'],pl['name']
# Every clipping decision can be rechecked from the source OSM ids.
assert len(set(b['id'] for b in allbuild))==len(allbuild)
assert all(not Polygon(p['p']).intersects(inside) for p in station_parts)

report={'origin':raw['origin_lonlat'],'metresPerDegree':raw['metres_per_degree'],'bounds':bounds,
        'inputCounts':raw['counts'],'campusRemoved':removed,'campusConflicts':sum(Polygon(b['p']).intersects(inside) for b in allbuild),
        'osmBuildings':len(osm),'stationParts':len(station_parts),'traced':len(supp),'tracedByFrame':Counter('controls' if r['id'].startswith('add-') else r['id'][:2] for r in supp),
        'landmarks':len(places),'parcelCounts':{pl['name']:pl['count'] for pl in places},'types':Counter(b['type'] for b in allbuild),'osmLevels':sum(bool(b.get('levelsOSM')) for b in allbuild),
        'roads':len(roads),'junctionCount':len(junctions),'osmBuffer':len(buffer_ids),'retired':retired,'roadReserveRemoved':excluded,'outlineAdjusted':adjusted,'railSegments':len(rails),'trees':len(trees)}
assert report['campusConflicts']==0 and len(osm)+len(removed)+len(station_parts)+len(retired)+len(excluded)==992+len(buffer_ids)
write('xidong.json',{'places':places,'junctions':junctions,'bounds':[w,s,e,n],'buildings':allbuild,'station':station_parts,'rivers':rivers,
                     'roads':roads,'rails':rails,'main':main,'second':line2,'trees':trees})
write('xidong-audit.json',report)
shutil.copyfile(base,data/'xidong-base.jpg')
print({k:v for k,v in report.items() if not isinstance(v,(list,dict))})

