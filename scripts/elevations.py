"""Load both user references. Heights include the architectural roof, not a second penthouse."""
from pathlib import Path
from math import atan2, degrees,hypot
import json
root=Path(__file__).resolve().parents[1]
ref=root/'wuxi_surroundings_ref'
def load(p):return json.loads(p.read_text(encoding='utf-8-sig'))
spec=load(ref/'building_heights_spec.json')
notes=(ref/'建筑高度与层数核查资料.md').read_text(encoding='utf-8-sig')
assert all(v in notes for v in ['梅园叁号','红豆财富广场','3F / 3F / 1F / 5F','中隆怡东南苑'])
local=spec['campus_buildings']
city=spec['surrounding_landmarks_and_districts']
table=load(root/'data/xidong-controls.json')
controls={row[1]:row for row in table['anchors']}
assert set(range(29))=={r[0] for r in controls.values()}
for i,j in enumerate([38,34,24]):
    assert controls['wealth'][5][i]==city[i]['floors']==j and controls['wealth'][6][i]==city[i]['height_m']
assert set(controls['training'][5])==set(local[15]['floors_range'])
assert set(controls['training'][6])==set(local[15]['height_range_m'])
def campus(rows):
    mapping={'图书馆':0,'滨江大礼堂':2,'科创楼':3,'行政楼':4,'勤学楼':6,'笃学楼':6,'敏学楼':6,
      '大学生活动中心':7,'体育馆':8,'桃园运动馆':9,'梅园壹号':11,'梅园贰号':11,'梅园叁号':12,'校医院':14,'协同创新中心':16}
    for b in rows:
        name=b['name'];k=mapping.get(name,{'dorm':10,'teach':5,'dining':13}.get(b['cat']))
        if k is None:
            if b['i'] in (710,711,713):
                b['heightBasis']='既有科教院落，功能与高度按影像推定，和锡东大道东侧实训基地分开建模。'
                b['modelHeight']=round(b['floors']*4.1,2)
            continue
        row=local[k]
        f,h=(row['floors_range'][-1],row['height_range_m'][-1]) if k==16 else (row['floors'],row['height_m'])
        if k==0:b['roofM']=h;h=row['spire_total_m'];b['annexM']=local[1]['height_m']
        if k==2:b['roofM']=h;h=row['stage_tower_m']
        b.update(floors=f,modelHeight=h,heightBasis=row['basis'],specIndex=k)
        # Leave the crown inside total height. Body and repeated floors use the same datum.
        rim=1.96 if k in (4,5,6) else 2.86 if k==10 else .59 if k==13 else 1.64 if k in (3,12,16) else 2.70 if k==7 else 5 if k==9 else 0
        if name.startswith('教师公寓'):rim=.59
        if name=='北区宿舍（编号待核）':rim=1.96
        if name=='梅园贰号':rim=1.64
        if name=='梅园壹号':rim=1.96
        b['wallM']=round(h-rim,2)
    return rows

