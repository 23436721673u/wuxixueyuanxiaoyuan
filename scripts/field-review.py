"""Convert an OSM map response into a local evidence snapshot, or re-audit offline.
python scripts/field-review.py --osm osm-map.json
python scripts/field-review.py
Optional --images points to local reference screenshots, never included in the release.
"""
from pathlib import Path
import json,csv,argparse,math
from shapely.geometry import Polygon,LineString,Point
from shapely.ops import unary_union
from statistics import median
root=Path(__file__).resolve().parents[1]
read=lambda p:json.loads((root/p).read_text('utf-8-sig'))
d=read('data/xidong.json')
audit=read('data/xidong-audit.json')
parser=argparse.ArgumentParser()
parser.add_argument('--osm',type=Path)
parser.add_argument('--images',type=Path)
args=parser.parse_args()
out=root/'review';out.mkdir(exist_ok=True)
snapshot=root/'data/field-osm.json'
if args.osm:
    raw=json.loads(args.osm.read_text('utf8'))
    source={'source':'© OpenStreetMap contributors · ODbL 1.0','url':'https://api.openstreetmap.org/api/0.6/map.json?bbox=120.446,31.569,120.483,31.602','timestamp':raw.get('osm3s',{}).get('timestamp_osm_base') or raw.get('timestamp'),'footprints':{},'ways':[]}
    nodes={q['id']:[round((v-c)*k,2) for v,c,k in zip([q['lon'],q['lat']],audit['origin'],audit['metresPerDegree'])] for q in raw['elements'] if q['type']=='node'}
    for way in raw['elements']:
        if way['type']!='way':continue
        tags=way.get('tags',{})
        pts=[nodes[i] for i in way['nodes'] if i in nodes]
        if 'building' in tags and len(pts)>3:
            source['footprints'][str(way['id'])]=[pts,tags.get('building:levels'),tags.get('height')]
        if 'highway' in tags and tags.get('name') and len(pts)>1:source['ways'].append([tags['name'],pts])
    snapshot.write_text(json.dumps(source,ensure_ascii=False,separators=(',',':')),encoding='utf8')
ref=read(snapshot)
solar=read('data/field-imagery.json')
def table(p,rows):
    with (out/p).open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(rows)
evidence=root/'data/field-edges.json'
if args.images:
    # Compare expected edges to high-gradient areas of the registered reference images.
    # A projected roof and its shadow can both generate edges. Never infer height or
    # replace a footprint from a high score alone.
    import cv2 as cv,numpy as np
    results={}
    for key,item in solar.items():
        im=cv.imread(str(args.images/('freshmap'+key+'.jpg')),0)
        if im is None:raise IOError(key)
        M=np.linalg.inv(np.vstack((item['m'],[0,0,1])))
        dist=cv.distanceTransform(255-cv.Canny(cv.GaussianBlur(im,(3,3),0),56,115),cv.DIST_L2,3)
        for r in d['buildings']:
            pts=Polygon(r['p']).exterior
            xy=np.array([[v.x,-v.y,1.] for v in [pts.interpolate(k) for k in range(0,int(pts.length),3)]])@M.T
            u,v=xy[:,:2].round().astype(int).T
            if min(v)<96 or max(v)>960 or min(u)<15 or max(u)>1560:continue
            if str(r['id']) in results and results[str(r['id'])][1]<item['m'][0][0]:continue
            mpp=item['m'][0][0]
            results[str(r['id'])]=[key,mpp,round(float(np.mean(dist[v,u]*mpp<2.5)),3)]
    evidence.write_text(json.dumps(results,separators=(',',':')),encoding='utf8')
edges=read(evidence)
rows=[['模型ID','地块或楼名','东 E','北 N','模型层数','模型高 m','OSM层数','OSM高度','与OSM基底交并比','质心差 m','影像序号','轮廓附近2.5米有对比边缘的采样比','平面依据','高度依据']]
match=0;unchanged=0;covered=0;graded=0
for b in d['buildings']:
    key=str(b['id']);iou=drift=levels=h=''
    basis='补绘或推定'
    if key in ref['footprints']:
        match+=1
        points,levels,h=ref['footprints'][key]
        actual=Polygon(points).buffer(0);p=Polygon(b['p'])
        iou=round(p.intersection(actual).area/p.union(actual).area,4)
        drift=round(p.centroid.distance(actual.centroid),2)
        unchanged+=int(iou>=.99)
        if levels:graded+=1
        basis='OSM 轮廓' if iou>=.99 else 'OSM 轮廓经裁切或控点调整'
    shot,_,edge=edges.get(key,('','',''))
    covered+=int(bool(shot))
    rows.append([key,b.get('name') or b.get('zone',b['type']),*b['rect'][:2],b['f'],b['h'],levels,h,iou,drift,shot,edge,basis,b.get('basis','按用途估算')])
table('逐栋复核.csv',rows)
road_rows=[['模型道路','同名OSM段数','采样间隔 m','同名覆盖区间占模型全长比例','覆盖区间的中线至同名线中位距离 m','全线至同名线中位距离 m','复核依据']]
for r in d['roads']:
    parts=[LineString(v) for name,v in ref['ways'] if name==r['name']]
    if not parts:
        road_rows.append([r['name'],0,10,0,'','','按拓扑或卫星影像估绘，缺同名线'])
        continue
    line=LineString([v[:2] for v in r['p']])
    combined=unary_union(parts)
    intervals=[]
    for part in parts:
        dists=[line.project(Point(v)) for v in part.coords]
        intervals.append((min(dists),max(dists)))
    samples=[(k,combined.distance(line.interpolate(k))) for k in range(0,int(line.length),10)]
    overlap=[v for k,v in samples if any(lo<=k<=hi for lo,hi in intervals)]
    note='同名线止于站区附近，向东沿大成路的延长段按卫星及拓扑拟合，结构高度为估算' if r['name']=='新华路高架' else '参考双幅路与单线表达差异'
    road_rows.append([r['name'],len(parts),10,round(len(overlap)/len(samples),3),round(median(overlap),2) if overlap else '',round(median(v for k,v in samples),2),note])
table('道路对照.csv',road_rows)
loc=next(j for j in d['junctions'] if '润锡中路' in j['streets'] and '山河路' in j['streets'])
corners=sorted(set(tuple(a) for name,p in ref['ways'] if name=='山河路' for a in p if math.dist(a,[-1355,-103])<24))
assert len(corners)==4
m=solar['209']['m']
point=[836,513,1]
imageXY=[round(sum(a*b for a,b in zip(line,point))*sign,2) for line,sign in zip(m,[1,-1])]
result=dict(osmMatched=match,osmIoU99=unchanged,osmFloors=graded,osmSourceCount=len(ref['footprints']),modelCount=len(d['buildings']),edgeSamples=covered,
    note='影像边缘支持度计入道路、阴影等干扰，仅供排查。交并比不能证明现场精度。未提供实测楼高的条目保留估高。',
    runxi=dict(imagePixel=point[:2],imageEN=imageXY,osmNodes=corners,osmEN=[round(sum(v)/4,2) for v in zip(*corners)],modelEN=[loc['e'],loc['n']]))
(out/'field-review.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
print(result)

