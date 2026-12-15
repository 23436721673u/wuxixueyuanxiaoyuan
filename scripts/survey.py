"""Register OSM metres and plan 01, select footprints and expose the audit data."""
import json
import math
import re
from pathlib import Path
import cv2
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
def metres(p):
    return [round(75.9+(p[0]-310)*1.62,2),round(-210.7-(p[1]-432)*1.60,2)]
def pixel(p):
    return [(p[0]-75.9)/1.62+310,(-p[1]-210.7)/1.60+432]
def within(point,poly):
    return cv2.pointPolygonTest(np.array(poly,np.float32),tuple(map(float,point)),False)>=0
def dump(name,obj):
    (ROOT/'data'/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf8')
def prepare(html,features,plan):
    source=re.search(r',y=(\[\{i:.*?\}\])\}\)\);function x',html)[1]
    rows=json.loads(re.sub(r'([,{])([A-Za-z]+):',r'\1"\2":',source).replace('`','"'))
    osm={f['properties']['osm_id']:f for f in features.values() if f['properties']['kind']=='building'}
    plan_boundary=[[17,575],[57,428],[102,284],[112,196],[296,2],[321,0],[614,255],[614,294],[600,389],[541,571],[502,585],[302,585],[105,606],[5,608]]
    boundary=list(map(metres,plan_boundary))
    base=np.array(plan.convert('RGB').resize((1300,1300)),int)
    mask=(np.max(abs(base-np.array([163,193,217])),axis=2)<16).astype(np.uint8)*255
    mask=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))
    outlines,_=cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    lake_outline=next(c for c in outlines if cv2.pointPolygonTest(c,(660.,550.),False)>=0)
    lake=[metres(v[0]/2) for v in cv2.approxPolyDP(lake_outline,1.6,True)]
    planned=[[441,384],[505,385],[530,401],[514,450],[497,451],[491,488],[483,508],[439,508]]
    planning=list(map(metres,planned))
    # Centres and orientations digitized from the legible dormitory labels in 01.
    halls={'李园拾壹号':(260,81,-46),'李园拾号':(298,111,-46),'李园玖号':(223,120,-46),
           '李园捌号':(215,214,18),'李园柒号':(270,151,-47),'李园陆号':(250,177,-47),
           '李园伍号':(175,175,42),'李园肆号':(134,260,17),'李园叁号':(189,279,17),
           '李园贰号':(172,321,17),'李园壹号':(123,306,17),'教师公寓':(194,148,42),
           '梅园壹号':(429,544,0),'梅园贰号':(481,544,0),'梅园叁号':(510,497,17),'梅园餐厅':(517,469,17)}
    def drawn(name,uid,oid=None):
        u,v,angle=halls[name];a=math.radians(angle)
        coords=[(-17,-10),(17,-10),(17,10),(-17,10),(-17,5),(11,5),(11,-5),(-17,-5)]
        if name in ['教师公寓','梅园餐厅']:coords=[(-15,-10),(15,-10),(15,10),(-15,10)]
        poly=[metres([u+x*math.cos(a)-y*math.sin(a),v+x*math.sin(a)+y*math.cos(a)]) for x,y in coords]
        floors=3 if '餐厅' in name else 6
        return dict(i=uid,osm=oid,area=round(cv2.contourArea(np.float32(poly))),name=name,
                    cat='dining' if '餐厅' in name else 'dorm',floors=floors,c=metres([u,v]),pts=poly,
                    footprintBasis='01 总平面图定位与庭院体量近似描绘',heightBasis='据照片与类型估算，未测绘')
    retained=[]
    skipped=set()
    for row in rows:
        center=row['c']
        if row['i']==32:row.update(name='教师公寓',cat='dorm')
        if row['name'] in halls:
            retained.append(drawn(row['name'],row['i'],row['osm']));continue
        if not row['name'] and (pixel(center)[0]>425 or row['i'] in [33,50,51]):
            skipped.add(row['osm']);continue
        if not within(center,boundary) or within(center,lake) or within(center,planning):continue
        if row['cat']=='dorm':row['floors']=6
        if row['cat']=='teach':row['floors']=5 if center[1]<120 else 4
        row['heightBasis']='按参考照片与体量估算；非测绘高度'
        retained.append(row)
    for k,name in enumerate(halls):
        if not any(b['name']==name for b in retained):retained.append(drawn(name,300+k))
    # Actual origin of the supplied local-metre map, recovered using OSM polygon vertices.
    pairs=[]
    for b in rows:
        f=osm.get(b['osm'])
        if not f:continue
        ring=np.array(f['geometry']['coordinates'][0][:-1])
        if len(ring)==len(b['pts']):
            pairs.append([*ring.mean(axis=0),*np.mean(b['pts'],axis=0)])
    pairs=np.array(pairs)
    sx,tx=np.polyfit(pairs[:,0],pairs[:,2],1);sy,ty=np.polyfit(pairs[:,1],pairs[:,3],1)
    residual=np.hypot(pairs[:,0]*sx+tx-pairs[:,2],pairs[:,1]*sy+ty-pairs[:,3])
    eligible=[]
    raster=np.zeros((1300,1300),np.uint8);land=raster.copy()
    def paint(img,poly):cv2.fillPoly(img,[np.int32(np.round(np.array([pixel(p) for p in poly])*2))],1)
    paint(land,boundary)
    represented={b['osm'] for b in retained}
    for oid,f in osm.items():
        poly=[[round(x*sx+tx,2),round(y*sy+ty,2)] for x,y in f['geometry']['coordinates'][0][:-1]]
        center=list(np.mean(poly,axis=0))
        if oid in skipped or not within(center,boundary) or within(center,lake) or within(center,planning):continue
        eligible.append(oid)
        if oid not in represented:
            area=abs(cv2.contourArea(np.float32(poly)));idx=1000+len(retained)
            retained.append(dict(i=idx,osm=oid,area=round(area),name='',cat='misc',floors=2,c=center,pts=poly,heightBasis='未具名建筑按低层体量估算'))
    # v7 updates use 48 for storeys and registered image 20 for roof envelopes.
    for row in retained:
        name=row['name']
        if name in ['桃园餐厅','李园餐厅','梅园餐厅']:
            row.update(floors=3,heightBasis='v7 三层，层高按同类公共建筑估算')
        if name in ['梅园贰号','梅园叁号']:
            row.update(floors=6 if name=='梅园贰号' else 15,heightBasis='48 号提供组团层数，塔楼与编号对应推定')
        if name=='图书馆':row.update(floors=6,heightBasis='按用户提供的六层形制重建，坡度与绝对高度估算')
        if name=='科创楼':row.update(floors=6,heightBasis='按用户提供的纠偏说明为六层，单层高度估算')
        if name=='教师公寓':row.update(name='北区宿舍（编号待核）')
        if name=='李园贰号':row.update(name='教师公寓（李园二号）')
        if name=='大学生活动中心':row.update(floors=3,modelHeight=13.5,heightBasis='51 号与周边楼高推定约 12～15 米')
    def tile_to_local(stem,size):
        meta=json.loads(next((ROOT/'wuxi_campus_ref_v5/satellite').glob(stem+'*.json')).read_text(encoding='utf8'))
        bounds=meta['bbox_wgs84'];my=lambda lat:math.asinh(math.tan(math.radians(lat)))
        def point(u,v):
            lon=bounds['lon_min']+u/size[0]*(bounds['lon_max']-bounds['lon_min'])
            lat=math.degrees(math.atan(math.sinh(my(bounds['lat_max'])+v/size[1]*(my(bounds['lat_min'])-my(bounds['lat_max'])))))
            return [round(lon*sx+tx,2),round(lat*sy+ty,2)]
        return point
    se=tile_to_local('04_', (595,760));full=tile_to_local('01_campus_full_z18',(685,760))
    lib=tile_to_local('02_', (760,713))
    for row in retained:
        if row['name']=='体育馆':
            row['pts']=[full(*p) for p in [(544,378),(590,378),(590,408),(544,408)]]
            row.update(c=full(567,393),area=round(abs(cv2.contourArea(np.float32(row['pts'])))),footprintBasis='v5 卫星 01 与 05；区分主馆屋盖、北广场和西看台')
        if row['name']=='图书馆':
            row['c']=lib(392,417)
            row['pts']=[[round(row['c'][0]+43*math.cos(t),2),round(row['c'][1]+40*math.sin(t),2)] for t in np.arange(64)*math.tau/64]
            row['area']=round(math.pi*43*40);row['footprintBasis']='v5 卫星 02 圆鼓投影估绘'
    controls=[(386,286),(400,291),(414,302),(433,303),(451,298),(473,309),(484,328),(493,343),(497,367),(492,387),(480,404),(470,408),(455,402),(444,398),(435,409),(421,420),(392,419),(378,430),(363,428),(355,416),(353,399),(345,384),(337,375),(353,377),(372,370),(388,355),(398,339),(396,322),(400,309),(396,297)]
    curve=np.array([full(*p) for p in controls])
    for _ in range(2):
        nxt=np.roll(curve,-1,axis=0);curve=np.stack((.75*curve+.25*nxt,.25*curve+.75*nxt),axis=1).reshape(-1,2)
    lake=curve.round(2).tolist()
    additions=[
        (710,'科教中心北楼',5,[(232,236),(364,232),(367,279),(233,282)]),
        (711,'科教中心南楼',5,[(232,330),(335,330),(335,435),(232,435),(232,361),(258,361),(258,405),(306,405),(306,355),(232,355)]),
        (712,'协同创新中心',14,[(461,98),(584,138),(561,254),(519,278),(454,252),(442,219)]),
        (713,'智能制造工程实训中心',3,[(360,113),(412,113),(411,131),(375,134),(375,163),(412,162),(411,183),(359,183)])]
    for uid,name,floors,outline in additions:
        pts=[se(*v) for v in outline];mom=cv2.moments(np.float32(pts))
        center=[mom['m10']/mom['m00'],mom['m01']/mom['m00']]
        retained.append(dict(i=uid,name=name,cat='public',osm=None,floors=floors,c=center,pts=pts,
            modelHeight=floors*4.1,area=round(abs(mom['m00'])),footprintBasis='v5 卫星 04 屋面解译，基底位置与功能推定',
            heightBasis='依卫星影像估算，主楼按14层，科研楼5层；48号项目级数据独立保留'))
    mei={
      42:[(428,307),(509,332),(486,392),(411,368)],
      45:[(367,401),(462,423),(453,469),(405,482),(349,458)],
      58:[(136,505),(264,503),(262,531),(171,533),(171,550),(259,551),(257,581),(134,582)],
      44:[(275,549),(337,549),(336,533),(404,515),(410,571),(362,588),(276,584)]}
    for row in retained:
        if row['i'] in mei:
            pts=[se(*p) for p in mei[row['i']]];m=cv2.moments(np.float32(pts))
            row.update(pts=pts,c=[m['m10']/m['m00'],m['m01']/m['m00']],area=round(m['m00']),footprintBasis='v5 卫星 04 逐栋估绘；梅园楼号与用途沿用近邻关系推定')
    from scripts.elevations import campus
    campus(retained)
    for row in retained:paint(raster,row['pts'])
    audit={'sourceOSM':len(osm),'eligibleOSM':len(eligible),'representedOSM':len(set(eligible)&{r['osm'] for r in retained}),'modeledFootprints':len(retained),'planBoundaryAreaM2':round(land.sum()*1.62*1.6/4),'footprintAreaM2':round((raster*land).sum()*1.62*1.6/4),'osmToBaseMedianResidualM':round(float(np.median(residual)),3),'metresPerDegree':[sx,sy],'originLonLat':[-tx/sx,-ty/sy],'excludedIds':sorted(set(osm)-set(eligible))}
    from PIL import Image, ImageDraw
    overlay=plan.convert('RGB').resize((1300,1300));d=ImageDraw.Draw(overlay)
    for poly,color in [(b['pts'],'#e3342c') for b in retained]+[(boundary,'#db8900'),(lake,'#006ceb'),(planning,'#a833bc')]:
        xy=[tuple(2*v for v in pixel(p)) for p in poly];d.line(xy+[xy[0]],fill=color,width=3)
    satellite=Image.open(ROOT/'wuxi_campus_ref_v5/satellite/01_campus_full_z18.jpg').convert('RGB')
    tracer=ImageDraw.Draw(satellite)
    def image_point(p):
        lon=(p[0]-tx)/sx;lat=(p[1]-ty)/sy
        merc=lambda latitude:math.asinh(math.tan(math.radians(latitude)))
        return ((lon-120.46)/.011*satellite.width,(merc(31.5902)-merc(lat))/(merc(31.5902)-merc(31.5798))*satellite.height)
    for outline,colour in [(b['pts'],'#ffb743') for b in retained]+[(lake,'#5de2f1')]:
        points=[image_point(p) for p in outline];tracer.line(points+points[:1],fill=colour,width=3)
    (ROOT/'review').mkdir(exist_ok=True);satellite.save(ROOT/'review/卫星叠合核对.jpg',quality=92)
    (ROOT/'review').mkdir(exist_ok=True);overlay.save(ROOT/'review/平面叠合核对.jpg',quality=92)
    for label,obj in [('buildings.json',retained),('survey.json',audit),('plan-traces.json',dict(lake=lake,boundary=boundary,planning=planning))]:dump(label,obj)
    return source,retained,lake,boundary
