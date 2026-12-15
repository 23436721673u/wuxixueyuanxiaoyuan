"""blender -b --factory-startup -P scripts/assemble_blender.py"""
from pathlib import Path
import bpy,json,math
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'.build/campus-assembly.glb'))
rows={str(b['i']):b for b in json.loads((root/'data/buildings.json').read_text(encoding='utf8'))}
for obj in bpy.context.scene.objects:
    if obj.name.startswith('建筑 '):
        row=rows.get(obj.name[3:].split('.')[0])
        if row:
            obj.name=row['name'] or ('校园建筑 '+str(row['i']));obj['heightSource']=row['heightBasis']
            obj['storeys']=row['floors']
            obj['modelHeightM']=row.get('modelHeight',row['floors']*3.4)
            obj['osm_id']=str(row.get('osm') or '总平面图补绘')
bpy.context.scene.unit_settings.system='METRIC'
bpy.context.scene['模型说明']='米制编辑工程。按核查表分栋控高，未测绘楼层与米数为估算，着色器水面与交互灯光以离线网页为准。'

# Reproduce the browser's local metre coordinates in Blender, with Y pointing north.
scene=bpy.context.scene
world=bpy.data.worlds.new('晴昼云层 · Poly Haven CC0')
scene.world=world
world.use_nodes=True
nodes=world.node_tree.nodes
links=world.node_tree.links
sky=nodes.new('ShaderNodeTexEnvironment')
sky.image=bpy.data.images.load(str(root/'assets/daylight.webp'))
sky.location=(-540,10)
bg=next(node for node in nodes if node.type=='BACKGROUND')
bg.inputs['Strength'].default_value=.78
links.new(sky.outputs['Color'],bg.inputs['Color'])
def add_object(name,data,location):
    obj=bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    obj.location=location
    return obj
solar=bpy.data.lights.new('上午日照','SUN')
solar.energy=3.55
solar.angle=math.radians(1.65)
solar.color=(1,.92,.79)
sun=add_object('日照',solar,(-590,-300,830))
sun.rotation_euler=(-sun.location).to_track_quat('-Z','Y').to_euler()
for name,focus,distance,theta,phi in [
        ('红豆财富广场',(-1103,1105,76),483,.63,1.21),
        ('西北衔接',(-901,1029,54),1030,.60,1.18),
        ('未来技术实训基地',(666,-285,11),313,.52,.86),
        ('明湖与教学区',(30,31,13),235,1.17,1.361),
        ('滨江大礼堂',(76,-219,10),99,.23,1.484),
        ('校园鸟瞰',(46,-98,0),1290,-.19,.845),
        ('锡东全景鸟瞰',(28,-344,14),4240,-.039,.762),
        ('东站商务区',(-1050,1480,38),785,.63,1.334),
        ('京沪高铁与九里河',(-267,876,13),215,.11,1.351),
        ('校园西侧住宅',(-363,68,32),402,1.58,1.145),
        ('南门校名墙',(75.9,-410.7,3),63,.09,1.456),
        ('西门牌坊',(-317.56,-82.5,3),48,-1.36,1.44),
        ('北门门架',(32.68,443.04,3),40,-2.4,1.44),
        ('九里东韵',(-499,-259,8),195,1.56,1.016),
        ('礼堂与旗台',(75.9,-241,8),147,.21,1.441),
        ('主体育场看台',(388,-15,6),237,.61,1.05),
        ('生态岛',(81,-41,2.6),36,1.16,1.28)]:
    direction=Vector((math.sin(theta)*math.sin(phi),-math.cos(theta)*math.sin(phi),math.cos(phi)))
    cam=bpy.data.cameras.new(name)
    cam.lens=22 if name=='锡东全景鸟瞰' else 26
    cam.clip_end=9000
    eye=add_object(name,cam,Vector(focus)+distance*direction)
    eye.rotation_euler=(-direction).to_track_quat('-Z','Y').to_euler()
    if name=='明湖与教学区':scene.camera=eye

