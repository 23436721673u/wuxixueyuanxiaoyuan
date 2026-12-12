import {treeMesh} from './tree-species.js';
import * as T from 'three';

// Whole-tree views provide the silhouette. Sloping crown patches retain volume from above.
function crownGeometry(species,rich){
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

export function plantCampus(group,points){
  const map=new T.TextureLoader().load('data:image/webp;base64,'+document.getElementById('species-atlas').textContent);
  map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshStandardMaterial({name:'树冠与分枝 · 50号参考',map,side:T.DoubleSide,alphaTest:.42,roughness:.96});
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
  const relief=new T.CanvasTexture(leaf);relief.wrapS=relief.wrapT=T.RepeatWrapping;solid.alphaTest=.36;solid.map=relief;solid.bumpMap=relief;solid.bumpScale=.035;
  const autumn=mat.clone();autumn.color.set('#e37341');
  for(let j=0;j<points.length;j++)if(points[j].type===0&&j%12===0)points[j].type=5;
  for(let species=0;species<6;species++){
    const coarse=crownGeometry(species===5?0:species,false),medium=treeMesh(species,false),fine=treeMesh(species,true),cells=new Map();
    for(const p of points){
      if(p.type!==species)continue;
      const key=[Math.floor(p.x/120),Math.floor(p.z/120)].join('/');
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(p);
    }
    // At altitude all cells use the same atlas. Submit one buffer per
    // species instead of a draw for each visible neighbourhood.
    const count=Array.from(cells.values()).reduce((n,c)=>n+c.length,0);
    if(!count)continue;
    const overview=new T.InstancedMesh(coarse,species===5?autumn:mat,count);
    overview.visible=false;overview.receiveShadow=true;overview.userData.runtimeOnly=true;
    group.add(overview);
    let offset=0;
    for(const trees of cells.values()){
      const batch=new T.InstancedMesh(coarse,mat,trees.length);batch.name=['香樟','银杏','樱花','垂柳','灌木','红枫'][species];
      trees.forEach((p,i)=>{
        const h=p.size*[7.6,8.6,6.1,7.6,2.3,6.4][species];
        dummy.position.set(p.x,.18,p.z);dummy.rotation.y=i*2.39996;dummy.scale.setScalar(h);dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);overview.setMatrixAt(offset++,dummy.matrix);
      });
      batch.computeBoundingSphere();batch.receiveShadow=true;group.add(batch);batches.push({batch,overview,medium,fine,far:coarse,solid,photo:species===5?autumn:mat});
    }
  }
  return batches;
}
