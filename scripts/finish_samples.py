"""Generate small, repeatable material swatches from named reference photographs."""
from pathlib import Path
import numpy as np
from PIL import Image,ImageOps,ImageDraw
import json

ROOT=Path(__file__).resolve().parents[1]
# Source rectangles are normalized image coordinates, chosen on the supplied photographs.
SAMPLES={
 'hall':('10',(.256,.59,.281,.716),'橙色陶板'),
 'library':('06',(.57,.425,.59,.447),'临湖建筑灰白檐口'),
 'gate':('03',(.51,.70,.55,.77),'中轴广场环境色'),
 'admin':('11',(.46,.39,.49,.49),'浅灰石材'),
 'lake':('30',(.38,.76,.43,.80),'湖面色样'),
 'west':('08',(.14,.42,.17,.45),'教学楼浅色墙带'),
 'east':('27',(.47,.45,.49,.48),'米白墙面'),
 'north':('05',(.19,.52,.23,.55),'临湖窗带'),
 'activity':('06',(.35,.50,.37,.53),'暖色墙板'),
 'stadium':('32',(.47,.35,.49,.38),'灰色金属参考'),
 'homes':('34',(.40,.48,.43,.51),'宿舍外墙'),
 'science':('12',(.51,.48,.55,.52),'蓝灰色玻璃')}

def generate():
    out=ROOT/'assets/finishes';out.mkdir(parents=True,exist_ok=True);catalog={}
    for key,(prefix,rect,label) in SAMPLES.items():
        v5={'hall':('12',(.21,.57,.22,.72)), 'gate':('03',(.39,.74,.42,.78)), 'library':('10',(.38,.49,.40,.51)), 'stadium':('14',(.43,.23,.45,.27)), 'lake':('07',(.52,.81,.55,.85))}
        folder=ROOT/'wuxi_campus_ref'
        if key in v5:
            prefix,rect=v5[key];folder=ROOT/'wuxi_campus_ref_v5/photos'
        source=next(folder.glob(prefix+'_*'));im=Image.open(source).convert('RGB')
        photos=ROOT/'assets/reference-previews';photos.mkdir(parents=True,exist_ok=True)
        preview=im.copy();preview.thumbnail((760,430));preview.save(photos/(key+'.jpg'),quality=85)
        tile=im.crop(tuple(round(v*(im.width if i%2==0 else im.height)) for i,v in enumerate(rect))).resize((64,64),Image.Resampling.BICUBIC)
        block=Image.new('RGB',(128,128));block.paste(tile,(0,0));block.paste(ImageOps.mirror(tile),(64,0));block.paste(ImageOps.flip(block.crop((0,0,128,64))),(0,64))
        block.save(out/(key+'.jpg'),quality=92)
        catalog[key]={'reference':source.name,'region':rect,'material':label,'rgb':np.median(np.asarray(tile).reshape(-1,3),axis=0).astype(int).tolist()}
    (out/'catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':generate()
