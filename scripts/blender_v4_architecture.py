"""Blender background entry. Metres, south front at -Y, GLB Y-up on export."""
import math
from collections import defaultdict
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
# Individual assemblies stay named and editable. Repeated elements share geometry by finish.
palette = {
    'Porcelain': ('#f4f0e6', .46, .12), 'Steel': ('#aeb9b9', .30, .70),
    'Copper': ('#bd6237', .60, .18), 'CopperSun': ('#d88240', .47, .22),
    'Recess': ('#3b3936', .77, .06), 'Curtain': ('#34768b', .18, .48),
    'CurtainBlue': ('#4989a2', .21, .45), 'Interior': ('#716149', .40, .22),
    'Roof': ('#384047', .42, .55), 'RoofSeam': ('#626c73', .40, .60),
    'Limestone': ('#bfb6a7', .76, .04), 'NightLine': ('#eadabb', .53, .12),
}
def linear(n):
    c = int(n, 16)/255
    return c/12.92 if c < .04045 else ((c+.055)/1.055)**2.4

mats = {}
for key,(color,rough,metal) in palette.items():
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    c = tuple(linear(color[i:i+2]) for i in (1,3,5))+(1,)
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = c
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    m.diffuse_color = c
    mats[key] = m

parts = defaultdict(lambda: ([], []))
def solid(key, corners):
    pts,faces = parts[key]
    start = len(pts)
    pts.extend(corners)
    for face in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        faces.append(tuple(start+i for i in face))

def beam(key,a,b,width,depth):
    a,b = Vector(a),Vector(b)
    axis=(b-a).normalized()
    guide=Vector((0,1,0)) if abs(axis.y)<.95 else Vector((1,0,0))
    u=guide.cross(axis).normalized()*width/2
    v=axis.cross(u).normalized()*depth/2
    solid(key,[p+u*s+v*t for p in (a,b) for s,t in [(-1,-1),(1,-1),(1,1),(-1,1)]])

def box(key,x,y,z,w,d,h):
    solid(key,[(x+i*w/2,y+j*d/2,z+k*h/2) for k in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]])

def finish(name):
    objects=[]
    for key,(verts,faces) in parts.items():
        mesh=bpy.data.meshes.new(name+' · '+key)
        mesh.from_pydata(verts,[],faces)
        mesh.materials.append(mats[key])
        mesh.update()
        obj=bpy.data.objects.new(mesh.name,mesh)
        scene.collection.objects.link(obj)
        objects.append(obj)
    parts.clear()
    return objects

def export(name,objects):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects: ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets/web'/(name+'.glb')),use_selection=True,export_format='GLB')

# Stepped metal roof, full-height glazed gable, blade screens and independent outer frame.
for i in range(4):
    box('Limestone',0,-.4,i*.14+.07,49-i*.65,59-i*.65,.16)
for side in (-1,1):
    y=side*27
    for j in range(24):
        x=j*2-23
        h=12.7
        for floor in range(5):
            z0=.62+floor*3.6
            z1=min(h,z0+3.58)
            if z1>z0:
                box('CurtainBlue' if (j+floor)%7<2 else 'Curtain',x,y,(z0+z1)/2,1.96,.22,z1-z0)
        box('Steel',x-.98,y+side*.17,h/2+.25,.105,.22,h-.5)
    for z in [3.9,7.3,10.6]:
        w=min(47.8,(18-z)*8)
        box('Steel',0,y+side*.2,z,w,.27,.12)
    for j in range(-11,12):
        if abs(j)<3:continue
        x=j*1.85
        box('Copper',x,y+side*.62,5.18,1.35,.56,9.2)
        for k in range(11 if j%3==0 else 0):
            box('CopperSun',x,y+side*.99,1.2+k*.78,1.36,.21,.14)
    for j in range(11):
        x=(j-5)*4.7
        h=12.9
        box('Porcelain',x,y+side*1.05,h/2,.46,.62,h)
    for j in range(-2,3):
        box('Interior',j*1.83,y+side*.35,1.9,1.65,.13,2.65)
for side in (-1,1):
    x=side*23.65
    box('Recess',x,0,6.2,.28,54,11.4)
    for j in range(38):
        y=-26+j*1.41
        box('CopperSun' if j%4==0 else 'Copper',x+side*.37,y,5.98,.72,.58,10.8)
    for j in range(10):
        box('Porcelain',x+side*.95,-26.5+j*5.9,6.35,.52,.45,12.5)
# Folded hip roof with a shortened ridge. Each face has a closed underside.
def roof_face(points):
    vertices,faces=parts['Roof']
    n=len(points);start=len(vertices)
    vertices.extend(points);vertices.extend((x,y,z-.22) for x,y,z in points)
    faces.append(tuple(start+i for i in range(n)))
    faces.append(tuple(start+n+i for i in reversed(range(n))))
    for i in range(n):
        j=(i+1)%n
        faces.append((start+i,start+n+i,start+n+j,start+j))
eaves=[(-25,-29,13),(25,-29,13),(25,29,13),(-25,29,13)]
south=(0,-20,18.8);north=(0,20,18.8)
for face in [[eaves[0],eaves[1],south],[eaves[1],eaves[2],north,south],[eaves[2],eaves[3],north],[eaves[3],eaves[0],south,north]]:
    roof_face(face)
