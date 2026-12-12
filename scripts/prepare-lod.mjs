import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptSimplifier} from 'meshoptimizer';
import {clipModel} from '../src/model-geometry.js';

export async function prepareLOD(glb,name){
  // Decode geometry only. The GLB's embedded image buffer views remain untouched.
  const jsonBytes=glb.readUInt32LE(12);
  const doc=JSON.parse(glb.subarray(20,20+jsonBytes));
  delete doc.images;
  delete doc.textures;
  delete doc.materials;
  for(const m of doc.meshes)for(const primitive of m.primitives)delete primitive.material;
  const json=Buffer.from(JSON.stringify(doc)),padded=(json.length+3)&~3;
  const bin=glb.subarray(20+jsonBytes);
  const data=Buffer.alloc(20+padded+bin.length,32);
  glb.copy(data,0,0,20);data.writeUInt32LE(data.length,8);data.writeUInt32LE(padded,12);
  json.copy(data,20);bin.copy(data,20+padded);
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  clipModel(scene,name);
  await MeshoptSimplifier.ready;
  const chunks=[];
  scene.traverse(o=>{
    if(!o.isMesh)return;
    const geo=o.geometry,idx=new Uint32Array(geo.index.array),positions=new Float32Array(geo.attributes.position.array);
    const target=Math.max(3,Math.floor(idx.length*.06/3)*3);
    const [reduced]=MeshoptSimplifier.simplify(idx,positions,3,target,.075);
    const length=Buffer.alloc(4);length.writeUInt32LE(reduced.length);
    chunks.push(length,Buffer.from(reduced.buffer,reduced.byteOffset,reduced.byteLength));
  });
  return Buffer.concat(chunks);
}
