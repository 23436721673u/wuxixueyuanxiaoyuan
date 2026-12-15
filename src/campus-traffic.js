import * as T from 'three';
import {Batch} from './xidong-geometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import data from '../data/xidong.json';

// Shared clock for stop lines and lamp heads. No vehicle or light owns a draw call.
const period=36, half=period/2;
function carBody(){
 const shapes=[];
 function part(g,x,y,z,tint,channel=0){
  g.translate(x,y,z);
  const n=g.attributes.position.count,col=new Float32Array(n*3);
  const c=new T.Color(tint);for(let j=0;j<n;j++)c.toArray(col,j*3);
  g.setAttribute('color',new T.BufferAttribute(col,3));
  g.setAttribute('part',new T.BufferAttribute(new Float32Array(n).fill(channel),1));
  shapes.push(g);
 }
 const box=(x,y,z,a,b,c,...t)=>part(new T.BoxGeometry(a,b,c),x,y,z,...t);
 box(0,.37,0,4.38,.28,1.78,0x303942);
 box(0,.68,0,4.49,.48,1.81,0xffffff,1);
 const hatch=new T.BoxGeometry(3.17,.66,1.68),p=hatch.attributes.position;
 for(let i=0;i<p.count;i++)if(p.getY(i)>0){
   p.setX(i,p.getX(i)*.65-.072);p.setZ(i,p.getZ(i)*.9);
 }
 hatch.computeVertexNormals();part(hatch,-.13,1.19,0,0x29404e);
 box(-.203,1.53,0,2.07,.078,1.54,0xffffff,1);
 box(-.12,1.188,0,.09,.647,1.602,0x16232c);
 box(2.248,.56,0,.04,.19,.82,0x1a262b);
 for(const sign of [-1,1]){
  box(2.253,.745,sign*.611,.045,.155,.448,0xfff7cb,2);
  box(-2.253,.725,sign*.64,.045,.168,.437,0xdd2d1c,3);
  for(const side of [-1,1]){
   part(new T.CylinderGeometry(.342,.342,.21,8).rotateX(Math.PI/2),side*1.45,.345,sign*.846,0x1e2529);
   part(new T.CylinderGeometry(.194,.194,.022,8).rotateX(Math.PI/2),side*1.45,.345,sign*.96,0xb5b9bd);
  }
 }
 return mergeGeometries(shapes);
}
function vehicleMaterial(night){
 const m=new T.MeshLambertMaterial({vertexColors:true});
 m.onBeforeCompile=s=>{
  s.uniforms.lampTime=night;
  s.vertexShader='attribute float part;varying float carPart;\n'+s.vertexShader.replace('#include <color_vertex>',`
   #include <color_vertex>
   carPart=part;
   if(abs(part-1.)>.2)vColor.xyz=color.xyz;`);
  s.fragmentShader='uniform float lampTime;varying float carPart;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    if(carPart>1.5)outgoingLight+=diffuseColor.rgb*(.66+3.*lampTime);
    #include <opaque_fragment>`);
 };
 return m;
}

