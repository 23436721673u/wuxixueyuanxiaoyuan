"""blender -b --factory-startup -P scripts/blender_library.py"""
import bpy
import math
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
def material(name,color,metal,rough):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*color,1);shader.inputs['Metallic'].default_value=metal;shader.inputs['Roughness'].default_value=rough
    return m
stone=material('浅砂色金属复合板',(.64,.58,.45),.38,.41);glass=material('中央蓝灰色穹顶',(.085,.24,.28),.56,.18)
metal=material('放射铝合金立缝',(.34,.39,.40),.7,.32);trim=material('石灰色檐缘',(.71,.68,.59),.12,.52)
def lathe(name,section,mat):
    vertices=[];faces=[];steps=128
    for r,h in section:
        for j in range(steps):
            a=2*math.pi*j/steps;vertices.append((r*math.cos(a),r*math.sin(a),h))
    for k in range(len(section)-1):
        for j in range(steps):
            a=k*steps+j;b=k*steps+(j+1)%steps;faces.append((a,b,b+steps,a+steps))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vertices,[],faces);mesh.materials.append(mat);mesh.update()
    obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj);return obj
terra=material('陶土圆鼓',(.42,.135,.072),.08,.60)
lathe('斜切屋面',[(0,.45),(35,.45),(35,.12),(0,.12)],trim)
deck=scene.collection.objects.get('斜切屋面')
for v in deck.data.vertices:
    v.co.z+=(v.co.y-v.co.x)*3.2/35
lathe('陶土天窗圆鼓',[(12,-1.75),(12,3.8),(11.6,3.8),(11.6,-1.75)],terra)
lathe('锥形玻璃天窗',[(12,3.8),(.08,8.6)],glass)
curve=bpy.data.curves.new('天窗钢结构','CURVE');curve.dimensions='3D';curve.bevel_depth=.17;curve.bevel_resolution=1
def line(a,b):
    spline=curve.splines.new('POLY');spline.points.add(1)
    for point,xyz in zip(spline.points,(a,b)):point.co=(*xyz,1)
for j in range(36):
    a=j*math.tau/36
    line((12*math.cos(a),12*math.sin(a),3.86),(0,0,8.67))
for j in range(3):
    a=j*math.tau/3
    line((9*math.cos(a),9*math.sin(a),5.3),(0,0,15))
obj=bpy.data.objects.new('白色三脚尖塔与天窗分格',curve);scene.collection.objects.link(obj);curve.materials.append(trim)
scene['依据']='按本轮斜屋面、陶土鼓座、锥形玻璃天窗与三脚尖塔文字纠偏，尺寸估算。'
out=ROOT/'assets/blender';out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'明湖图书馆屋面.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets/web/library-precision.glb'),export_format='GLB',export_yup=True)
