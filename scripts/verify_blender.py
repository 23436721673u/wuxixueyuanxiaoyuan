from pathlib import Path
import json
audit=json.loads((Path(__file__).resolve().parents[1]/'data/xidong-audit.json').read_text(encoding='utf8'))
import bpy
s=bpy.context.scene
cameras=[o.name for o in s.objects if o.type=='CAMERA']
missing=[i.name for i in bpy.data.images if i.source=='FILE' and not i.packed_file]
print('SCENE_SUMMARY:',len(s.objects),len(bpy.data.materials),len(bpy.data.images),cameras)
print('MISSING_IMAGES',missing[:5])
print('TREES',sum(1 for o in s.objects if o.name.startswith(('银杏','香樟','樱花','垂柳','灌木','红枫'))))
assert s.camera and len(cameras)==17
assert len(s.objects)>2000 and len(bpy.data.images)>40
assert not missing
assert any(m.name.startswith('明湖 · 水面') for m in bpy.data.materials)
city=[o for o in s.objects if 'xidong_id' in o]
print("DISTRICT",len(city),len({o["xidong_id"] for o in city}))
assert len(city)==len({o["xidong_id"] for o in city})==audit['osmBuildings']+audit['traced']
assert any('五星红旗' in o.name for o in s.objects)
assert any('九里东韵' in o.name for o in city)
assert all(o.type=="MESH" and len(o.material_slots)>=2 for o in city)
assert any(o.name.startswith('无锡东站') for o in s.objects)

stand=next(o for o in s.objects if o.name.startswith('锡东 · 滨河'))
assert len(stand.data.vertices)==audit['trees'] and len(stand.modifiers)==1
deps=bpy.context.evaluated_depsgraph_get()
n=sum(1 for i in deps.object_instances if i.is_instance and i.parent and i.parent.original==stand)
print("EVALUATED_INSTANCES",n)
assert n==audit['trees']
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'data/xidong.json').read_text(encoding='utf8'))
byid={str(b['id']):b for b in data['buildings']}
assert len([o for o in s.objects if 'control_id' in o])==len(data['places'])
peaks=[];heights=[];positions=[]
for o in city:
    src=byid[o['xidong_id']]
    assert int(o['storeys'])==src['f']
    top=max((o.matrix_world @ Vector(pt)).z for pt in o.bound_box)
    heights.append(abs(top-src['h']))
    positions.append((o.matrix_world.translation-Vector([*src['rect'][:2],0])).length)
    if src.get('group') in ('wealth','training'):peaks.append((src['name'],round(top,3)))
print('BUILDING_CAPS',peaks,'height error',max(heights),'origin error',max(positions))
assert max(heights)<.003 and max(positions)<.002
(root/'review/blender-check.json').write_text(json.dumps(dict(objects=len(s.objects),cameras=len(cameras),textures=len(bpy.data.images),missing=missing,trees=n,districtMeshes=len(city),maxHeightDeltaM=max(heights),maxCenterDeltaM=max(positions),landmarks=peaks),ensure_ascii=False,indent=2),encoding='utf8')
