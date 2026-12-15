"""Generate portable outlines for cast building-name lettering."""
from pathlib import Path
import json
import cv2
import numpy as np
from PIL import Image,ImageFont,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
def generate():
    font=ImageFont.truetype('msyh.ttc',56)
    rows=json.loads((ROOT/'data/buildings.json').read_text(encoding='utf8'))
    names={r['name'] for r in rows if r['name']}|{'無錫學院','无锡学院 · 北门','九里东韵生活广场'}
    out={}
    for name in sorted(names):
        if name=='無錫學院':
            brush=ImageFont.truetype('simkai.ttf',204)
            im=Image.new('L',(4*290,256))
            pen=ImageDraw.Draw(im)
            for k,ch in enumerate(name):
                pen.text((145+290*k,128),ch,font=brush,anchor='mm',fill=255,stroke_width=2,stroke_fill=255)
            cs,h=cv2.findContours((np.asarray(im)>96).astype('uint8'),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
            ring=lambda j:(cv2.approxPolyDP(cs[j],.95,True).reshape(-1,2)/4).tolist()
            out[name]={'width':290,'loops':[[ring(i)]+[ring(j) for j in range(len(cs)) if h[0,j,3]==i and len(ring(j))>=3] for i in range(len(cs)) if h[0,i,3]<0 and len(ring(i))>=3]}
            continue
        w=round(font.getlength(name))+8
        im=Image.new('L',(w,74));ImageDraw.Draw(im).text((4,1),name,fill=255,font=font)
        cs,h=cv2.findContours((np.asarray(im)>96).astype('uint8'),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
        ring=lambda j:cv2.approxPolyDP(cs[j],.55,True).reshape(-1,2).tolist()
        out[name]={'width':w,'loops':[[ring(i)]+[ring(j) for j in range(len(cs)) if h[0,j,3]==i and len(ring(j))>=3] for i in range(len(cs)) if h[0,i,3]<0 and len(ring(i))>=3]}
    (ROOT/'data/sign-lettering.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
if __name__=='__main__':generate()