for i in range(3):
    box('Porcelain',0,12,17.8+i*1.25,16-i*2,15-i*2,2.4)
for side in [-1,1]:
    box('CurtainBlue',side*6,-6,17.86,2.6,6,.35)
# Photo 12 shows a glazed gable rising above the front eave.
for j in range(24):
    x=-23+j*2
    height=18.9-abs(x)*.244
    box('CurtainBlue',x,-27.3,(height+12.61)/2,1.97,.25,height-12.61)
for j in range(11):
    x=(j-5)*4.7;top=19.1-abs(x)*.244
    box('Porcelain',x,-28.12,(top+12.7)/2,.46,.58,top-12.7)
for side in (-1,1):
    beam('Porcelain',(0,-28.25,19.2),(side*24.9,-28.25,13.1),.77,.84)
    roof_face([(0,-28.15,19.0),(side*25,-28.15,13.03),(side*25,-20,13.03),(0,-20,19.0)])
hall=finish('滨江大礼堂')
export('hall-v4',hall)

# The photo and satellite constrain the circular perimeter. Two recessed gallery levels
# and independent radial columns leave readable shadows underneath the existing roof.
def pt(r,a,h):
    return (r*math.cos(a),r*math.sin(a),h)
for j in range(80):
    a=math.tau*j/80
    b=math.tau*(j+1)/80
    def ringpoint(radius,angle,storey):
        # Local +Y is north and -X is west.
        full=23.4+3.2*(math.sin(angle)-math.cos(angle))
        return pt(radius,angle,.35+storey*full/6)
    for floor in range(6):
        corners=[(32.9,a),(33.4,a),(33.4,b),(32.9,b)]
        solid('Interior' if j%6==2 and floor>1 else 'CurtainBlue' if j%4 else 'Curtain',[ringpoint(r,t,h) for h in (floor,floor+1) for r,t in corners])
        angle=(a+b)/2
        lake_opening=math.cos(angle)>.64 and floor<2
        if j%3==0 and not lake_opening:
            solid('Copper',[ringpoint(r,t,h) for h in (floor,floor+1) for r,t in [(33.3,a),(33.9,a),(33.9,b),(33.3,b)]])
        trim_key='Curtain' if lake_opening else 'Porcelain'
        solid(trim_key,[ringpoint(r,t,h) for h in (floor+.87,floor+1) for r,t in [(32.9,a),(35,a),(35,b),(32.9,b)]])
        if not lake_opening:
            beam('NightLine',ringpoint(35.02,a,floor+.91),ringpoint(35.02,b,floor+.91),.10,.10)
        beam('Steel',ringpoint(33.5,a,floor),ringpoint(33.5,a,floor+1),.09,.13)
    if math.cos((a+b)/2)>.63:
        def arch_height(t):
            return .36+6.6*max(0,1-(math.sin(t)/.64)**2)
        solid('Copper',[pt(r,t,h(t)) for h in (arch_height,lambda _:8.2) for r,t in [(34,a),(35.25,a),(35.25,b),(34,b)]])
        beam('Limestone',pt(35.29,a,arch_height(a)),pt(35.29,b,arch_height(b)),.18,.18)
    solid('Limestone',[pt(r,t,h) for h in (.02,.4) for r,t in [(31,a),(35.2,a),(35.2,b),(31,b)]])
# Southern entrance: paired terracotta returns and a projecting curved white canopy.
for side in (-1,1):
    box('Copper',side*8.6,-32.5,3.4,2.2,7.4,6.8)
for i in range(24):
    a=math.radians(252+i*1.5);b=a+math.radians(1.5)
    solid('Porcelain',[pt(r,t,h) for h in (6.7,7.2) for r,t in [(32,a),(38,a),(38,b),(32,b)]])
library=finish('图书馆环廊')
export('library-gallery',library)
# Two glazed parabolic bays beneath the annex's continuous terracotta spandrel.
for j in range(96):
    a=math.tau*j/96;b=math.tau*(j+1)/96;t=(a+b)*.5
    soffit=6.3*max(0,1-(math.sin(2*(t+.3))/.89)**2) if math.cos(2*(t+.3))>0 else 0
    if soffit>.1:
        solid('Curtain',[pt(r,ang,h) for h in (.04,soffit) for r,ang in [(11.3,a),(11.5,a),(11.5,b),(11.3,b)]])
        beam('Steel',pt(11.55,a,.1),pt(11.55,a,soffit),.12,.12)
    solid('Copper',[pt(r,ang,h) for h in (soffit,8.8) for r,ang in [(11.6,a),(12,a),(12,b),(11.6,b)]])
    solid('Limestone',[pt(r,ang,h) for h in (8.8,9.3) for r,ang in [(.001,a),(12.2,a),(12.2,b),(.001,b)]])
annex=finish('图书馆东北副楼')
export('library-annex',annex)
for obj in annex:obj.location.x=155
# Store the two editable component models apart on the workbench.
for ob in library: ob.location.x=90
scene['建模依据']='按本轮文字纠偏重建，立面开间、坡度及绝对高度待 v5 实拍复核。'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/blender/礼堂与图书馆环廊_v4.blend'),compress=True)
