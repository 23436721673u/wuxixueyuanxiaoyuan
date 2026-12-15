"""4K artwork and wayfinding exports directly from the same calibrated frames."""
import edit as e
from PIL import Image, ImageDraw
import cv2
import numpy as np
def cover(t,name,top):
 im=e.frame(e.bytime(t),False)
 panel=Image.new('RGBA',(2160,840));d=ImageDraw.Draw(panel)
 e.letter(d,1080,104,'WUXI UNIVERSITY',e.font(58,family='times.ttf'),e.ivory,15.5,True)
 e.letter(d,1080,357,'无锡学院',e.font(302,425),e.ivory,34,True)
 e.letter(d,1080,647,'明湖四时',e.font(104,489),e.ivory,19,True)
 for sign in [-1,1]:
  d.line((1080+sign*322,647,1080+sign*640,647),fill=(255,240,211,236),width=3)
  d.polygon([(1080+sign*319+dx,647+dy) for dx,dy in [(0,-9),(12,0),(0,9),(-12,0)]],e.gold)
 x=(e.W-2160)//2
 sh=e.shade(2160,1550,1080,773,1050,447,.33)
 e.dim(im,sh,x,top-411,1.)
 e.paint(im,e.bake(panel,1.33),x,top)
 e.save(e.out/('封面-'+name+'-4K.jpg'),im)
if e.vert:
 cover(8.57,'落樱',624)
 cover(11.78,'明湖',586)
else:
 cover(1.36,'横屏',476)
folder=e.out/'4K剧照'
folder.mkdir(exist_ok=True)
fmt='竖' if e.vert else '横'
for name,t in [('校园楼名',44.51),('校内外地标',52.74),('无锡东站',39.38),('开场',1.6)]:
 im=e.frame(e.bytime(t))
 e.save(folder/(name+'-'+fmt+'.jpg'),im)
 if name in ['校园楼名','校内外地标']:
  e.save(e.work/(e.key+str(int(t))+'-4kview.jpg'),cv2.resize(im,(e.W//4,e.H//4),interpolation=cv2.INTER_AREA))
# Extract a strip around the previous cut point and a set of frames showing all six weather states.
for label,times in [('开场',[.23,1.53,2.77,3.25,3.48,3.54,3.78,4.68,5.32,6.22,7.47,8.41]),('天气',[5.25,8.66,14.11,17.5,22.44,25.81])]:
 tiles=[]
 for t in times:
  im=e.frame(e.bytime(t))
  tiles.append(cv2.resize(im,(e.W//6,e.H//6),interpolation=cv2.INTER_AREA))
 columns=(4 if e.vert else 3) if label=='开场' else 3
 e.save(e.work/(e.key+label+'.jpg'),np.vstack([np.hstack(tiles[i:i+columns]) for i in range(0,len(times),columns)]))

