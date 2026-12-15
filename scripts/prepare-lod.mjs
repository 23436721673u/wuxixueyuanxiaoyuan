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

// Only the generated, single-primitive accessory models have this layout.
// Leave authored landmarks, source GLBs, seams and image buffer views intact.
export async function compactAccessory(glb){
  const jsonLength=glb.readUInt32LE(12);
  const doc=JSON.parse(glb.subarray(20,20+jsonLength));
  const primitive=doc.meshes[0].primitives[0];
  if(doc.meshes.length!==1||doc.meshes[0].primitives.length!==1||doc.accessors.length!==4)return glb;
  const {POSITION,NORMAL,TEXCOORD_0}=primitive.attributes;
  const attrs=[POSITION,NORMAL,TEXCOORD_0].map(i=>doc.accessors[i]);
  const faces=doc.accessors[primitive.indices];
  if(attrs.some(a=>!a||a.componentType!==5126)||faces.componentType!==5125||
     doc.accessors.some(a=>a.sparse||a.byteOffset||doc.bufferViews[a.bufferView].byteStride))return glb;
  const binary=glb.subarray(28+jsonLength);
  const views=doc.bufferViews.map(v=>binary.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength));
  function array(a,Type){
    const data=views[a.bufferView];
    return new Type(data.buffer,data.byteOffset,data.length/4);
  }
  const positions=array(attrs[0],Float32Array);
  const index=array(faces,Uint32Array);
  await MeshoptSimplifier.ready;
  const [simplified]=MeshoptSimplifier.simplify(index,positions,3,Math.floor(index.length*.34/3)*3,.008);
  const [remap,count]=MeshoptSimplifier.compactMesh(simplified);
  if(count>65535||!count)return glb;
  for(const attr of attrs){
    const stride=attr.type==='VEC3'?3:2,source=array(attr,Float32Array);
    const target=new Float32Array(count*stride);
    const precision=attr===attrs[0]?65536:4096;
    for(let i=0;i<remap.length;i++){
      const next=remap[i];
      if(next>=count)continue;
      for(let j=0;j<stride;j++)target[next*stride+j]=Math.round(source[i*stride+j]*precision)/precision;
    }
    attr.count=count;
    if(attr===attrs[0]){
      attr.min=[Infinity,Infinity,Infinity];attr.max=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<target.length;i++){
        attr.min[i%3]=Math.min(attr.min[i%3],target[i]);
        attr.max[i%3]=Math.max(attr.max[i%3],target[i]);
      }
    }else{delete attr.min;delete attr.max;}
    views[attr.bufferView]=Buffer.from(target.buffer);
  }
  faces.componentType=5123;faces.count=simplified.length;
  faces.min=[0];faces.max=[count-1];
  views[faces.bufferView]=Buffer.from(new Uint16Array(simplified).buffer);
  let total=0;
  doc.bufferViews.forEach((v,i)=>{
    v.byteOffset=total;v.byteLength=views[i].length;
    total+=(v.byteLength+3)&~3;
  });
  doc.buffers[0].byteLength=total;
  const json=Buffer.from(JSON.stringify(doc)),padded=(json.length+3)&~3;
  const out=Buffer.alloc(28+padded+total);
  glb.copy(out,0,0,20);out.writeUInt32LE(out.length,8);out.writeUInt32LE(padded,12);
  out.fill(32,20,20+padded);json.copy(out,20);
  out.writeUInt32LE(total,20+padded);out.writeUInt32LE(0x004e4942,24+padded);
  views.forEach((v,i)=>v.copy(out,28+padded+doc.bufferViews[i].byteOffset));
  return out;
}
