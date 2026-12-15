"""Tracked titles and colour finish for the two in-engine flight takes. Run from the repository root."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import os,sys,json,math,subprocess as sp, time
import numpy as np
import cv2
from PIL import Image,ImageFont,ImageDraw,ImageFilter
import imageio_ffmpeg
cv2.setNumThreads(1)
ff=imageio_ffmpeg.get_ffmpeg_exe()
work=Path('.build/uhd')
out=Path('review/无锡学院·明湖四时-4K')
out.mkdir(exist_ok=True,parents=True)
vert='portrait' in sys.argv
key='v' if vert else 'h'
W,H=(2160,3840) if vert else (3840,2160)
K=2.46 if vert else 2.
job=work/(key+('test' if 'quick' in sys.argv else 'main'))
def read(path):return json.loads(Path(path).read_text(encoding='utf-8-sig'))
def sat(x):return min(1.,max(0.,x))
def smooth(x):
 x=sat(x);return (3-2*x)*x*x
def font(size,weight=400,family='NotoSerifSC-VF.ttf'):
 f=ImageFont.truetype('C:/Windows/Fonts/'+family,round(size))
 if 'VF' in family:f.set_variation_by_axes([weight])
 return f
warm=(255,249,230,255);ivory=(255,253,246,255);gold=(248,211,151,255)
def letter(d,x,y,text,f,color=ivory,space=0,center=False):
 width=sum(f.getlength(ch) for ch in text)+space*(len(text)-1)
 if center:x-=width/2
 for ch in text:
  d.text((round(x),round(y)),ch,font=f,anchor='lm',fill=color)
  x+=f.getlength(ch)+space
def bake(im,power=1):
 a=np.array(im);c=a[:,:,3]
 shadow=np.maximum(cv2.GaussianBlur(c,(0,0),14)*1.28,cv2.GaussianBlur(c,(0,0),4.30)*1.04)
 sh=np.clip(shadow*power,0,201).astype(np.uint8)
 sh=np.roll(sh,4,axis=0)
 col=cv2.multiply(np.ascontiguousarray(a[:,:,:3][:,:,::-1]),cv2.cvtColor(c,cv2.COLOR_GRAY2BGR),scale=1/255.)
 trans=cv2.multiply(255-c,255-sh,scale=1/255.)
 return col,cv2.cvtColor(trans,cv2.COLOR_GRAY2BGR)
def paint(im,layer,x,y,alpha=1):
 if alpha<.001:return
 x=round(x);y=round(y)
 ink,tr=layer;hh,ww=ink.shape[:2]
 i=max(0,-y);j=max(0,-x);u=min(H-y,hh);v=min(W-x,ww)
 if i>=u or j>=v:return
 bg=im[y+i:y+u,x+j:x+v]
 merged=cv2.add(cv2.multiply(bg,tr[i:u,j:v],scale=1/255.),ink[i:u,j:v])
 cv2.addWeighted(bg,1-alpha,merged,alpha,0,dst=bg)
def title():
 w=2080
 im=Image.new('RGBA',(w,604));d=ImageDraw.Draw(im)
 letter(d,w/2,200,'无锡学院',font(274 if vert else 260,412),ivory,27,True)
 for sign in [-1,1]:
  d.line((w//2+sign*32,383,w//2+sign*440,383),fill=(255,235,198,197),width=3)
 d.polygon([(w//2+dx,383+dy) for dx,dy in [(0,-9),(11,0),(0,9),(-11,0)]],gold)
 letter(d,w/2,464,'WUXI UNIVERSITY',font(54,family='times.ttf'),ivory,17,True)
 return bake(im,1.52)
opener=title()
def caption(cn,sub,en):
 s=K
 im=Image.new('RGBA',(round(552*s),round(222*s)));d=ImageDraw.Draw(im)
 letter(d,24*s,64*s,cn,font(62*s,435 if vert else 421),ivory,3*s)
 letter(d,24*s,124*s,sub,font(24*s,family='msyh.ttc'),ivory,.53*s)
 letter(d,24*s,166*s,en,font(20*s,family='times.ttf'),warm,.64*s)
 ink,tr=bake(im,1.45)
 y,x=np.ogrid[0:tr.shape[0],0:tr.shape[1]]
 fall=.085*np.exp(-((x/s-123)/160)**2-((y/s-102)/69)**2)
 fall*=np.minimum(1,x/(20*s))*np.minimum(1,np.minimum(y,tr.shape[0]-y)/(16*s))
 tr=np.uint8(tr*(1-fall[:,:,None]))
 return ink,tr
def credit():
 im=Image.new('RGBA',(956,96))
 letter(ImageDraw.Draw(im),30,44,'© OpenStreetMap contributors   ·   Imagery © Esri',font(34,family='times.ttf'),(241,244,249,229),1.5)
 return bake(im,1.6)
smallprint=credit()
cards=[
 (3.60,6.13,'南大门','锡山大道  ·  中轴起点','SOUTH GATE'),
 (7.18,10.32,'滨江大礼堂','中央草坪  ·  玻璃幕墙','BINJIANG AUDITORIUM'),
 (12.12,14.85,'明湖','湖面雨纹  ·  水中倒影','MING LAKE'),
 (15.10,19.21,'图书馆','临湖环楼  ·  圆形采光天窗','UNIVERSITY LIBRARY'),
 (23.62,27.38,'思源楼','西教学区  ·  围合庭院','SIYUAN BUILDING'),
 (27.57,29.97,'主体育场','环形跑道  ·  绿茵场','UNIVERSITY STADIUM'),
 (30.20,33.95,'无锡学院','明湖中轴  ·  校园全景','WUXI UNIVERSITY'),
 (34.07,36.92,'京沪高铁','九里河畔  ·  校园东北侧','BEIJING–SHANGHAI HIGH-SPEED RAILWAY'),
 (37.14,40.89,'无锡东站','锡东新城  ·  高铁枢纽','WUXI EAST RAILWAY STATION'),
 ]
labels=[(a,b,cn,caption(cn,sub,en)) for a,b,cn,sub,en in cards]
def line(im,A,B,color,width=1):
 cv2.line(im,tuple(round(float(r)*16) for r in A),tuple(round(float(r)*16) for r in B),color,width,cv2.LINE_AA,4)
def dot(im,p,r,c):cv2.circle(im,tuple(round(float(i)*16) for i in p),round(16*r),c,-1,cv2.LINE_AA,4)
def leader(im,start,end,xlen,op,prog):
 ax,ay=start;bx,by=end
 if not (-5<bx<W+5 and -3<by<H+3):return
 margin=14;x0=max(0,int(min(ax,bx))-margin);y0=max(0,int(min(ay,by))-margin)
 x1=min(W,int(max(bx,ax+xlen))+margin);y1=min(H,int(max(ay,by))+margin)
 reg=im[y0:y1,x0:x1]
 pts=np.array([[bx,by],[ax+xlen,ay],[ax,ay]],float)-[x0,y0]
 w=reg.copy()
 for col,thick in [((91,69,55),4),((236,245,255),2)]:
  for i,f in enumerate([smooth(prog*1.5),smooth((prog-.60)*2.5)]):
   if f>.01:line(w,pts[i],pts[i]+f*(pts[i+1]-pts[i]),col,thick)
 dot(w,pts[0],5.3*K,(36,29,25));dot(w,pts[0],4.1*K,(228,249,255))
 cv2.addWeighted(reg,1-.95*op,w,.95*op,0,dst=reg)
def wxplate(kind,zh,en):
 s=2.48 if vert else 2.
 # Supersample the line icons, then typeset at the output resolution.
 size=310
 ink=Image.new('RGBA',(size,size));q=ImageDraw.Draw(ink)
 col=ivory
 def L(*pts,w=12):q.line([(round(x),round(y)) for x,y in pts],fill=col,width=w,joint='curve')
 def spin(a,r,c=(155,155)):return (c[0]+math.cos(a)*r,c[1]+math.sin(a)*r)
 if kind=='clear':
  q.ellipse((92,92,218,218),outline=col,width=13)
  for a in np.arange(0,2*np.pi,.25*np.pi):L(spin(a,94),spin(a,140))
 if kind in ('storm','drizzle'):
  q.arc((33,92,123,180),90,281,fill=col,width=12)
  q.arc((86,39,221,174),182,355,fill=col,width=12)
  q.arc((182,93,276,178),253,450,fill=col,width=12)
  L((76,175),(105,175));L((197,173),(236,173))
  if kind=='drizzle':
   for x,y in [(101,208),(164,223),(226,206)]:L((x,y),(x-22,y+48),w=14)
  else:L((173,134),(126,207),(171,207),(125,282),w=15)
 if kind=='snow':
  for a in np.arange(0,2*np.pi,.33333333333334*np.pi):
   L((155,155),spin(a,137))
   x,y=spin(a,84)
   L(spin(a+.85,49,(x,y)),(x,y),spin(a-.85,49,(x,y)),w=11)
 if kind=='mist':
  for i,(x,x2) in enumerate([(50,237),(11,274),(65,293),(27,224)]):
   L(*[(z,80+49*i+9*math.sin(z/52+i*.36)) for z in range(x,x2,2)],w=13)
 if kind=='petals':
  for a in np.arange(0,2*np.pi,np.pi*2/5):
   pts=[spin(a-math.pi/2+.53*math.sin(k),30+105*(1-math.cos(k))*.5-18*math.exp(-((k-math.pi)/.29)**2)) for k in np.linspace(0,math.pi*2,65)]
   q.polygon(pts,fill=(255,211,226,255))
  q.ellipse((138,138,172,172),fill=warm)
 im=Image.new('RGBA',(round(410*s),round(136*s)))
 sz=round(68*s);im.alpha_composite(ink.resize((sz,sz),Image.Resampling.LANCZOS),(round(25*s),round(34*s)))
 d=ImageDraw.Draw(im)
 letter(d,113*s,51*s,zh,font(39*s,480),ivory,3.1*s)
 letter(d,114*s,95*s,en,font(18*s,family='times.ttf'),ivory,2.9*s)
 return bake(im,1.42)
chapters=[(3.52,5.88,'clear','晴朗','CLEAR SKY'),
  (5.92,12.26,'petals','春季落樱','CHERRY BLOSSOMS'),
  (12.29,15.72,'drizzle','江南细雨','LIGHT RAIN'),
  (15.75,20.86,'storm','雷阵雨','THUNDERSTORM'),
  (20.89,24.40,'mist','江南薄雾','MORNING MIST'),
  (24.43,28.04,'snow','冬日飘雪','SNOWFALL'),
  (28.07,31.20,'clear','雨雪初晴','CLEARING SKY')]
weatherplates=[(a,b,wxplate(k,c,e)) for a,b,k,c,e in chapters]
def shade(w,h,xc,yc,rx,ry,strength):
 yy,xx=np.ogrid[:h,:w]
 alpha=strength*np.exp(-((xx-xc)/rx)**2-((yy-yc)/ry)**2)
 return cv2.cvtColor(np.uint8(255*(1-alpha)),cv2.COLOR_GRAY2BGR)
def dim(im,sh,x,y,opacity):
 h,w=sh.shape[:2];reg=im[y:y+h,x:x+w]
 if opacity<=0:return
 dst=cv2.multiply(reg,sh,scale=1/255.)
 cv2.addWeighted(reg,1-opacity,dst,opacity,0,dst=reg)
capShade=shade(1828,round(465*K),436,round(238*K),632,139*K,.35)
wxShade=shade(1696,round(408*K),432,round((.142 if vert else .131)*H),540,104*K,.33)
titleShade=shade(W,H,W*.5,H*(.344 if vert else .423),914,336,.32)
def titles(im,m):
 t=m['t']
 if t<3.5:
  alpha=smooth((t+.12)/.52)*smooth((3.28-t)/.54)
  top=H*(.312 if vert else .38)-200+40*(1-smooth(t/3))
  dim(im,titleShade,0,0,alpha)
  paint(im,opener,(W-2080)/2,top,alpha)
 for a,b,plate in weatherplates:
  if not a<t<b:continue
  appear=smooth((t-a)/.32)
  op=appear*smooth((b-t)/.22)
  dim(im,wxShade,0,0,op)
  paint(im,plate,W*.073-25*K,H*(.141 if vert else .126)-68*K+8*(1-appear),op)
 for a,b,cn,cap in labels:
  if not a<t<b:continue
  x=W*.076;y=H*(.656 if vert else .687)
  if vert and t>41:y=H*.691
  if vert and 30<t<34:y=H*.679
  fade=smooth((b-t)/.31)
  appear=smooth((t-a-.09)/.36)
  op=fade*appear
  dim(im,capShade,0,round(y-186*K),op)
  if t<41:
   u,v,z=m['uv']
   if cn=='无锡东站':u,v=projector(m)(np.array([[-1093,19.4,-1433,1]]))[0]/[W,H]
   if cn=='南大门':u,v=projector(m)(np.array([[76,1.04,412,1]]))[0]/[W,H]
   leader(im,(x,y-34*K),(u*W,v*H),W*(.165 if vert else .107),fade*smooth((t-a)/.21),sat((t-a)/.46))
  paint(im,cap,x-24*K,y-32*K+9*(1-appear),op)
 if t>41:map_labels(im,m)
# Match survey coordinates to the live Three.js projection, including roll.
district=read('data/xidong.json')
def geo(pts,h=.45,local=False):
 return np.array([(p[0],p[2] if len(p)>2 else h,p[1] if local else -p[1],1) for p in pts])
def projector(m):
 mat=np.asarray(m['proj']).reshape(4,4).T @ np.asarray(m['view']).reshape(4,4).T
 def project(pts):
  clip=pts @ mat.T
  return (clip[:,:2]/clip[:,3:]+[1.,-1.])*[W*.5,-H*.5]
 return project
campus=geo(read('data/plan-traces.json')['boundary'])
axis=geo([[76,408],[76,220]],local=True)
streets=[geo(o['points'],local=True) for o in read('data/campus-roads.json')['streets']]
blocks=[geo(o['pts'],o.get('modelHeight',19) or 19) for o in read('data/buildings.json')]
cityblocks=[geo(o['p'],o['h']) for o in district['buildings']]
roofpoints=np.concatenate(cityblocks); breaks=np.cumsum([len(l) for l in cityblocks])[:-1]
roads=[[geo(r['p']) for r in district['roads'] if r['k'] in types] for types in [('residential',),('tertiary',),('secondary',),('primary','trunk')]]
rail=geo(district['main'],12.1)
places=geo([[-1050,1480,30],[65,-45,10]])
def trace(p,howfar):
 if howfar>=1:return p
 lengths=np.linalg.norm(np.diff(p,axis=0),axis=1);reach=np.cumsum(lengths)
 at=howfar*reach[-1];k=np.searchsorted(reach,at)
 return np.vstack((p[:k+1],p[k+1]+(at-reach[k])/max(.0001,lengths[k])*(p[k+1]-p[k])))
def overview(im,m):
 t=m['t'];city=t>=41
 pt=projector(m)
 base=smooth((t-41.25)/1.34 if city else (t-30.15)/1.03)
 net=smooth((t-46.42)/2.85) if city else 0
 if base==0:return
 gfx=np.zeros_like(im)
 def coords(p):return np.rint(p*16).astype('int32')
 def lines(ps,col,closed=False,th=1):
  cv2.polylines(gfx,[coords(pt(p)) for p in ps],closed,col,th,cv2.LINE_AA,4)
 if net>0:
  ink=[(49,37,16),(82,61,24),(109,76,31),(162,118,47)]
  # Wire lights follow the actual roof footprint and district roads.
  rxy=coords(pt(roofpoints))
  cv2.polylines(gfx,np.split(rxy,breaks),True,(30,24,11),1,cv2.LINE_AA,4)
  for n,group in enumerate(roads):
   lines(group,ink[n],False,2 if n<=2 else 4)
  beam=trace(pt(rail),smooth((t-46.57)/2.85))
  cv2.polylines(im,[coords(beam)],False,(76,93,116),8,cv2.LINE_AA,4)
  cv2.polylines(gfx,[coords(beam)],False,(14,64,187),6,cv2.LINE_AA,4)
  if t<49.42:dot(gfx,beam[-1],8,(240,254,255))
  gfx=cv2.convertScaleAbs(gfx,alpha=net)
 if t<47.4:
  fade=1-smooth((t-45.85)/1.55)
  lines(streets,tuple(q*fade for q in (74,58,27)),False,1)
  lines(blocks,tuple(q*fade for q in (24,24,23)),True,1)
  lines([axis],tuple(q*fade for q in (37,92,139)),False,2)
 # Draw the perimeter progressively from both sides of the entrance.
 poly=np.vstack((campus[11:],campus[:12]))
 for seq in [poly,poly[::-1]]:
  q=trace(pt(seq),.52*base)
  cv2.polylines(im,[coords(q)],False,(40,74,120),8,cv2.LINE_AA,4)
  cv2.polylines(gfx,[coords(q)],False,(9,126,215),5,cv2.LINE_AA,4)
  if base<.99:dot(gfx,q[-1],3.4,(203,238,255))
 bloom=cv2.resize(gfx,(W//4,H//4),interpolation=cv2.INTER_AREA)
 small=cv2.GaussianBlur(bloom,(0,0),1.38)
 big=cv2.GaussianBlur(bloom,(0,0),4.5)
 glow=cv2.addWeighted(small,1.48,big,2.45,0)
 cv2.addWeighted(im,1,cv2.resize(glow,(W,H)),.235*base,0,dst=im)
 cv2.addWeighted(im,1,gfx,.80*base,0,dst=im)

def graded_lut(land):
 x=[0,14,35,56,85,110,144,178,211,234,255]
 channels=[[9,17,35,52,83,115,151,186,221,240,253],[7,14,33,53,86,117,155,193,225,244,255],[4,10,26,45,80,114,155,194,228,245,255]]
 if land:
  channels=[[7,13,30,48,75,105,145,186,221,239,253],[6,10,28,46,81,113,153,192,222,245,255],[2,7,19,37,76,107,149,188,224,246,255]]
 return np.stack([np.interp(np.arange(256),x,c) for c in channels],-1).round().astype(np.uint8).reshape(256,1,3)
luts=[graded_lut(False),graded_lut(True)]
def mask():
 y,x=np.ogrid[-1:1:complex(H),-1:1:complex(W)]
 falloff=1-.121*((x*x+y*y)/2)**1.35
 return cv2.cvtColor(np.uint8(falloff*255),cv2.COLOR_GRAY2BGR)
vignette=mask()
def mapmask():
 yy,xx=np.ogrid[-1:1:complex(H),-1:1:complex(W)]
 hold=np.exp(-((yy/.57)**4+(xx/.85)**4 if vert else (yy/.92)**4+(xx/.58)**4))
 pix=np.uint8(95+156*hold)
 return cv2.merge([cv2.add(pix,25),cv2.add(pix,13),pix])
mapfade=mapmask()
def grade(frame,land):
 img=cv2.resize(frame,(W,H),interpolation=cv2.INTER_AREA)
 img=cv2.LUT(img,luts[int(land)])
 gray=cv2.cvtColor(cv2.cvtColor(img,cv2.COLOR_BGR2GRAY),cv2.COLOR_GRAY2BGR)
 cv2.addWeighted(img,1.132,gray,-.132,0,dst=img)
 # Restore local contrast on roofs and printed signs after supersampling.
 detail=cv2.GaussianBlur(img,(5,5),1.22)
 cv2.addWeighted(img,1.15,detail,-.15,0,dst=img)
 cv2.multiply(img,vignette,scale=1/255.,dst=img)
 return img
def horizon(img,m):
 # Diffuse the hard end of the ground plane along the projected horizon.
 v=np.asarray(m['view']).reshape(4,4).T
 f=v[2]
 u,y=projector(m)(np.array([[-f[0],0,-f[2],0]]))[0]
 height=m['pos'][1]
 fy=H*m['proj'][5]*.5
 band=fy*(.023+min(.052,height/14000))
 a=math.tan(math.radians(m['roll']))
 mid=y+height*fy/8450
 span=abs(a)*W+band*2.75
 lo=max(0,round(mid-span));hi=min(H,round(mid+span))
 if hi<=lo:return
 yy,xx=np.ogrid[lo:hi:128j,0:W:128j]
 rel=((yy-mid)-(xx-u)*a)/band
 z=np.exp(-rel**2*.84)
 tone=np.array([225,218,201] if m['clip']!='city' else [212,205,183])
 ratio=.58 if m['clip']=='station' else .32 if m['clip']=='city' else .31
 weight=cv2.resize(np.float32(z*ratio),(W,hi-lo))
 rgb=img[lo:hi,:]
 _,light=cv2.threshold(cv2.cvtColor(rgb,cv2.COLOR_BGR2GRAY),243,1,cv2.THRESH_BINARY)
 weight*=1-light
 tile=np.empty_like(rgb);tile[:]=tone
 cv2.blendLinear(tile,rgb,weight,1-weight,dst=rgb)
# Labels are pinned to the model in metres. Text uses separate safe areas for the two formats.
buildings={o['name']:[*o['c'],o.get('modelHeight',12)] for o in read('data/buildings.json')}
pins={o['name']:[o['x'],o['n'],o['h']] for o in district['places']}
pins.update(buildings)
pins.update({'无锡学院':[137,156,9],'主体育场':[473,-8,2],
  '锡东高级中学':pins['江苏省锡东高级中学'],'山河九里':pins['华润·山河九里'],
  '锡东创融大厦':pins['锡东创融大厦 A 座']})
for b in district['buildings']:
 if b.get('name')=='红豆财富广场 A座':pins['红豆财富广场']=[*b['rect'][:2],b['h']]
campV=[
 ('图书馆',.198,.353),('滨江大礼堂',.261,.613),
 ('主体育场',.769,.369),('思源楼',.167,.505),
 ('敏学楼',.517,.286),('行政楼',.558,.720),
 ('协同创新中心',.742,.654),('科创楼',.191,.701)]
campH=[
 ('图书馆',.19,.288),('滨江大礼堂',.20,.722),
 ('主体育场',.848,.312),('思源楼',.172,.57),
 ('敏学楼',.788,.172),('大学生活动中心',.169,.431),
 ('协同创新中心',.87,.464),('梅园叁号',.852,.60),
 ('科创楼',.176,.852),('行政楼',.817,.76)]
townV=[
 ('无锡学院',.763,.4),('无锡东站',.221,.223),
 ('红豆财富广场',.182,.312),('锡东高级中学',.613,.25),
 ('锡东创融大厦',.183,.387),('水岸佳苑',.773,.323),
 ('山河九里',.155,.467),('主体育场',.775,.514),
 ('九里东韵生活广场',.225,.55),('图书馆',.343,.638),('滨江大礼堂',.652,.613)]
townH=[
 ('无锡学院',.775,.311),('无锡东站',.18,.091),
 ('红豆财富广场',.175,.197),('锡东高级中学',.701,.098),
 ('锡东创融大厦',.166,.302),('水岸佳苑',.819,.202),
 ('山河九里',.161,.403),('主体育场',.811,.428),
 ('九里东韵生活广场',.167,.542),('图书馆',.338,.655),
 ('滨江大礼堂',.816,.57),('行政楼',.724,.714)]
def labelstamp(name,size):
 strong=name in ('无锡学院','无锡东站')
 f=font(size,620 if strong else 529)
 span=int(f.getlength(name)+len(name)*3.5)
 plate=Image.new('RGBA',(span+108,round(size*1.28+92)))
 d=ImageDraw.Draw(plate)
 letter(d,plate.width*.5,plate.height*.5,name,f,(255,239,191,255) if strong else ivory,3.5,True)
 pix,alpha=bake(plate,1.48)
 y,x=np.ogrid[-1:1:complex(plate.height),-1:1:complex(plate.width)]
 tr=1-.24*(np.minimum(1,(1-abs(x))*4.9))*np.exp(-(y/.66)**2)
 alpha=np.uint8(tr[:,:,None]*alpha)
 return (pix,alpha),span
def prepare_labels(spec,is_city):
 res=[]
 for n,(name,x,y) in enumerate(spec):
  main=name in ('无锡学院','无锡东站')
  sz=(97 if vert else 86) if main else (75 if vert else 66)
  if vert and len(name)>=6:sz=64 if len(name)==6 else 62
  layer,span=labelstamp(name,sz)
  side=-1 if x<.5 else 1
  if vert and not is_city and name in ['敏学楼','主体育场','协同创新中心','行政楼']:side=0
  if vert and is_city and name in ['主体育场','滨江大礼堂','无锡东站','锡东高级中学','水岸佳苑','图书馆']:side=0
  if not vert and is_city and name=='图书馆':side=0
  res.append((name,geo([pins[name]]),layer,span,x*W,y*H,sz,side,main))
 return res
university=prepare_labels(campV if vert else campH,False)
cityset=prepare_labels(townV if vert else townH,True)
def maphead(cn,en):
 plate=Image.new('RGBA',(1360,310))
 d=ImageDraw.Draw(plate)
 letter(d,680,108,cn,font(117 if vert else 104,449),ivory,13,True)
 for s in [-1,1]:d.line((680+s*36,198,680+s*195,198),fill=(255,225,164,210),width=2)
 d.polygon([(671,198),(680,190),(689,198),(680,206)],gold)
 letter(d,680,250,en,font(38,family='times.ttf'),warm,6,True)
 return bake(plate,1.65)
camphead=maphead('无锡学院','WUXI UNIVERSITY')
cityhead=maphead('锡东新城','XIDONG   /   3.2 KM  ×  3.2 KM')
def guides(im,m,group,begin,end):
 t=m['t']
 p=projector(m)
 faded=smooth((end-t)/.52)
 if not faded or t<begin:return
 # Underlines and pins have fixed screen widths. Only the endpoint follows the moving rooftop.
 for j,(name,point,layer,span,x,y,size,side,major) in enumerate(group):
  u=(t-begin-(j//2)*.123)/.56
  if u<=0:continue
  a=p(point)[0]
  if not (0<a[0]<W and 0<a[1]<H):continue
  ink=(149,211,255) if major else (235,246,255)
  # On a lower callout the pointer terminates above the lettering.
  level=y+(size*.78 if y<=a[1] or side!=0 else -size*.71)
  b=np.array([x-side*(span*.55),level])
  if side==0:b[0]=x+np.clip(a[0]-x,-span*.3,span*.3)
  progress=smooth(u*1.45)
  lineEnd=a+(b-a)*progress
  left=max(0,int(min(a[0],x-span*.6))-36);right=min(W,int(max(a[0],x+span*.6))+36)
  top=max(0,int(min(a[1],level))-38);bot=min(H,int(max(a[1],level))+38)
  crop=im[top:bot,left:right]
  off=np.array([left,top])
  alpha=smooth(u*2.2)*faded
  tmp=crop.copy() if alpha<.995 else crop
  for color,width in [((63,51,37),6 if major else 5),(ink,3 if major else 2)]:
   line(tmp,a-off,lineEnd-off,color,width)
   if u>.64:
    for d in [-1,1]:
     limit=np.array([x+d*span*.55,level])
     line(tmp,b-off,b-off+(limit-b)*smooth((u-.64)/.36),color,width)
  radius=12 if major else 8
  dot(tmp,a-off,radius+3,(63,51,37));dot(tmp,a-off,radius,ink)
  if major:cv2.circle(tmp,tuple(np.int32(a-off)),21,ink,3,cv2.LINE_AA)
  if alpha<.995:cv2.addWeighted(tmp,alpha,crop,1-alpha,0,dst=crop)
  opacity=smooth((u-.32)/.68)*faded
  h,w=layer[0].shape[:2]
  paint(im,layer,x-w*.5,y-h*.5+13*(1-opacity),opacity)
def map_labels(im,m):
 t=m['t']
 first=smooth((t-41.12)/.65)*smooth((46.72-t)/.55)
 second=smooth((t-46.89)/.92)
 if first:
  paint(im,camphead,(W-1360)/2 if vert else -68,round(H*(.135 if vert else .03)),first)
  guides(im,m,university,42.02,46.77)
 if second:
  paint(im,cityhead,(W-1360)/2 if vert else -50,H*(.705 if vert else .728),second)
  paint(im,smallprint,(W-956)/2 if vert else W-1003,H*(.806 if vert else .932),second)
  guides(im,m,cityset,48.32,55)

def readtakes():
 clips=[]
 for folder in job.iterdir():
  if not folder.is_dir():continue
  alternate=work/(key+'retake')/folder.name
  if (alternate/'camera.json').is_file():folder=alternate
  stable=work/(key+'stable')/folder.name
  if (stable/'camera.json').is_file():folder=stable
  if not (folder/'camera.json').is_file():continue
  records=read(folder/'camera.json')
  for m in records:
   m['clip']=folder.name;m['path']=str(folder/f"{m['frame']:04d}.jpg")
   clips.append(m)
 return sorted(clips,key=lambda m:m['t'])
takes=readtakes()
def gate_shutter(im,m):
 # Integrate a short shutter over the gate's projected trajectory, in the foreground only.
 t=m['t']
 weight=smooth((t-5.95)/.23)*smooth((6.59-t)/.10)
 if weight<=0:return
 z=m['pos'][2]-411.8
 if z<=1.2:return
 dz=takes[int(round(t*60))-1]['pos'][2]-m['pos'][2]
 top=int(H*.57)
 roi=im[top:]
 y,x=np.mgrid[top:H,0:W].astype('float32')
 amount=min(.032,dz/float(z)*.31)*weight
 strength=np.float32(amount*np.clip((y/H-.57)*8,0,1))
 mx=(x-W*.5)*strength
 my=(y-H*.49)*strength
 y-=top
 total=roi.astype('float32')
 for r in (-.48,-.36,-.24,-.12,.12,.24,.36,.48):
  cv2.accumulate(cv2.remap(roi,x+mx*r,y+my*r,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),total)
 cv2.convertScaleAbs(total,dst=roi,alpha=1/9)
def frame(m,lettering=True):
 f=cv2.imread(m['path'])
 if f is None:raise RuntimeError(m['path'])
 t=m['t'];wide=m['clip'] in ('school','city')
 im=grade(f,wide or m['clip'] in ('arena','train','home','court'))
 if m['clip'] in ('station','train','city'):horizon(im,m)
 if m['clip']=='axis' and 'quick' not in sys.argv:gate_shutter(im,m)
 if m['clip']=='city':
  a=.48*smooth((t-41)/1.45)
  if a>0:cv2.addWeighted(im,1-a,cv2.multiply(im,mapfade,scale=1/255.),a,0,dst=im)
 if wide:overview(im,m)
 if lettering:titles(im,m)
 exposure=1.
 if exposure<.9999:cv2.convertScaleAbs(im,dst=im,alpha=exposure)
 return im
def save(p,im):
 cv2.imencode('.jpg',im,[cv2.IMWRITE_JPEG_QUALITY,97])[1].tofile(p)
def bytime(t):
 if 'quick' in sys.argv:return min(takes,key=lambda m:abs(m['t']-t))
 m=takes[round(t*60)]
 assert abs(m['t']-t)<.01,m['t']
 return m
def proofs():
 for t in [1.55,3.5,5.18,8.6,13.98,17.6,20.02,22.39,25.8,29.65,32.97,35.5,39.24,41.57,42.91,44,45.97,46.6,48.67,49.77,51,53.6]:
  if t>takes[-1]['t'] or ('quick' in sys.argv and (19.5<t<41)):continue
  im=frame(bytime(t))
  save(work/(key+str(int(t))+'sm.jpg'),cv2.resize(im,(W//4,H//4),interpolation=cv2.INTER_AREA))
if __name__=='__main__' and 'proof' in sys.argv:proofs()

filename='无锡学院·明湖四时-4K60-'+('抖音竖版' if vert else '横屏版')+'.mp4'
def records():
 # Only read a shot once its complete camera track has been flushed.
 global takes
 start=time.monotonic()
 for clip in ['axis','seasons','court','arena','school','train','station','city']:
  while not (job/clip/'camera.json').is_file():
   if 'follow' not in sys.argv or time.monotonic()-start>480:raise RuntimeError('Incomplete take: '+clip)
   time.sleep(1.25)
  if not any(m['clip']==clip for m in takes):takes=readtakes()
  yield from (m for m in takes if m['clip']==clip)
def render():
 target=out/filename
 args=[ff,'-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','60','-i','pipe:0','-i',str(work/'score.wav'),
       '-map','0:v:0','-map','1:a:0','-filter_threads','4','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
       '-c:v','h264_nvenc','-preset','p5','-tune','hq','-profile:v','high','-rc','vbr','-cq','16','-b:v','75M','-maxrate','110M','-bufsize','140M','-bf','3','-spatial-aq','1','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-g','120',
       '-c:a','aac','-b:a','320k','-ar','48000','-af','volume=-1.2dB','-movflags','+faststart','-metadata','title=无锡学院 · 明湖四时',str(target)]
 start=time.perf_counter()
 with sp.Popen(args,stdin=sp.PIPE) as encoder:
  with ThreadPoolExecutor(max_workers=5) as pool:
   import itertools
   entries=records()
   for i in range(0,3240,12):
    batch=list(itertools.islice(entries,12))
    assert len(batch)==12
    for n,m in enumerate(batch,i):
     assert abs(n/60-m['t'])<.00001 and m['delta']<.05 and m['wx']['mode']=='day'
    for im in pool.map(frame,batch):encoder.stdin.write(im.data)
    if (i+12)%240==0:print(filename,i+12,round(time.perf_counter()-start,2),'s',flush=True)
  encoder.stdin.close()
  if encoder.wait():raise RuntimeError('encoding failed')
 print(target,target.stat().st_size,flush=True)
if __name__=='__main__' and 'render' in sys.argv:render()

