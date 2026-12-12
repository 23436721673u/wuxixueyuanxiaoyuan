"""Keep original GLBs editable. Re-encode their embedded PBR maps for the offline edition."""
from pathlib import Path
import struct
import io
import json
import numpy as np
from PIL import Image, ImageDraw
import cv2

ROOT = Path(__file__).resolve().parents[1]
def pack(path):
    raw=path.read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+size])
    original=raw[28+size:]
    binary=bytearray()
    images={im['bufferView']:im for im in doc.get('images',[])}
    source_images=[]
    for i,view in enumerate(doc['bufferViews']):
        start=view.get('byteOffset',0)
        data=original[start:start+view['byteLength']]
        if i in images:
            im=Image.open(io.BytesIO(data)).convert('RGB'); im.thumbnail((1024,1024))
            source_images.append(im.copy())
            dst=io.BytesIO();im.save(dst,'JPEG',quality=88);data=dst.getvalue();images[i]['mimeType']='image/jpeg'
        view['byteOffset']=len(binary);view['byteLength']=len(data)
        binary.extend(data);binary.extend(bytes((-len(binary))%4))
    doc['buffers'][0]['byteLength']=len(binary)
    meta=json.dumps(doc,separators=(',',':')).encode();meta+=b' '*((-len(meta))%4)
    out=ROOT/'assets/web';out.mkdir(parents=True,exist_ok=True)
    (out/path.name).write_bytes(
        struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(binary),len(meta),b'JSON')+meta+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
    def values(idx):
        acc=doc['accessors'][idx];v=doc['bufferViews'][acc['bufferView']]
        return np.frombuffer(binary,dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[acc['componentType']],count=acc['count']*{'VEC3':3,'VEC2':2,'SCALAR':1}[acc['type']],offset=v.get('byteOffset',0)+acc.get('byteOffset',0)).reshape(acc['count'],-1)
    prim=doc['meshes'][0]['primitives'][0];pos=values(prim['attributes']['POSITION']);uv=values(prim['attributes']['TEXCOORD_0']);tris=values(prim['indices']).reshape(-1,3)
    tex_idx=doc['materials'][prim.get('material',0)]['pbrMetallicRoughness']['baseColorTexture']['index'];tex=source_images[doc['textures'][tex_idx]['source']]
    texdata=np.asarray(tex);uvmean=uv[tris].mean(axis=1)%1
    colors=texdata[(uvmean[:,1]*(tex.height-1)).astype(int),(uvmean[:,0]*(tex.width-1)).astype(int)].copy()
    sheet=Image.new('RGB',(960,255),'#f3f1e9')
    for idx,degrees in enumerate([0,90,180,270]):
        theta=np.deg2rad(degrees);cs,sn=np.cos(theta),np.sin(theta);x=pos[:,0]*cs-pos[:,2]*sn;z=pos[:,0]*sn+pos[:,2]*cs
        h=pos[:,1]*.95-z*.31;depth=pos[:,1]*.31+z*.95
        scale=207/max(np.ptp(x),np.ptp(h),.01)
        screen=np.column_stack(((x-(x.min()+x.max())/2)*scale+120,-(h-(h.min()+h.max())/2)*scale+116)).astype(np.int32)
        img=np.full((232,240,3),[231,232,225],dtype=np.uint8)
        for i in np.argsort(depth[tris].mean(axis=1)):
            cv2.fillConvexPoly(img,screen[tris[i]],colors[i].tolist())
        sheet.paste(Image.fromarray(img),(240*idx,0));ImageDraw.Draw(sheet).text((240*idx+9,237),f'{path.stem} / {degrees} deg',fill='#20382e')
    target=ROOT/'review/api';target.mkdir(parents=True,exist_ok=True);sheet.save(target/(path.stem+'.jpg'))
if __name__=='__main__':
    for p in (ROOT/'assets/lux3d').glob('*.glb'):
        if p.stem!='sports-hall':pack(p)