single={965097456:'huaxia',965097459:'huawei',965097460:'xinda',965097461:'ningtai',965097462:'chuangrong',965097464:'chuangrongD',964196307:'care'}
def adjust(b):
    x,y,L,D,a=b['rect'];k=str(b['id']);i=b['id'];z=b.get('zone','')
    index=int(k.split('-')[-1]) if k.split('-')[-1].isdigit() else 0
    group=single.get(i)
    if k.startswith('add-'):group=k.split('-')[1]
    elif i in [965097468,965097467]:group='wealth'
    elif z:
        group=next((v for s,v in [('红豆香江豪庭二期','hongdou2'),('红豆香江豪庭','hongdou'),('首府壹号','shoufu'),
          ('中隆怡东南苑','zhonglong'),('无锡碧桂园-西','biguiyuan'),('无锡碧桂园-东','biguiyuanE'),
          ('蓝光','coco'),('映月华府','yingyue'),('融创','rongchuang'),('龙湖','longhu'),('瑞景','ruijing'),('水岸','shuian'),
          ('江苏隆达','longda'),('无锡市贝润','beirun'),('无锡市江蕙','jianghui')] if z.startswith(s)),group)
    if not group:
        if k.startswith('02-jiuli'):group='jiuli'
        elif k.startswith(('02-shanhe','02-garden','02-shops')):group='shanhe'
        elif k.startswith('02-west'):group='yunjing'
        elif k.startswith('03-dongwang'):group='dongwang'
        elif k.startswith('02-southwest'):group='yuejing'
        elif k.startswith('02-homes'):group='jinhui'
        elif k.startswith('02-river'):group='chunan' if x>-1090 else 'baili'
        elif k=='03-school-10':group='gym'
        elif k.startswith('03-school') or b.get('name')=='锡东教学楼':group='schoolEast' if x>155 and y<1060 else 'xidongschool'
        elif 300<x<640 and 1260<y<1520:group='tianyi'
        elif b['type']=='school' and x<-1090:group='wenrun' if y< -395 else 'xiehe'
        elif b['type']=='factory' and 1060<x<1370 and 140<y<316:group='saiying'
        elif b['type']=='factory' and 660<x<1050 and -155<y<0:group='jinjian'
    if group:
        q,_,name,ex,no,levels,heights=controls[group]
        # Parcel ranges constrain each block. Small service sheds are not residential towers.
        pick=(index+round((x+2*y)/55))%len(levels)
        if group=='wealth':
            pick={965097468:0,965097467:2}.get(i,1);b['name']=name+' '+['A','C','B'][pick]+'座'
        if group=='training':
            pick=index-1
            b['name']=str(index)+'号楼 · '+['车联网与人工智能实训中心','新能源应用创新实训中心','新型电力系统技术实践中心','产教创一体化双创教育实训中心'][pick]
        if group in ('jiuli','corner'):pick=(3-index)%3
        if group=='shanhe':
            pick=(0 if index%2 else 1) if 'garden' in k else (5 if index<=9 else 4 if index<=15 else index%4+1)
            if 'shops' in k:pick=0
        if group=='dongwang':pick=(index%2 if y<550 else index%3+2)
        if group=='longhu':pick=(index%2 if y<146 else index%3+2)
        if group=='ruijing':pick=index%2 if y<1090 else index%3+2
        if group=='shoufu':pick=0 if y<1200 or L<24 else 1
        if group.startswith('biguiyuan'):pick=0 if L<26 else (index%2+1 if y<1710 else 3+index%3)
        if group=='shuian':pick=[0,1,2,3,4][(index//3+int(x/125))%5]
        if group=='coco' and (L<22 or D<8) or group.startswith('hongdou') and L<18:
            b.update(type='podium',f=2,h=8,zone=name+'沿街配套',basis='商业附属建筑推定');return
        f,h=levels[pick],heights[pick]
        typ='tower' if f>11 else 'midrise' if f>4 else 'villa'
        if group in ('wealth','chuangrong','chuangrongD','xinda','ningtai','huawei','huaxia','haier'):typ='office'
        elif group in ('longda','beirun','jinjian','jianghui','saiying'):typ='factory'
        elif group in ('training','gym','wenrun','xiehe','xidongschool','tianyi','schoolEast','yixin'):typ='school'
        elif group in ('jiuli','corner'):typ='mall'
        elif group in ('care','yingbin'):typ='podium'
        name2=name+(' '+('AB' if x<1055 else 'CD')[0 if y>1232 else 1]+' 区' if group=='shuian' else '')
        if i in single or group in ('gym','schoolEast','jiuli'):b['name']=name
        b.update(zone=name2,group=group,type=typ,f=f,h=h,basis='工程批复层数，米数按核查表' if group=='training' else
         '按核查表指定塔楼高度' if group=='wealth' else '按指定层数与高度梯度分配，栋号未测绘')
        b.pop('levelsOSM',None)
    elif b['type']=='factory':b.update(h=[10,13,16][b['f']-1])
    elif b['type']=='village':b.update(h=7 if b['f']==2 else 10)
    elif b['type']=='office':b.update(f=16+index%7,h=round((16+index%7)*4.1))
    elif b['type']=='tower':b.update(f=11+index%8,h=3*(11+index%8))

def make_places(rows):
    out=[]
    for key,(grp,_,name,x,n,levels,ms) in controls.items():
        focus=[(j,b) for j,b in enumerate(rows) if b.get('group')==key]
        idx,b=min(focus,key=lambda t:hypot(t[1]['rect'][0]-x,t[1]['rect'][1]-n),default=(None,None))
        floor=sorted({r['f'] for _,r in focus}) or sorted(set(levels))
        height=sorted({r['h'] for _,r in focus}) or sorted(set(ms))
        dist=round(hypot(x,n),1);angle=round(degrees(atan2(x,n))%360,1)
        details=' / '.join(map(str,floor))+' 层，建模高度 '+('～'.join(map(str,sorted(set([min(height),max(height)])))))+' 米。' if height else '南侧田园丘陵，起伏为示意。'
        if key=='wealth':details='A 座 38 层 180 米，C 座 34 层 150 米，B 座 24 层 100 米。'
        if key=='training':details='锡东大道东侧，1 至 4 号楼依次为 3、3、1、5 层。单体位置推定。'
        if key=='dongwang':details+='按最新核对表命名，高德底图另见「东望府」。'
        if key=='jiuli':details+='山河路以南、文韵路以北的独立商业地块。'
        r,theta,phi=dict(jiuli=(190,1.39,1.02),wealth=(483,.63,1.21),training=(313,.52,.86),shanhe=(522,.45,.89),
                    dongwang=(415,.58,.98),yunjing=(380,.51,.91),station=(734,.72,1.29),shuian=(780,.46,.88)).get(key,(332,.65,1.01))
        out.append(dict(id=key,group=grp,name=name,x=x,n=n,h=max(height or [15]),distanceM=dist,bearingDeg=angle,
           floors=floor,heightsM=height,count=len(focus),aliases=table['aliases'].get(key,[]),index=idx,
           desc=details+f'距校园原点 {dist:g} 米，方位角 {angle:g}°。',radius=r,theta=theta,phi=phi))
    return out

