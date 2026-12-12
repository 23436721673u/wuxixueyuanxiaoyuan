"""Build the north court facade and long-span gym from v2 reference 32."""
from pathlib import Path
import bpy, math
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene;scene.unit_settings.system='METRIC'
def mat(name,color,metal=0,rough=.62):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
    return m
ivory=mat('水泥灰白柱与檐线',(.69,.68,.63));brick=mat('照片32 · 砖红外墙',(.39,.17,.13))
glass=mat('蓝灰玻璃',(.095,.16,.205),.48,.2);steel=mat('铝合金银灰板',(.48,.52,.53),.64,.36)
stone=mat('基座石材',(.41,.39,.37));dark=mat('窗框',(.13,.15,.16),.55,.43)
def box(name,x,y,z,w,d,h,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=bpy.context.object;o.name=name;o.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);return o
box('建筑全深度基座',0,0,.28,57,96,.56,stone);box('大跨主厅',0,-3,5.65,54,84,10.7,ivory)
for side in [-1,1]:
    y=side*44
    box('庭院侧砖红裙墙',0,y,6.2,54,.6,8.5,brick)
    for j in range(10):
        x=-23+j*5.14
        for level in range(3):
            z=2+level*3.25
            box('水平窗带',x,y+side*.43,z,4.18,.16,1.8,glass)
            for dx in [-1,0,1]:box('窗框分格',x+dx,y+side*.54,z,.075,.07,1.8,dark)
        box('独立柱列',x-2.46,y+side*1.25,5.85,.49,.65,11.4,ivory)
    for z in [3.34,6.64,9.92,11.52]:box('水平金属檐带',0,y+side*.98,z,55.6,1.8,.4,steel)
box('方形楼梯塔侧壁',-25,42,6.78,4.8,6.6,13.05,ivory)
for z in [2.35,5.75,9.15]:box('楼梯塔玻璃',-25,45.34,z,3.52,.12,2.5,glass)
for side in [-1,1]:
    x=side*27.1
    for j in range(13):
        y=-38+j*6.18
        box('长边高侧窗',x,y,8.16,.18,4.55,2.1,glass)
        box('外侧竖肋',x+side*.3,y-2.4,5.6,.56,.48,10.6,ivory)
verts=[];faces=[]
for j in range(33):
    x=-28+56*j/32;h=11.4+1.64*(1-(x/28)**2)
    verts.extend([(x,-45,h),(x,45,h),(x,-45,h-.3),(x,45,h-.3)])
    if j:
        i=4*(j-1);faces.extend([(i,i+4,i+5,i+1),(i+2,i+3,i+7,i+6),(i,i+2,i+6,i+4),(i+1,i+5,i+7,i+3)])
mesh=bpy.data.meshes.new('弧形钢屋盖');mesh.from_pydata(verts,[],faces);mesh.materials.append(steel);mesh.update()
scene.collection.objects.link(bpy.data.objects.new('弧形金属大跨屋盖',mesh))
# White standing-seam vault, ridge lanterns and entrance shading.
roofmetal=ivory
for j in range(25):
    x=-27+j*2.25
    z=11.4+1.64*(1-(x/28)**2)
    box('大跨屋面立缝',x,0,z+.09,.10,89.8,.16,roofmetal)
for y in [-27,-9,9,27]:
    box('高侧采光带',0,y,13.12,4.6,12,.30,glass)
    for dx in [-2.35,2.35]:box('采光窗泛水',dx,y,13.23,.15,12.3,.17,steel)
for sign in [-1,1]:
    box('观众入口挑檐',0,sign*46.4,4.25,18.4,4.7,.36,ivory)
    for n in range(4):
        box('观众入口石阶',0,sign*(47.4-n*.40),.16+n*.12,18-n*.35,4.4-n*.62,.24,stone)
clay=mat('烧制陶土遮阳板',(.67,.147,.053),.09,.58)
solar=mat('深蓝光伏玻璃',(.021,.064,.146),.48,.25)
for side in [-1,1]:
    for j in range(28):
        y=-38+j*2.8
        fin=box('陶土遮阳板',side*27.8,y,5.75,.72,.27,10.6,clay)
        fin.rotation_euler.z=side*.24
    for j in range(8):
        x=-23+j*6.5
        col=box('米白斜切入口柱',x,side*46.7,6.15,.64,1.12,11.9,ivory)
        col.rotation_euler.x=-side*.11
    edge=box('深柱廊挑檐',0,side*46.5,12.15,54.2,5.6,.54,ivory)
    edge.rotation_euler.x=side*.10
for side in [-1,1]:
    for j in range(4):
        x=side*(6+j*5.3)
        for k in range(6):
            panel=box('南翼屋面光伏板',x,-40+k*3.5,11.89+1.64*(1-(x/28)**2),4.9,3.12,.14,solar)
            panel.rotation_euler.y=x*.0042
scene['参考']='32 号照片的北侧柱廊、砖红填充墙、金属檐带。其余立面、屋顶跨度和高度均为估算。'
out=ROOT/'assets/blender';out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'体育馆柱廊与屋盖.blend'),compress=True)
for m in [ivory,brick,glass,steel,stone,dark,clay,solar]:
    items=[obj for obj in list(scene.objects) if obj.type=='MESH' and obj.data.materials and obj.data.materials[0]==m]
    if not items:continue
    bpy.ops.object.select_all(action='DESELECT')
    for obj in items:obj.select_set(True)
    bpy.context.view_layer.objects.active=items[0];bpy.ops.object.join();items[0].name=m.name
bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets/web/gym-precision.glb'),export_format='GLB',export_yup=True)
