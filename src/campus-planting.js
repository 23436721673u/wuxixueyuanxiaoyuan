import {treeMesh} from './tree-species.js';
import * as T from 'three';

// Whole-tree views provide the silhouette. Sloping crown patches retain volume from above.
export function crownGeometry(species,rich){
  const pos=[],uv=[],norm=[];
  const width=[1.08,.72,1.18,1.04,1.02][species],col=species%3,row=Math.floor(species/3);
  function face(corners,rect,normal){
    const [l,b,r,t]=rect;
    const tex=[[l,b],[r,b],[r,t],[l,t]];
    for(const i of [0,1,2,0,2,3]){
      pos.push(...corners[i]);norm.push(...normal);
      uv.push((col*512+4+504*tex[i][0])/1536,1-(row*512+4+504*(1-tex[i][1]))/1024);
    }
  }
  const layers=rich?3:2;
  for(let i=0;i<layers;i++){
    const a=i*Math.PI/layers,dx=Math.cos(a)*width/2,dz=Math.sin(a)*width/2;
    face([[-dx,0,-dz],[dx,0,dz],[dx,1,dz],[-dx,1,-dz]],[0,0,1,1],[.15,.97,.16]);
  }
  for(let j=0;j<(rich?7:4);j++){
    const a=j*2.4,d=.22*width,x=Math.cos(a)*d,z=Math.sin(a)*d,y=.65+.10*Math.sin(j*2);
    const tangent=[Math.sin(a)*d,-Math.cos(a)*d];
    face([[x-tangent[0],y-.12,z-tangent[1]],[x+tangent[0],y-.12,z+tangent[1]],
          [x*.4+tangent[0],y+.17,z*.4+tangent[1]],[x*.4-tangent[0],y+.17,z*.4-tangent[1]]],
          [.13,.47,.83,.97],[0,1,0]);
  }
  const g=new T.BufferGeometry();
  for(const [name,values,stride] of [['position',pos,3],['normal',norm,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(values,stride));
  return g;
}

export function plantCampus(group,points,map){
  const mat=new T.MeshStandardMaterial({name:'树冠与分枝 · 50号参考',map,side:T.DoubleSide,alphaTest:.68,roughness:.96});
  const dummy=new T.Object3D(),batches=[];
  const solid=new T.MeshStandardMaterial({name:'渐层树冠与枝干',vertexColors:true,side:T.DoubleSide,roughness:.94});
  const leaf=document.createElement('canvas');leaf.width=256;leaf.height=128;
  const paint=leaf.getContext('2d');paint.fillStyle='#a7aca0';paint.fillRect(0,0,128,128);
  let seed=9181;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let j=0;j<1800;j++){const v=136+Math.floor(rand()*115);paint.fillStyle='rgb('+v+','+v+','+v+')';paint.beginPath();paint.ellipse(rand()*128,rand()*128,1+rand()*3,.7+rand(),rand()*3.14,0,Math.PI*2);paint.fill();}
  // Right half of the atlas is a transparent branch spray. The left half supplies bark and inner crown texture.
  paint.translate(128,0);
  for(let branch=0;branch<7;branch++){
    const bx=64,by=123,ex=10+branch*18,ey=3+Math.abs(branch-3)*8;
    paint.strokeStyle='#afb0a9';paint.lineWidth=1.6;paint.beginPath();paint.moveTo(bx,by);paint.quadraticCurveTo(ex,80,ex,ey);paint.stroke();
    for(let n=0;n<11;n++)for(const sign of [-1,1]){
      const t=(n+.3)/11,l=4+rand()*4,x=(1-t)*(1-t)*bx+(2*t-t*t)*ex,y=by*(1-t)+ey*t;
      const v=174+Math.floor(rand()*78);paint.fillStyle='rgb('+v+','+v+','+v+')';
      paint.beginPath();paint.ellipse(x+sign*l*.53,y-2,l,2.3+rand()*1.5,-sign*.65,0,Math.PI*2);paint.fill();
    }
  }
  const relief=new T.CanvasTexture(leaf);relief.wrapS=relief.wrapT=T.RepeatWrapping;solid.alphaTest=.56;solid.map=relief;solid.bumpMap=relief;solid.bumpScale=.035;
  mat.color.set('#c9ddba');
  map.anisotropy=4;
  map.premultiplyAlpha=true;map.needsUpdate=true;
  // Photographic leaf cards are already lit. Orient back faces upward as well.
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal*=faceDirection;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight=(outgoingLight*.62+diffuseColor.rgb*vec3(.37,.46,.40)+vec3(.008,.018,.009))*smoothstep(.23,.94,diffuseColor.a);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey=()=>'foliage-canopy';
  solid.color.setRGB(1.14,1.20,1.08);
  solid.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight+=diffuseColor.rgb*.39;\n#include <opaque_fragment>');
  };
  const autumn=mat.clone();autumn.color.set('#df9555');autumn.onBeforeCompile=mat.onBeforeCompile;autumn.customProgramCacheKey=mat.customProgramCacheKey;
  for(let j=0;j<points.length;j++)if(points[j].type===0&&j%34===0)points[j].type=5;
  for(let species=0;species<6;species++){
    const entries=points.filter(p=>p.type===species);
    if(!entries.length)continue;
    const coarse=crownGeometry(species===5?0:species,false);
    const medium=treeMesh(species,false),fine=treeMesh(species,true);
    const n=entries.length;
    const overview=new T.InstancedMesh(coarse,species===5?autumn:mat,n);
    const batch=new T.InstancedMesh(medium,solid,n);
    overview.userData.runtimeOnly=true;
    const label=['香樟','银杏','樱花','垂柳','灌木','红枫'][species];
    batch.name=label;overview.name=label+' · 远景';
    for(const obj of [batch,overview]){
      obj.castShadow=true;obj.frustumCulled=false;
      obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
      obj.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
      group.add(obj);
    }
    const matrices=new Float32Array(16*n),colors=new Float32Array(3*n);
    entries.forEach((p,i)=>{
      const h=p.size*[7.6,8.6,6.1,7.6,2.3,6.4][species];
      dummy.position.set(p.x,.18,p.z);dummy.rotation.y=i*2.39996;dummy.scale.setScalar(h);dummy.updateMatrix();
      dummy.matrix.toArray(matrices,i*16);
      colors.set([.86+.13*Math.sin(i*13),.95+.12*Math.cos(i*7),.91+.15*Math.sin(i*5)],i*3);
    });
    // Repartition only after moving 3 m. A tree is always in exactly one draw.
    const last=new T.Vector3(Infinity,0,0);
    let previous=-1;
    function update(eye,radius,detailed){
      const range=eye.y>radius+6?0:radius;
      if(previous===range&&(!range||eye.distanceToSquared(last)<9))return;
      previous=range;last.copy(eye);
      batch.geometry=detailed?fine:medium;
      batch.count=overview.count=0;
      for(let i=0;i<n;i++){
        const p=entries[i],dx=p.x-eye.x,dz=p.z-eye.z;
        const m=dx*dx+dz*dz+(eye.y-4)**2<range*range?batch:overview;
        const index=m.count++;
        m.instanceMatrix.array.set(matrices.subarray(i*16,i*16+16),index*16);
        m.instanceColor.array.set(colors.subarray(i*3,i*3+3),index*3);
      }
      for(const obj of [batch,overview]){
        obj.visible=obj.count>0;
        obj.instanceMatrix.needsUpdate=true;obj.instanceColor.needsUpdate=true;
      }
    }
    batches.push({batch,overview,update});
  }
  return batches;
}