# Replace the browser's camera-facing trees with a lightweight editable point
# layer. One source mesh drives all riverside, farm and avenue instances.
def district_planting():
    trees=json.loads((root/'data/xidong.json').read_text(encoding='utf8'))['trees']
    source=next(o for o in scene.objects if o.type=='MESH' and o.name.startswith('香樟'))
    tree=add_object('锡东 · 行道树原型',source.data,(0,0,0))
    reduce=tree.modifiers.new('简化枝叶','DECIMATE')
    reduce.ratio=.25
    tree.hide_render=True
    tree.hide_set(True)
    points=bpy.data.meshes.new('锡东植被点')
    points.from_pydata([(x,y,-.13) for x,y,h in trees],[],[])
    points.update()
    for key,values in [('tree_scale',[h*1.19 for x,y,h in trees]),
                       ('tree_turn',[i*2.39996%(2*math.pi) for i in range(len(trees))])]:
        layer=points.attributes.new(key,'FLOAT','POINT')
        layer.data.foreach_set('value',values)
    stand=add_object('锡东 · 滨河、田埂与街道绿化',points,(0,0,0))
    mod=stand.modifiers.new('植被实例','NODES')
    graph=bpy.data.node_groups.new('锡东 · 行道树与河岸林带','GeometryNodeTree')
    mod.node_group=graph
    for role in ['INPUT','OUTPUT']:
        graph.interface.new_socket(name='Geometry',in_out=role,socket_type='NodeSocketGeometry')
    def node(kind,x,y):
        item=graph.nodes.new(kind)
        item.location=(x,y)
        return item
    data_in=node('NodeGroupInput',-600,300)
    data_out=node('NodeGroupOutput',400,300)
    inst=node('GeometryNodeInstanceOnPoints',100,300)
    ref=node('GeometryNodeObjectInfo',-600,100)
    ref.transform_space='ORIGINAL'
    ref.inputs['Object'].default_value=tree
    connect=graph.links.new
    connect(data_in.outputs['Geometry'],inst.inputs['Points'])
    connect(ref.outputs['Geometry'],inst.inputs['Instance'])
    for i,key in enumerate(['tree_turn','tree_scale']):
        attr=node('GeometryNodeInputNamedAttribute',-600,-200-i*200)
        attr.data_type='FLOAT'
        attr.inputs['Name'].default_value=key
        if i==0:
            vec=node('ShaderNodeCombineXYZ',-300,-150)
            connect(attr.outputs['Attribute'],vec.inputs['Z'])
            connect(vec.outputs[0],inst.inputs['Rotation'])
        else:
            connect(attr.outputs['Attribute'],inst.inputs['Scale'])
    connect(inst.outputs['Instances'],data_out.inputs['Geometry'])
    bpy.context.view_layer.update()
    print('XIDONG_TREES',len(points.vertices))
district_planting()

pins=bpy.data.collections.new('高德核对表 · 本地米制控制点（不参与渲染）')
scene.collection.children.link(pins)
for p in json.loads((root/'data/xidong.json').read_text(encoding='utf8'))['places']:
    obj=bpy.data.objects.new('定位 · '+p['name'],None)
    obj.empty_display_type='CIRCLE';obj.empty_display_size=5
    obj.location=(p['x'],p['n'],.8);obj.hide_render=True
    obj['control_id']=p['id'];obj['distanceM']=p['distanceM'];obj['bearingDeg']=p['bearingDeg']
    obj['heightInfo']=p['desc'];pins.objects.link(obj)
pins.hide_viewport=True
scene.render.resolution_x=1920
scene.render.resolution_y=1080
bpy.ops.object.select_all(action='DESELECT')
print('WUXI_ASSEMBLY',len(scene.objects),'objects,',len(bpy.data.materials),'materials,',len(bpy.data.images),'images')

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':area.spaces.active.region_3d.view_distance=1250;area.spaces.active.clip_end=8000
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets/blender/无锡学院校园总装.blend'),compress=True)
