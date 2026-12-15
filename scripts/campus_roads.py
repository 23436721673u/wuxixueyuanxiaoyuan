"""Build joined roadway, curb and paving polygons in the campus metre grid."""
from pathlib import Path
import json, math
import numpy as np
import cv2

ROOT=Path(__file__).resolve().parents[1]
# Pixel coordinates on the 685 x 760 north-up overview of the v5 z18 tile.
NETWORK=[
 ('滨江大道',11,[(119,435),(167,430),(214,442),(269,444),(333,442),(422,442),(528,442),(600,442),(667,454)]),
 ('镜湖路',10,[(269,444),(278,390),(292,340),(311,284),(325,255),(345,236),(383,225),(436,224),(480,229),(505,244),(522,269),(540,301),(550,329),(544,369),(533,400),(528,442)]),
 ('月湖路',10,[(108,647),(136,547),(166,444),(183,390),(203,317),(220,275),(249,242),(293,203),(338,155),(385,97)]),
 ('教学西环',10,[(269,444),(269,491),(267,545),(276,563),(305,570),(376,570)]),
 ('教学东环',10,[(422,570),(485,570),(508,565),(521,547),(528,525),(528,442)]),
 ('南门西车道',10,[(373,655),(373,629),(375,573),(375,517),(375,451),(369,442)]),
 ('南门东车道',10,[(423,655),(423,624),(422,570),(422,505),(422,449),(428,442)]),
 ('西门接线',7,[(126,420),(156,425),(166,430),(167,440),(190,442),(214,442)]),
 ('北门接线',7,[(399,21),(391,44),(370,77),(385,97)]),
 ('东门接线',7,[(528,442),(596,442),(667,454),(681,460)]),
 ('梅园支路',7,[(528,442),(529,491),(528,525),(527,571),(536,585),(574,588),(596,581)]),
 ('体育馆支路',7,[(548,326),(581,326),(604,324),(620,312),(649,309),(678,315)]),
 ('科教中心支路',6.5,[(528,494),(576,494),(596,499),(615,506)]),
 ('南区生活路',6.5,[(166,444),(191,451),(229,454),(269,456)]),
 ('南区食堂路',6.5,[(136,547),(176,552),(201,549)]),
 ('李园南巷',6.5,[(182,390),(221,402),(267,416)]),
 ('李园中巷',6.5,[(203,317),(249,329),(291,341)]),
 ('李园北巷',6.5,[(228,263),(259,280),(311,295)]),
 ('李园横路',6.5,[(266,230),(293,253),(311,261),(325,255)]),
 ('李园北支路',6.5,[(309,187),(334,209),(352,223)]),
 ('李园纵路',6.5,[(215,442),(228,394),(245,340),(259,286),(274,254)]),
 ('梅园南路',6.5,[(423,630),(493,630),(546,633),(595,635),(615,628)]),
 ('南门中轴步道西',3.4,[(382,627),(382,572),(382,530)]),
 ('南门中轴步道东',3.4,[(414,627),(414,572),(414,530)]),
 ('西庭院',3,[(269,501),(289,501),(303,507),(325,507),(331,491),(353,492)]),
 ('东庭院',3,[(422,504),(449,504),(461,514),(482,505),(507,507),(528,505)]),
 ('湖北步道',3,[(338,286),(378,275),(412,284),(454,282),(478,291),(499,308)]),
 ('锡山大道',22,[(-15,714),(69,689),(160,670),(251,659),(325,653),(398,654),(531,656),(634,660),(699,661)]),
 ('新韵北路',22,[(36,723),(65,652),(90,559),(117,462),(145,372),(166,309),(185,263),(222,221),(273,170),(325,117),(384,59)]),
 ('东翔路',20,[(361,-15),(397,20),(455,71),(516,127),(577,183),(633,235),(689,286)]),
 ('锡东大道',22,[(694,411),(677,473),(654,532),(632,604),(623,644),(648,698),(681,754)])]
