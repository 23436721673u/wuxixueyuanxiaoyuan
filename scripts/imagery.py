"""Register the supplied Esri mosaic to the planning drawing. No tile requests."""
import io
import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
def register(refs,surface,buildings):
    survey=json.loads((ROOT/'data/survey.json').read_text(encoding='utf8'))
    lon0,lat0=survey['originLonLat'];east,north=survey['metresPerDegree']
    folder=ROOT/'wuxi_campus_ref_v5/satellite'
    meta=json.loads((folder/'01_campus_full_z18.json').read_text(encoding='utf8'))
    bounds=meta['bbox_wgs84']
    source=np.asarray(Image.open(folder/'01_campus_full_z18.jpg').convert('RGB'))
    assert source.shape[:2]==(meta['height'],meta['width'])
    merc=lambda lat:np.arcsinh(np.tan(np.radians(lat)))
    def sample(size):
        # Target pixel centres use the same UV transform as campus-detail.js.
        col=(np.arange(size)+.5)*650/size
        lon=lon0+(75.9+(col-310)*1.62)/east
        lat=lat0+(-210.7-(col-432)*1.60)/north
        x=(lon-bounds['lon_min'])/(bounds['lon_max']-bounds['lon_min'])*meta['width']-.5
        y=(merc(bounds['lat_max'])-merc(lat))/(merc(bounds['lat_max'])-merc(bounds['lat_min']))*meta['height']-.5
        xx,yy=np.meshgrid(x.astype(np.float32),y.astype(np.float32))
        return cv2.remap(source,xx,yy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=(148,153,136))
    sat=sample(1300)
    Image.fromarray(sample(2048)).save(ROOT/'data/satellite-registered.jpg',quality=93)
    # Use microtexture only on the default ground. Preserve the plan's designated
    # grass/road colours and suppress baked roofs beneath independent 3D shells.
    exclusion=np.zeros((1300,1300),np.uint8)
    def poly(pts):
        return np.int32(np.round([[(x-75.9)/1.62*2+620,(-y-210.7)/1.60*2+864] for x,y in pts]))
    for b in buildings:cv2.fillPoly(exclusion,[poly(b['pts'])],255)
    footprint_shadow=cv2.GaussianBlur(exclusion,(0,0),6.0)/255
    traces=json.loads((ROOT/'data/plan-traces.json').read_text(encoding='utf8'))
    cv2.fillPoly(exclusion,[poly(traces['planning'])],255)
    exclusion=cv2.GaussianBlur(cv2.dilate(exclusion,np.ones((9,9),np.uint8)),(9,9),2)
    strength=(1-exclusion.astype(float)/255)*.63
    luminance=cv2.cvtColor(sat,cv2.COLOR_RGB2GRAY).astype(float)
    modulation=np.clip((luminance-110)/180,-.48,.45)
    base=np.array(Image.open(io.BytesIO(surface))).astype(float)
    base*=1+strength[:,:,None]*modulation[:,:,None]
    # Keep the survey's lawn chroma and small texture variations without baking roofs into the model.
    canopy=np.clip((sat[:,:,1].astype(float)-sat[:,:,0]+6)/30,0,1)*strength
    base=base*(1-canopy[:,:,None]*.64)+sat*canopy[:,:,None]*.64
    base*=1-.34*footprint_shadow[:,:,None]
    buf=io.BytesIO();Image.fromarray(np.uint8(np.clip(base,0,255))).save(buf,'JPEG',quality=90)
    meta.update(method='WGS84 longitude and inverse WebMercator latitude, pixel-centre sampling',originLonLat=[lon0,lat0],notes='直接投影，无控制点拟合；影像绝对定位误差未经独立测量。')
    (ROOT/'data/imagery-registration.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf8')
    survey=json.loads((ROOT/'data/survey.json').read_text(encoding='utf8'))
    lon,lat=survey['originLonLat'];east,north=survey['metresPerDegree']
    fs=json.loads(next((ROOT/'wuxi_campus_ref_v5/osm').glob('*.geojson')).read_text(encoding='utf8'))['features'];hydro=[]
    for f in fs:
        props=f['properties'];kind=props.get('waterway',props.get('natural'))
        if kind not in ['wood','river','canal']:continue
        ring=f['geometry']['coordinates'];ring=ring[0] if kind=='wood' else ring
        pts=[[round((x-lon)*east,2),round(-(y-lat)*north,2)] for x,y in ring]
        hydro.append({'id':f['id'],'kind':kind,'pts':pts})
    (ROOT/'data/hydro-v2.json').write_text(json.dumps(hydro),encoding='utf8')
    return buf.getvalue()