export function traffic(roads,night){
 const source=new Map(data.roads.map(r=>[r.name,r]));
 const group=new T.Group();group.name='锡东动态交通';group.userData.runtimeOnly=true;roads.add(group);
 // Build both directions as lane paths, including signed elevation over river bridges.
 const routes=[
  ['锡山大道'],['锡东大道'],['新韵南路','新韵北路'],['东翔路'],['山河路'],['和祥路'],
  ['润锡路','润锡中路','润锡北路'],['文瑞路'],['兴越路','盛丰街'],['锦安南路','东宁路'],
  ['大成路'],['水岸街'],['翔云路'],['盘龙二路'],['翔盛路'],['新华路高架'],['文景路']
 ];
 const batches=new Batch(),lines=[],clock={value:0},routesByName=new Map();
 routes.forEach((names,id)=>names.forEach(name=>routesByName.set(name,id)));
 const phases=new Map();
 for(const j of data.junctions){
   if(j.elevated)continue;
   const ids=[...new Set(j.streets.map(n=>routesByName.get(n)).filter(n=>n!=null))];
   if(ids.length<2)continue;
   phases.set(j.e+','+j.n,{ids,offset:Math.round(Math.abs(j.e*3+j.n*7))%period,
     radius:Math.max(...j.streets.map(n=>source.get(n).w))*.56+4});
 }
 function pose(path,d,out){
   const {p,lens}=path;let lo=0,hi=p.length-1;
   while(hi-lo>1){const m=(lo+hi)>>1;if(lens[m]<=d)lo=m;else hi=m;}
   const a=p[lo],b=p[hi],len=lens[hi]-lens[lo],t=(d-lens[lo])/len;
   const x=(b[0]-a[0])/len,y=(b[1]-a[1])/len;
   out.x=a[0]+t*(b[0]-a[0]);out.n=a[1]+t*(b[1]-a[1]);out.h=a[2]+t*(b[2]-a[2])+.067;
   out.ux=x;out.un=y;out.yaw=Math.atan2(y,x);out.grade=Math.atan2(b[2]-a[2],len);
 }
 function signal(path,d,offset){
   const a={};pose(path,d,a);
   const w=path.w,h=a.h,arm=w*.32+.25;
   function at(x,y,z){return [a.x+a.ux*x+a.un*y,a.n+a.un*x-a.ux*y,h+z]}
   function box(x,y,z,l,b,c,tint){
     const [e,n,v]=at(x,y,z);batches.box(e,n,v,l,b,c,a.yaw,tint,true,true);
   }
   box(0,w*.5+.15,3.1,.20,.20,6.55,0x505d61);
   box(0,w*.5+.15-arm*.5,6.29,.16,arm,.17,0x4a565b);
   const y=w*.5+.15-arm;
   box(0,y,5.63,.38,.63,1.76,0x142429);
   for(let i=0;i<3;i++){
     const z=6.14-i*.514;
     box(-.16,y,z+.225,.44,.54,.045,0x253036);
     for(let k=0;k<10;k++){
       const rim=j=>at(-.208,y+.204*Math.cos(j*.628319),z+.204*Math.sin(j*.628319));
       batches.triangle([at(-.208,y,z),rim(k),rim(k+1)],0xffffff,1+offset*3+i,()=>[0,0]);
     }
   }
   const span=w*.43;
   box(-.65,w*.266,.05,.36,span,.04,0xf0efdf);
   for(let s=-w*.42;s<w*.45;s+=1.08)box(1.55,s,.048,2.65,.49,.04,0xe3e6dc);
 }
 const palette=[0xe7e9e5,0x37536d,0xb6c0c3,0xededeb,0x282e3c,0xb74739,0x849599,0x36545c,0xfbfcff,0xb0a389];
 let total=0;
 routes.forEach((names,id)=>{
   const points=[];let width=Infinity;
   for(const name of names){
     const r=source.get(name);width=Math.min(width,r.w);
     points.push(...r.p.slice(points.length?1:0));
   }
   for(const side of [1,-1]){
     const p=side===1?points:points.slice().reverse(),lens=[0],stops=[];
     for(let i=1;i<p.length;i++)lens.push(lens[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));
     const length=lens.at(-1),path={p,lens,length,w:width};
     if(id!==15)p.forEach(([x,n],i)=>{
       const j=phases.get(x+','+n);if(!j||!j.ids.includes(id)||lens[i]<j.radius+5)return;
       const offset=(j.offset+(id===j.ids[0]?0:half))%period;
       signal(path,lens[i]-j.radius,offset);
       stops.push({d:lens[i]-j.radius-3.65,offset});
     });
     const limit=id===15?17:width>27?13:width>16?10.7:8.4;
     const n=Math.max(2,Math.round(length/(width>=20?116:165))),cars=[];
     for(let k=0;k<n;k++){
       cars.push({d:(k+.43)*length/n,speed:limit,index:total++});
     }
     const median=width>=22?Math.min(3.45,width*.115):0;
     lines.push({path,stops,cars,limit,offset:median/2+(width-median)/4/(width>=30?3:width>=18?2:1)});
   }
 });
 const poles=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 poles.onBeforeCompile=s=>{
   s.uniforms.phaseClock=clock;
   s.vertexShader='attribute float kind; varying float phaseCode;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nphaseCode=kind;');
   s.fragmentShader='uniform float phaseClock; varying float phaseCode;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
     if(phaseCode>.5){
       float v=floor(phaseCode+.5)-1.,tick=mod(phaseClock+floor(v/3.),36.);
       float index=mod(v,3.),lit=tick<14.?2.:tick<16.?1.:0.;
       vec3 lamp=index<.5?vec3(1.,.018,.005):index<1.5?vec3(1.,.54,.008):vec3(.004,.89,.28);
       outgoingLight=lamp*(abs(lit-index)<.3?3.6:.04);
     }
     #include <opaque_fragment>`);
 };
 const heads=batches.mesh(group,'路口 · 信号灯与停止线',poles);
 heads.userData.runtimeOnly=true;
 const fleet=new T.InstancedMesh(carBody(),vehicleMaterial(night),total),dummy=new T.Object3D(),v={};
 fleet.userData.runtimeOnly=true;fleet.name='机动车 · 双向分道';fleet.frustumCulled=false;fleet.instanceMatrix.setUsage(T.DynamicDrawUsage);
 fleet.raycast=heads.raycast=()=>{};group.add(fleet);
 const paint=palette.map(c=>new T.Color(c));fleet.setColorAt(0,paint[0]);fleet.instanceColor.setUsage(T.DynamicDrawUsage);
 let travel=0,waiting=0,stopsSeen=0;
 function tick(dt,camera,exporting){
   group.visible=!exporting&&camera.position.y<1450;
   if(!group.visible||!roads.visible)return;
   clock.value=(clock.value+Math.min(dt,.1))%period;
   heads.visible=camera.position.y<520;
   waiting=0;let drawn=0;
   const radiusSq=Math.min(1750,680+camera.position.y)**2;
   for(const line of lines){
     const {cars,stops,limit,path,offset}=line;
     for(let i=0;i<cars.length;i++){
       const car=cars[i],next=cars[(i+1)%cars.length];
       let room=(next.d-car.d+path.length)%path.length-6.6;
       for(const stop of stops){
         const gap=stop.d-car.d;if(gap<-.02||gap>65)continue;
         const phase=(clock.value+stop.offset)%period;
         if(phase>=16||phase>=14&&gap>car.speed*.96)room=Math.min(room,gap);
       }
       const target=Math.min(limit,Math.sqrt(Math.max(0,room)*5.6),Math.max(room,0)*1.79);
       const old=car.speed;
       car.speed+=T.MathUtils.clamp(target-car.speed,-5.6*dt,2.7*dt);
       const move=Math.max(0,Math.min(room,dt*car.speed));if(move<car.speed*dt)car.speed=0;
       if(car.speed<.26){waiting++;if(old>=.26)stopsSeen++;}
       travel+=move;car.d=(car.d+move)%path.length;
       pose(path,car.d,v);
       if((v.x-camera.position.x)**2+(v.n+camera.position.z)**2>radiusSq)continue;
       dummy.position.set(v.x+v.un*offset,v.h,-v.n+v.ux*offset);
       dummy.rotation.set(0,v.yaw,v.grade,'YXZ');
       const size=Math.min(1,car.d*.1,(path.length-car.d)*.1);
       dummy.scale.set(size*(.94+.05*(car.index%4)),size*(car.index%3===1?1.13:1),size);
       dummy.updateMatrix();fleet.setColorAt(drawn,paint[(7*car.index+3)%paint.length]);fleet.setMatrixAt(drawn++,dummy.matrix);
     }
   }
   fleet.count=drawn;fleet.instanceColor.needsUpdate=true;fleet.instanceMatrix.needsUpdate=true;
 }
 return {tick,get state(){return {cars:total,rendered:fleet.count,junctions:phases.size,clock:clock.value,travel,waiting,stopsSeen,draws:group.visible?(heads.visible?2:1):0}}};
}

