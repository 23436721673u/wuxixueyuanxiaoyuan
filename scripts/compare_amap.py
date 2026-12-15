"""Optional: compare user-provided satellite screenshot with the local Esri ortho.
No map tiles or personal location indicators are written into the distributable.
"""
from pathlib import Path
from PIL import Image
import cv2 as cv, numpy as np, json,sys
root=Path(__file__).resolve().parents[1]
image=np.asarray(Image.open(sys.argv[1]).convert('L'))
sift=cv.SIFT_create(contrastThreshold=.018)
ka,da=sift.detectAndCompute(image,None)
result={}
for tag in ('01','02','03'):
    file=next((root/'wuxi_surroundings_ref/satellite').glob(tag+'_*.json'))
    sheet=json.loads(file.read_text('utf8'))
    b=sheet['local_bounds_m']
    ref=np.asarray(Image.open(file.with_suffix('.jpg')).convert('L'))
    kb,db=sift.detectAndCompute(ref,None)
    cv.setRNGSeed(693)
    matches=[m for m,n in cv.FlannBasedMatcher(dict(algorithm=1,trees=4),dict(checks=80)).knnMatch(da,db,k=2) if m.distance<.79*n.distance]
    px=np.asarray([ka[m.queryIdx].pt for m in matches])
    world=np.asarray([kb[m.trainIdx].pt for m in matches])
    world=world*[(b['x_max']-b['x_min'])/ref.shape[1],(b['y_max']-b['y_min'])/ref.shape[0]]+[b['x_min'],-b['y_max']]
    M,inlier=cv.estimateAffinePartial2D(px,world,ransacReprojThreshold=5)
    idx=np.flatnonzero(inlier)
    error=np.linalg.norm(world[idx]-(px[idx]@M[:,:2].T+M[:,2]),axis=1)
    result[tag]=dict(sheet=file.stem,accepted=len(idx),thresholdMetres=5,metresPerPixel=round(np.linalg.norm(M[0,:2]),5),
        pixelToEastAndMinusNorth=M.round(7).tolist(),medianFitErrorM=round(np.median(error),2),p90FitErrorM=round(np.percentile(error,90),2))
print(result['01'])
(root/'review/amap-registration.json').write_text(json.dumps({'note':'高德卫星截图与已有正射影像的共同特征拟合残差。不能用作建筑基底测量误差。','comparison':result},ensure_ascii=False,indent=2),encoding='utf8')