def generate():
    read=lambda p:json.loads(p.read_text(encoding='utf8'))
    geo=read(ROOT/'data/survey.json');lon,lat=geo['originLonLat'];ex,ny=geo['metresPerDegree']
    bbox=read(ROOT/'wuxi_campus_ref_v5/satellite/01_campus_full_z18.json')['bbox_wgs84']
    merc=lambda x:math.asinh(math.tan(math.radians(x)))
    def metric(u,v):
        lo=bbox['lon_min']+u/685*(bbox['lon_max']-bbox['lon_min'])
        my=merc(bbox['lat_max'])+v/760*(merc(bbox['lat_min'])-merc(bbox['lat_max']))
        return [round((lo-lon)*ex,2),round((lat-math.degrees(math.atan(math.sinh(my))))*ny,2)]
    streets=[dict(name=n,width=w,points=[metric(*p) for p in line]) for n,w,line in NETWORK if w<15]
    # Perimeter avenues are rendered only once by the shared district graph.
    next(a for a in streets if a['name']=='北门接线')['points'][:2]=[[57,-492],[32.68,-443.04]]
    lake=read(ROOT/'data/plan-traces.json')['lake'];centre=np.mean(lake,axis=0)
    shore=[[round(x+(x-centre[0])*.04,2),round(-y-(y-centre[1])*.04,2)] for x,y in lake]
    streets.append(dict(name='明湖环湖步道',width=3,points=shore+shore[:1]))
    # OSM provides the paired carriageways on Xishan and Xidong avenues.
    # Use their actual vertices inside the surveyed region.
    osm=read(next((ROOT/'wuxi_campus_ref_v5/osm').glob('*.geojson')))['features']
    for road in streets:
        matches=[f for f in osm if f['properties'].get('name')==road['name'] and f['geometry']['type']=='LineString']
        if not matches:continue
        # Surveyed centreline remains continuous. Snap to the middle of the two OSM carriageways where both are recorded.
        lines=[np.array([[(x-lon)*ex,(lat-y)*ny] for x,y in f['geometry']['coordinates']]) for f in matches]
        for i,pt in enumerate(road['points']):
            hits=[]
            for l in lines:
                ab=l[1:]-l[:-1];t=np.clip(np.sum((pt-l[:-1])*ab,axis=1)/np.maximum(1e-8,np.sum(ab*ab,axis=1)),0,1)
                q=l[:-1]+ab*t[:,None];k=np.argmin(np.linalg.norm(q-pt,axis=1))
                if np.linalg.norm(q[k]-pt)<20:hits.append(q[k])
            if len(hits)>=2:road['points'][i]=np.mean(hits,axis=0).round(2).tolist()
    scale=2;origin=np.array([-580,-615]);shape=(2520,2380)
    layers={k:np.zeros(shape,np.uint8) for k in ['road','curb','walk','median']}
    def stroke(mask,p,w):cv2.polylines(mask,[np.int32(np.round((np.array(p)-origin)*scale))],False,255,max(1,round(w*scale)),cv2.LINE_8)
    for r in streets:
        w=r['width'];p=r['points']
        if w<5:stroke(layers['walk'],p,w);continue
        stroke(layers['road'],p,w);stroke(layers['curb'],p,w+.65);stroke(layers['walk'],p,w+4.8)
        if w>=18:stroke(layers['median'],p,1.9)
    layers['walk'] &= ~layers['curb'];layers['curb'] &= ~layers['road'];layers['road'] &= ~layers['median']
    def rings(mask):
        cs,h=cv2.findContours(mask,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE);out=[]
        def poly(c):return (cv2.approxPolyDP(c,1.35,True).reshape(-1,2)/scale+origin).tolist()
        for i,c in enumerate(cs):
            if h[0,i,3]>=0 or cv2.contourArea(c)<4:continue
            outer=poly(c)
            if len(outer)<3:continue
            holes=[poly(cs[j]) for j in range(len(cs)) if h[0,j,3]==i and cv2.contourArea(cs[j])>4]
            out.append([outer]+[p for p in holes if len(p)>2])
        return out
    obj=dict(streets=streets,surfaces={k:rings(v) for k,v in layers.items()},gates={k:metric(*v) for k,v in {'westgate':(140,422),'northgate':(370,77),'eastgate':(671,455)}.items()})
    (ROOT/'data/campus-roads.json').write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf8')
if __name__=='__main__':generate()

