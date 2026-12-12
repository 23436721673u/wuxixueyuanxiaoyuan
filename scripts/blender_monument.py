"""Transfer the legible historical inscription in photo 38 onto the Lux3D stone."""
import bpy
from pathlib import Path
from mathutils import Vector

root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'assets/lux3d/hall-monument.glb'))
objects=[obj for obj in bpy.context.scene.objects if obj.type=='MESH']
points=[obj.matrix_world @ v.co for obj in objects for v in obj.data.vertices]
xmin,xmax=min(v.x for v in points),max(v.x for v in points)
zmin,zmax=min(v.z for v in points),max(v.z for v in points)
photo=bpy.data.images.load(str(root/'assets/finishes-source/礼堂前石牌正面.jpg'))
photo.pack()
for obj in objects:
    mesh=obj.data
    uv=mesh.uv_layers.active
    if uv is None: uv=mesh.uv_layers.new(name='UVMap')
    mat=bpy.data.materials.new('原照题字 · 38')
    mat.use_nodes=True
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=photo
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value=.82
    mat.node_tree.links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
    mesh.materials.append(mat);idx=len(mesh.materials)-1
    normal=obj.matrix_world.to_3x3().inverted().transposed()
    for poly in mesh.polygons:
        if (normal @ poly.normal).normalized().y>-.25:continue
        poly.material_index=idx
        for loop in poly.loop_indices:
            v=obj.matrix_world @ mesh.vertices[mesh.loops[loop].vertex_index].co
            uv.data[loop].uv=((v.x-xmin)/(xmax-xmin),(v.z-zmin)/(zmax-zmin))
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets/blender/礼堂石牌_v4.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'assets/web/hall-monument.glb'),export_format='GLB',export_image_format='JPEG',export_jpeg_quality=86)
