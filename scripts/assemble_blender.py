"""blender -b --factory-startup -P scripts/assemble_blender.py"""
from pathlib import Path
import bpy,json
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'.build/campus-assembly.glb'))
rows={str(b['i']):b for b in json.loads((root/'data/buildings.json').read_text(encoding='utf8'))}
for obj in bpy.context.scene.objects:
    if obj.name.startswith('建筑 '):
        row=rows.get(obj.name[3:].split('.')[0])
        if row:
            obj.name=row['name'] or ('校园建筑 '+str(row['i']));obj['heightSource']=row['heightBasis']
            obj['osm_id']=str(row.get('osm') or '总平面图补绘')
bpy.context.scene.unit_settings.system='METRIC'
bpy.context.scene['模型说明']='米制编辑工程。建筑高度为估算，着色器水面与交互灯光以离线网页为准。'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':area.spaces.active.region_3d.view_distance=1250;area.spaces.active.clip_end=8000
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets/blender/无锡学院校园总装.blend'),compress=True)
