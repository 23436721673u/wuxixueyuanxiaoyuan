"""Build a transparent botanical atlas from the supplied plate. Crop coordinates use the 900px proof."""
from pathlib import Path
from PIL import Image
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
def build():
    image=Image.open(next((ROOT/'wuxi_campus_ref').glob('50_*'))).convert('RGB')
    scale=image.width/900
    boxes=[(19,4,300,272),(353,2,542,272),(583,14,886,273),(39,316,285,553),(327,330,570,551)]
    atlas=Image.new('RGBA',(1536,1024))
    for i,box in enumerate(boxes):
        crop=image.crop(tuple(round(x*scale) for x in box))
        crop.thumbnail((504,504),Image.Resampling.LANCZOS)
        rgb=np.asarray(crop,dtype=float)
        # Plate background is neutral near 238. Preserve yellow/green/pink highlights.
        distance=np.max(abs(rgb-[238,238,238]),axis=2)
        alpha=np.clip((distance-8)/24,0,1)
        rgba=np.dstack((rgb,alpha*255)).astype('uint8')
        tile=Image.fromarray(rgba).resize((504,504),Image.Resampling.LANCZOS)
        atlas.paste(tile,(i%3*512+4,i//3*512+4))
    dest=ROOT/'assets/planting';dest.mkdir(exist_ok=True)
    atlas.save(dest/'species.webp',quality=88,method=6)
if __name__=='__main__':build()
