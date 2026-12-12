import {raisedName} from './raised-lettering.js';
import {streetDistrict,buildGates} from './campus-streets.js';
import {refineBuilding} from './campus-v7-buildings.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function planPoint(u,v){return [75.9+(u-310)*1.62,210.7+(v-432)*1.60];}
export function addLandscape(scene, buildings, lake){
  const terrain=new T.Group(), detail=new T.Group(), trees=new T.Group(), roads=new T.Group();
  scene.add(terrain,detail,trees,roads);
  const colors={plaza:0xb7aea0,limestone:0xe3dac9,granite:0x9c9890,steel:0x52636c,aluminum:0xc2caca,timber:0xa07959,
    ceramic:0xad6446,brick:0xab7766,ivory:0xe9e5d9,glass:0x567c89,water:0x65979a,
    shoreLight:0xe3b779,skyroof:0x328cc7,solar:0x315f9b,gold:0xd8b06b,white:0xf2eadb,leaf:0x548061,willow:0x8ea574,blossom:0xe4b6ba,ginkgo:0xc5b65e,
    privet:0x687f45,grass:0x789750,rubber:0xba806d,court:0x78a999,asphalt:0x454e50,light:0xffdb98};
  const buckets=new Map(),materials={};
  let ownerId=null;
  for(const [k,v] of Object.entries(colors)){
    const gloss=['steel','aluminum','gold'].includes(k);
    materials[k]=new T.MeshStandardMaterial({name:k,color:v,side:T.DoubleSide,roughness:k==='glass'?.18:gloss?.39:.84,metalness:k==='glass'?.46:gloss?.57:0});
  }
  const matrix=new T.Matrix4(),q=new T.Quaternion(),vec=(x,y,z)=>new T.Vector3(x,y,z);
  const boxGeo=new T.BoxGeometry(1,1,1),roundGeo=new T.CylinderGeometry(1,1,1,10);
  const crownGeo=new T.IcosahedronGeometry(1,1), sphere=new T.SphereGeometry(1,12,8);
  // Road paint has no visible side faces. Preserve the top elevation.
  const paint=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const pad=new T.CircleGeometry(1,12).rotateX(-Math.PI/2);
  const slim=new T.CylinderGeometry(1,1,1,6);
  function put(group,geo,mat,x,y,z,w,h,d,rot=0,quat=null){
    if(group===roads && geo===boxGeo && h<=.045 && (mat==='white'||mat==='gold')){
      geo=paint;y+=h*.5;
    }
    if(geo===roundGeo && w<=.13)geo=slim;
    const key=group.uuid+mat;let b=buckets.get(key);if(!b)buckets.set(key,b={group,mat,geos:[],ranges:{},count:0});
    if(!quat)q.setFromAxisAngle(vec(0,1,0),rot);
    matrix.compose(vec(x,y,z),quat||q,vec(w,h,d));let g=geo.index?geo.toNonIndexed():geo.clone();
    g.deleteAttribute('uv');g.applyMatrix4(matrix);b.geos.push(g);
    const count=g.attributes.position.count;
    if(ownerId!==null){
      const ranges=(b.ranges[ownerId] ||= []),last=ranges.at(-1);
      if(last&&last[0]+last[1]===b.count)last[1]+=count;
      else ranges.push([b.count,count]);
    }
    b.count+=count;
  }
  const box=(group,mat,x,y,z,w,h,d,angle=0)=>put(group,boxGeo,mat,x,y,z,w,h,d,angle);
  const cylinder=(g,m,x,y,z,r,h)=>put(g,roundGeo,m,x,y,z,r,h,r);
  function beam(group,mat,a,b,thickness){
    const delta=b.clone().sub(a),p=a.clone().add(b).multiplyScalar(.5);
    put(group,roundGeo,mat,p.x,p.y,p.z,thickness/2,delta.length(),thickness/2,0,new T.Quaternion().setFromUnitVectors(vec(0,1,0),delta.normalize()));
  }
  function path(points,group,mat,w,top){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[xx,zz]=points[i],dx=xx-x,dz=zz-z;
      box(group,mat,(x+xx)/2,top/2,(z+zz)/2,w,top,Math.hypot(dx,dz)+.18,Math.atan2(dx,dz));
    }
  }
  function route(pts,group,mat,w,top){path(pts.map(p=>planPoint(...p)),group,mat,w,top);}
  streetDistrict(roads,detail,{box,cylinder,materials},scene);
  buildGates(detail,roads,scene,{box,cylinder,materials});
  for(const item of JSON.parse(document.getElementById('hydro-v2').textContent)){
    if(item.kind==='wood'){
      const patch=new T.Shape(item.pts.map(([x,z])=>new T.Vector2(x,-z)));
      const g=new T.ShapeGeometry(patch);g.rotateX(-Math.PI/2);
      const meadow=new T.Mesh(g,materials.privet);meadow.position.y=-.5;terrain.add(meadow);
    }else for(let i=1;i<item.pts.length;i++){
      const a=item.pts[i-1],b=item.pts[i];
      if([a,b].some(([x,z])=>Math.abs(x)<760&&Math.abs(z)<710))path([a,b],terrain,'water',item.kind==='river'?13:5.5,.13);
    }
  }
  let seed=865;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function tree(x,z,kind,size){
    const type={leaf:0,ginkgo:1,blossom:2,willow:3,privet:4}[kind]??0;
    (scene.userData.campusPlantings ||= []).push({x,z,size,type});
  }
  // Closed stone revetment follows the lake polygon, with a narrow coping.
  const shore=lake.map(([x,n])=>[x,-n]);
  path([...shore,shore[0]],terrain,'granite',1.2,.85);
  for(let i=0;i<shore.length;i++){
    const a=shore[i],b=shore[(i+1)%shore.length];beam(detail,'shoreLight',vec(a[0],1.02,a[1]),vec(b[0],1.02,b[1]),.19);
    if(i%5===0){cylinder(detail,'steel',a[0],1.35,a[1],.11,1.35);cylinder(detail,'light',a[0],2.09,a[1],.22,.26);}
  }
  let signed=0;
  for(let i=0;i<shore.length;i++){const a=shore[i],b=shore[(i+1)%shore.length];signed+=a[0]*b[1]-b[0]*a[1];}
  const bank=[];
  for(let i=0;i<shore.length;i++){
    const a=shore[(i+shore.length-1)%shore.length],b=shore[i],c=shore[(i+1)%shore.length];
    const tx=c[0]-a[0],tz=c[1]-a[1],len=Math.hypot(tx,tz)||1,s=Math.sign(signed);
    bank.push([[b[0],.75,b[1]],[b[0]+tz/len*s*2.4,.54,b[1]-tx/len*s*2.4],[b[0]+tz/len*s*4.6,.11,b[1]-tx/len*s*4.6]]);
  }
  const bankPos=[];
  for(let i=0;i<bank.length;i++)for(let k=0;k<2;k++){
    const a=bank[i],b=bank[(i+1)%bank.length];bankPos.push(...a[k],...b[k],...b[k+1],...a[k],...b[k+1],...a[k+1]);
  }
  const bankGeo=new T.BufferGeometry();bankGeo.setAttribute('position',new T.Float32BufferAttribute(bankPos,3));bankGeo.computeVertexNormals();
  terrain.add(new T.Mesh(bankGeo,materials.grass));
  const deck=[[363,258],[366,273],[362,289],[367,303],[381,309],[394,320]].map(p=>planPoint(...p));
  const surfaces=scene.userData.walkSurfaces ||= [];
  for(let i=1;i<deck.length;i++)surfaces.push({a:deck[i-1],b:deck[i],width:3.3,height:1.13});
  surfaces.push({a:[170,60],b:[184.28,60],width:3.6,height:1,arch:2});
  path(deck,detail,'timber',3.3,1.13);
  for(let i=1;i<deck.length;i++){
    const [x,z]=deck[i-1],[xx,zz]=deck[i],d=Math.hypot(xx-x,zz-z),num=Math.ceil(d/3);
    for(let k=0;k<num*5;k++){const t=k/(num*5);box(detail,'timber',x+(xx-x)*t,1.15,z+(zz-z)*t,3.28,.07,d/(num*5)-.035,Math.atan2(xx-x,zz-z));}
    for(const side of [-1,1]){
      const ox=side*(zz-z)/d*1.48,oz=-side*(xx-x)/d*1.48;
      for(let k=0;k<num;k++){const t=k/num;cylinder(detail,'steel',x+(xx-x)*t+ox,1.62,z+(zz-z)*t+oz,.07,1.05);}
      beam(detail,'light',vec(x+ox,1.35,z+oz),vec(xx+ox,1.35,zz+oz),.09);
      beam(detail,'timber',vec(x+ox,2.13,z+oz),vec(xx+ox,2.13,zz+oz),.16);
    }
  }
  const [bx,bz]=[177,60];
  for(let i=0;i<22;i++){
    const t=i/21,h=1+2*Math.sin(Math.PI*t);
    box(detail,'limestone',bx+i*.68-7,h-.23,bz,.72,.46,3.6);
    for(const side of [-1,1]){
      if(i%3===0)cylinder(detail,'white',bx+i*.68-7,h+.42,bz+side*1.65,.11,.84);
      if(i<21)beam(detail,'white',vec(bx+i*.68-7,h+.9,bz+side*1.65),vec(bx+(i+1)*.68-7,1.9+2*Math.sin(Math.PI*(i+1)/21),bz+side*1.65),.13);
    }
  }
  // Photo 08 and 09: an ecological island and a curved pergola at the southern plaza.
  put(terrain,sphere,'grass',82,.44,41,6.0,1.0,3.8);
  for(let j=0;j<7;j++)put(trees,sphere,'privet',79+j*.9,1.3,40+Math.sin(j),1.2,.78,1.1);
  box(detail,'timber',82,1.94,41.8,1.8,1.5,1.55);
  for(const side of [-1,1]){
    const cover=new T.BoxGeometry(1.18,.16,2.1);cover.rotateZ(-side*.48);
    put(detail,cover,'ceramic',82+side*.48,2.86,41.8,1,1,1);
  }
  for(let i=0;i<20;i++){
    const t=i/19,a=.2+t*1.76,x=98+29*Math.cos(a),z=74+12*Math.sin(a);
    const b=a+.085,xx=98+29*Math.cos(b),zz=74+12*Math.sin(b);
    for(const side of [-1,1]){
      const off=side*1.55;
      beam(detail,'timber',vec(x,4,z+off),vec(xx,4,zz+off),.27);
      if(i%3===0)box(detail,'timber',x,1.96,z+off,.27,3.92,.27);
    }
    box(detail,'timber',x,4.18,z,.36,.23,4.3);
  }
  for(let i=0;i<35;i++){
    const [x,z]=planPoint(383+Math.sin(i*.3)*6+rand()*5,247+i*1.85);
    tree(x,z,i%4===0?'willow':'blossom',.72+rand()*.51);
  }
  // Photos 29/30 show clustered lily pads and weeping willows at the margin.
  // Keep the surface clear in open water and use the traced lake as a mask.
  function inWater(x,z){let v=false;for(let i=0,j=lake.length-1;i<lake.length;j=i++){
    const [a,b]=lake[i],[c,d]=lake[j];if((b>-z)!==(d>-z)&&x<(c-a)*(-z-b)/(d-b)+a)v=!v;
  }return v;}
  for(const pt of [[289,236],[315,335],[360,288],[346,326]]){
    const [cx,cz]=planPoint(...pt);
    for(let j=0;j<80;j++){
      const t=rand()*Math.PI*2,r=8*Math.sqrt(rand()),x=cx+Math.cos(t)*r,z=cz+Math.sin(t)*r;
      if(!inWater(x,z))continue;
      put(detail,pad,j%4?'willow':'leaf',x,.67,z,.3+rand()*.24,.045,.32+rand()*.21);
      if(j%13===0)put(detail,crownGeo,'blossom',x,.9,z,.16,.17,.16);
    }
  }
  for(let i=0;i<24;i++){
    const [x,z]=planPoint(245+i*4,361+Math.sin(i*.55)*1.3);
    tree(x,z,i%3?'leaf':'ginkgo',.8+rand()*.42);
  }
  const [gx,gz]=planPoint(310,563);
  for(const side of [-1,1]){
    const x=gx+side*23;
    const rect=(x,z,w,d,top)=>scene.userData.campusSolids.push({poly:[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]],top});
    rect(x,gz,6.4,4.6,4.1);
    for(let i=0;i<4;i++)rect(x+side*(5+i*3),gz-i*1.15,.92,.92,2.8);

    box(detail,'limestone',x,1.9,gz,6.4,3.8,4.6);
    box(detail,'glass',x,2.3,gz+2.36,5.4,1.4,.12);
    box(detail,'granite',x,3.97,gz,7.3,.34,5.4);
    for(let i=0;i<4;i++){
      const px=x+side*(5+i*3),pz=gz-i*1.15;
      box(detail,'limestone',px,1.4,pz,.92,2.8,.92);
      if(i<3)beam(detail,'steel',vec(px,1.18,pz),vec(px+side*3,1.18,pz-1.15),.16);
    }
    box(detail,'steel',x-side*4.6,2.3,gz,.27,4.6,.27);
    box(detail,'light',x-side*4.6,4.82,gz,.32,.55,.32);
  }
  for(const side of [-1,0,1])cylinder(detail,'aluminum',75.9+side*2.4,6.8,253,.10,13.6);
  for(let i=-3;i<=3;i++)for(const direction of [-1,1]){
    const x=gx+i*3.2;
    box(roads,'gold',x,.39,gz+5.4,.14,.045,7.8,direction*.64);
  }

  const grassland=new T.PlaneGeometry(20.8,118,12,60);
  grassland.rotateX(-Math.PI/2);
  const lawnPos=grassland.attributes.position;
  for(let i=0;i<lawnPos.count;i++){
    const x=lawnPos.getX(i),z=lawnPos.getZ(i);
    lawnPos.setY(i,.04+.54*Math.max(0,1-(x/10.4)**2)*Math.max(0,1-(z/59)**2)*(.8+.2*Math.sin(z*.13)));
  }
  grassland.computeVertexNormals();put(terrain,grassland,'grass',75.9,.36,321,1,1,1);
  // The axial photographs show long clipped hedges, transverse footpaths and parallel walks.
  for(const side of [-1,1]){
    for(let j=0;j<11;j++){
      const z=259+j*12.2;
      box(terrain,'limestone',75.9+side*12.2,.35,z,.95,.28,10.6);
      box(trees,'privet',75.9+side*12.2,.68,z,.78,.65,10.25);
      if(j%3===0)tree(75.9+side*14.1,z+2.8,'privet',.72);
      if(j%2===0){
        cylinder(detail,'steel',75.9+side*15.2,1.35,z,.095,2.7);
        cylinder(detail,'light',75.9+side*15.2,2.78,z,.28,.22);
        (scene.userData.walkLights ||= []).push([75.9+side*15.2,z,8]);
      }
    }
  }
  for(const z of [282,324,366])box(roads,'limestone',75.9,.60,z,24.4,.18,2.15);
  // Sandstone forecourt visible in 10 and 26. Transverse granite bands meet the central axis.
  box(detail,'plaza',75.9,.13,245,61,.25,16);
  for(let i=0;i<4;i++)box(detail,'granite',75.9,.28,239+i*3.4,58,.035,.17);
  for(const side of [-1,1]){
    for(const z of [241,248]){
      const x=75.9+side*25;
      box(detail,'limestone',x,.50,z,6,.74,2.7);
      box(trees,'privet',x,.99,z,5.44,.48,2.1);
      for(let j=-2;j<=2;j++)put(trees,crownGeo,'leaf',x+j,.99,z,.82,.59,.79);
    }
  }
  // The forecourt stone and its planted surround are visible in historical photo 38.
  box(detail,'limestone',75.9,.34,246.8,11.4,.36,3.9);
  for(const side of [-1,1]){
    box(trees,'privet',75.9, .69,246.8+side*1.65,10.9,.56,.50);
    box(trees,'privet',75.9+side*5.35,.69,246.8,.50,.56,3.6);
    tree(75.9+side*16.8,241.5,'leaf',.77);
  }
  const lettering=document.createElement('canvas');lettering.width=1024;lettering.height=160;
  const ink=lettering.getContext('2d');
  ink.font='600 108px KaiTi, STKaiti, serif';ink.textAlign='center';ink.textBaseline='middle';
  ink.fillStyle='#d3b378';ink.fillText('滨 江 大 礼 堂',512,81);
  const letters=new T.CanvasTexture(lettering);letters.colorSpace=T.SRGBColorSpace;
  const hallName=new T.Mesh(new T.PlaneGeometry(13,2.03),new T.MeshStandardMaterial({map:letters,transparent:true,depthWrite:false,roughness:.55}));
  hallName.userData.ownerId=buildings.find(b=>b.name==='滨江大礼堂')?.i;hallName.name='礼堂正面金属校牌';hallName.position.set(75.9,11.5,239.75);detail.add(hallName);
  // Individual entry thresholds follow the longest south-facing section per teaching block.
  for(const b of buildings.filter(b=>b.cat==='teach')){
    ownerId=b.i;
    const edges=b.pts.map((p,i)=>[p,b.pts[(i+1)%b.pts.length]]);
    let best=null;
    for(const [a,c] of edges){
      const dx=c[0]-a[0],dz=a[1]-c[1],len=Math.hypot(dx,dz);
      if(len<16)continue;
      const x=(a[0]+c[0])/2,z=-(a[1]+c[1])/2;
      let nx=dz/len,nz=-dx/len;
      if(nx*(x-b.c[0])+nz*(z+b.c[1])<0){nx=-nx;nz=-nz;}
      const score=len*(.8+.45*nz);
      if(!best||score>best.score)best={x,z,nx,nz,angle:Math.atan2(-dz,dx),score};
    }
    if(!best)continue;
    const {x,z,nx,nz,angle}=best;
    for(let j=0;j<3;j++)box(detail,'limestone',x+nx*(2.5-j*.38),.17+j*.12,z+nz*(2.5-j*.38),8.2-j*.35,.24,3.8-j*.65,angle);
    box(detail,'steel',x+nx*2.1,3.57,z+nz*2.1,8.5,.25,4.0,angle);
    for(const side of [-1,1])cylinder(detail,'aluminum',x+nx*3.5+side*nz*3.6,1.95,z+nz*3.5-side*nx*3.6,.15,3.18);
  }
  // Repeated facade elements use the true edge direction and metre spacing.
  for(const b of buildings){
    ownerId=b.i;
    const pts=b.pts,h=b.floors*3.4,[cx,cy]=b.c;
    if(b.name==='图书馆'){
      const x=cx,z=-cy;
      // Arched covered link from the main drum towards the northeast annex.
      const from=vec(x+25,0,z-29),to=vec(x+46,0,z-51);
      const dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
      for(let i=0;i<=24;i++){
        const t=i/24,xx=from.x+t*dx,zz=from.z+t*dz;
        const under=1.1+4.1*Math.sin(Math.PI*t);
        box(detail,'ceramic',xx,(under+7.2)/2,zz,4.5,7.2-under,len/24+.09,yaw);
        box(detail,'limestone',xx,7.32,zz,4.9,.25,len/24+.09,yaw);
      }
      const cv=document.createElement('canvas');cv.width=512;cv.height=112;
      const ink=cv.getContext('2d');ink.font='bold 84px KaiTi,serif';ink.fillStyle='#e4b64e';ink.textAlign='center';ink.fillText('图 书 馆',256,83);
      const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
      const sign=new T.Mesh(new T.PlaneGeometry(12,2.2),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
      sign.position.set(x,7.62,z+39.98);sign.userData.ownerId=b.i;detail.add(sign);
    }
    if(b.name==='科创楼'){
      const x=Math.min(...pts.map(p=>p[0]))-2,z=-cy;
      const round=new T.CylinderGeometry(7.8,8.4,6.8,40);
      put(detail,round,'ceramic',x,3.6,z,1,1,1);
      put(detail,new T.CylinderGeometry(8.5,8.5,.45,40),'limestone',x,7.2,z,1,1,1);
      for(let j=0;j<28;j++){const a=j*Math.PI/14;box(detail,'brick',x+8.05*Math.cos(a),3.5,z+8.05*Math.sin(a),.19,5.6,.25,-a);}
    }
    if(b.name&&(b.cat==='teach'||b.cat==='admin')){
      let front=null,score=-Infinity;
      for(let i=0;i<pts.length;i++){const a=pts[i],v=pts[(i+1)%pts.length],dx=v[0]-a[0],dz=a[1]-v[1],l=Math.hypot(dx,dz);if(l<9)continue;
        const x=(a[0]+v[0])/2,z=-(a[1]+v[1])/2;let nx=dz/l,nz=-dx/l;if(nx*(x-cx)+nz*(z+cy)<0){nx=-nx;nz=-nz;}
        const rank=l*(1+.45*nz);if(rank>score){front={x,z,nx,nz,l};score=rank;}}
      if(front){const {x,z,nx,nz,l}=front;raisedName(detail,b.name,x+nx*1.21,h-.75,z+nz*1.21,Math.atan2(nx,nz),Math.min(l*.65,b.name.length*1.1),b.i);}
    }
    refineBuilding(b,detail,{box,beam,vec});
    if(b.cat==='dorm'&&!b.name.includes('教师公寓')&&!['梅园贰号','梅园叁号'].includes(b.name)){
      const wall=b.c[1]>0?'ivory':b.c[0]<0?'brick':'ceramic';
      for(let j=0;j<pts.length;j++){
        const a=pts[j],v=pts[(j+1)%pts.length],dx=v[0]-a[0],dz=a[1]-v[1],d=Math.hypot(dx,dz);if(d<19)continue;
        let ox=dz/d,oz=-dx/d;if((a[0]-cx)*ox+(-a[1]+cy)*oz<0){ox=-ox;oz=-oz;}
        for(let f=1;f<b.floors;f++)for(let k=3;k<d-2;k+=6.4){
          const x=a[0]+dx*k/d+ox*.85,z=-a[1]+dz*k/d+oz*.85,angle=Math.atan2(-dz,dx);
          box(detail,wall,x,f*3.4+.55,z,2.9,.73,1.1,angle);
          if((k+f)%3<1)box(detail,'aluminum',x+dx/d*2,f*3.4+.9,z,.78,.6,.4,angle);
        }
      }
    }
    if((b.name==='行政楼'&&!document.getElementById('model-admin-entry'))){
      const edge=pts.map((p,i)=>[p,pts[(i+1)%pts.length]]).sort((a,b)=>Math.hypot(b[0][0]-b[1][0],b[0][1]-b[1][1])-Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]))[0];
      const [a,c]=edge,dx=c[0]-a[0],dz=a[1]-c[1],len=Math.hypot(dx,dz),angle=Math.atan2(-dz,dx);
      const x=(a[0]+c[0])/2,z=-(a[1]+c[1])/2;let nx=dz/len,nz=-dx/len;if(nx*(x-cx)+nz*(z+cy)<0){nx=-nx;nz=-nz;}
      for(let n=0;n<4;n++)box(detail,'limestone',x+nx*(3.3-n*.45),.15+n*.15,z+nz*(3.3-n*.45),14-n*.55,.27,4.6-n*.8,angle);
      for(const side of [-5,-1.7,1.7,5])cylinder(detail,'limestone',x+dx/len*side+nx*3,2.15,z+dz/len*side+nz*3,.35,4.3);
      box(detail,'aluminum',x+nx*2,4.47,z+nz*2,15,.52,5.4,angle);
    }
    if(b.cat==='dorm'&&/^(李园|桃园)/.test(b.name)){
      const edge=pts.map((a,i)=>{const b=pts[(i+1)%pts.length];return [b[0]-a[0],a[1]-b[1]];}).sort((a,b)=>Math.hypot(...b)-Math.hypot(...a))[0];
      const length=Math.hypot(...edge),ux=edge[0]/length,uz=edge[1]/length;
      const local=pts.map(([x,y])=>[(x-cx)*ux+(-y+cy)*uz,-(x-cx)*uz+(-y+cy)*ux]);
      const width=Math.max(...local.map(p=>Math.abs(p[1])));
      const roofY=v=>h+.76+2.1*(1-Math.abs(v)/width);
      const xyz=([u,v])=>[cx+ux*u-uz*v,roofY(v),-cy+uz*u+ux*v];
      const tris=T.ShapeUtils.triangulateShape(local.map(([u,v])=>new T.Vector2(u,v)),[]);
      const roofVerts=[];
      for(const tri of tris)for(const sign of [-1,1]){
        const poly=tri.map(i=>local[i]),half=[];
        poly.forEach((a,i)=>{const b=poly[(i+1)%3];if(a[1]*sign>=0)half.push(a);
          if(a[1]*b[1]<0)half.push([a[0]+(b[0]-a[0])*a[1]/(a[1]-b[1]),0]);});
        for(let k=2;k<half.length;k++)roofVerts.push(...xyz(half[0]),...xyz(half[k-1]),...xyz(half[k]));
      }
      const inside=([u,v])=>{let hit=false;local.forEach(([x,y],i)=>{const [xx,yy]=local[(i+1)%local.length];if((y>v)!==(yy>v)&&u<(xx-x)*(v-y)/(yy-y)+x)hit=!hit;});return hit;};
      for(const [v0,v1] of [[-width*.78,-width*.39],[width*.39,width*.78]]){
        for(let u=Math.min(...local.map(p=>p[0]))+1;u+3.3<Math.max(...local.map(p=>p[0]));u+=4){
          const panel=[[u,v0],[u+3.3,v0],[u+3.3,v1],[u,v1]];
          if(!panel.every(inside))continue;
          const geo=new T.BufferGeometry(),data=[0,1,2,0,2,3].flatMap(k=>xyz(panel[k]));
          geo.setAttribute('position',new T.Float32BufferAttribute(data,3));geo.computeVertexNormals();put(detail,geo,'solar',0,.08,0,1,1,1);
        }
      }
      const roof=new T.BufferGeometry();roof.setAttribute('position',new T.Float32BufferAttribute(roofVerts,3));roof.computeVertexNormals();put(detail,roof,'steel',0,0,0,1,1,1);
    }
    if(b.name.endsWith('运动馆')){
      const xs=pts.map(p=>p[0]),zs=pts.map(p=>-p[1]),w=Math.max(...xs)-Math.min(...xs),d=Math.max(...zs)-Math.min(...zs);
      const roof=new T.Shape();roof.moveTo(-w*.43,0);roof.quadraticCurveTo(0,8,w*.43,0);roof.lineTo(w*.43,-.6);roof.quadraticCurveTo(0,7.35,-w*.43,-.6);
      const cover=new T.ExtrudeGeometry(roof,{depth:d*.63,bevelEnabled:false,curveSegments:14});
      put(detail,cover,b.name.includes('桃园')?'skyroof':'aluminum',cx,h+1,-cy-d*.315,1,1,1);
    }
  }
  ownerId=null;
  for(let i=0;i<7;i++){
    const [x,z]=planPoint(531-i*.9,303);
    box(detail,'limestone',x,.47+i*.45,z,1.42,.92+i*.9,59);
  }
  const gym=buildings.find(b=>b.name==='体育馆');
  if(gym){
    const [sx,sz]=planPoint(526,303),ax=gym.c[0]+35,az=-gym.c[1],bx=sx-6,bz=sz+24;
    const heading=Math.atan2(bx-ax,bz-az),len=Math.hypot(bx-ax,bz-az);
    box(detail,'limestone',(ax+bx)/2,.45,(az+bz)/2,4.1,.5,len,heading);
    box(detail,'white',(ax+bx)/2,3.8,(az+bz)/2,4.6,.38,len,heading);
    for(let i=0;i<5;i++)for(const side of [-1,1]){
      const t=(i+.5)/5;cylinder(detail,'steel',ax+t*(bx-ax)+side*1.8*Math.cos(heading),2.1,az+t*(bz-az)-side*1.8*Math.sin(heading),.15,3.5);
    }
  }
  const [standX,standZ]=planPoint(526,303);
  if(!document.getElementById('model-arena-roof')){
    const surface=[],indices=[];
    for(let j=0;j<=24;j++){
      const t=j/24,z=standZ+(t-.5)*66,span=Math.sin(Math.PI*t);
      for(let k=0;k<=4;k++){
        const u=k/4;
        surface.push(standX-6+u*(10+6*span),7.6+1.8*span-1.8*Math.sin(u*Math.PI)+u*1.3,z);
        if(j&&k){const i=j*5+k;indices.push(i-6,i-5,i,i-6,i,i-1);}
      }
      if(j%4===0)cylinder(detail,'steel',standX-6,4.1+.9*span,z,.22,8.2+1.8*span);
    }
    for(let j=0;j<12;j++)box(detail,'shoreLight',standX-5.9,7.8+1.8*Math.sin(Math.PI*(j+.5)/12),standZ+((j+.5)/12-.5)*66,.15,.14,4.7);
    const canopy=new T.BufferGeometry();
    canopy.setAttribute('position',new T.Float32BufferAttribute(surface,3));canopy.setIndex(indices);canopy.computeVertexNormals();
    put(detail,canopy,'white',0,0,0,1,1,1);
  }
  for(let row=0;row<3;row++)for(let col=0;col<6;col++){
    const [x,z]=planPoint(459+col*10,200+row*18);
    const tennis=row===0&&col<2,volley=row===0&&!tennis;
    const w=tennis?10.97:volley?9:13.2,d=tennis?23.77:volley?18:23;
    box(terrain,'rubber',x,.16,z,15.6,.29,26);
    box(terrain,tennis?'solar':'court',x,.32,z,w+.65,.04,d+.66);
    for(const side of [-1,1]){
      box(detail,'white',x+side*w/2,.36,z,.11,.04,d);
      box(detail,'white',x,.36,z+side*d/2,w,.04,.11);
    }
    box(detail,'white',x,.36,z,w,.04,.11);
    if(tennis||volley)box(detail,'steel',x,volley?1.95:.93,z,w+.5,volley?.75:.84,.085);
    else for(const side of [-1,1]){
      cylinder(detail,'steel',x,1.75,z+side*(d/2+.4),.09,3.5);
      box(detail,'ivory',x,3.16,z+side*d/2,1.55,.96,.11);
    }
  }
  const [courtX,courtZ]=planPoint(105,539);
  for(let col=0;col<3;col++)for(let row=0;row<2;row++){
    const x=courtX+col*12.9-13,z=courtZ+row*24.5-12;
    box(terrain,'court',x,.18,z,12.3,.33,23.7);
    box(detail,'glass',x,.36,z,10.97,.04,21);
    for(const side of [-1,1]){box(detail,'white',x+side*5.48,.41,z,.12,.04,21);box(detail,'white',x,.41,z+side*10.5,10.97,.04,.12);}
    box(detail,'steel',x,.94,z,11.4,.9,.07);
  }
  for(const [u,v] of [[189,369],[431,373],[309,558],[165,340]]){
    const [x,z]=planPoint(u,v);for(let i=-3;i<=3;i++)box(roads,'white',x+i*1.1,.34,z,.54,.09,6.7);
  }
  for(const [u,v] of [[107,441],[170,315],[466,351]]){
    const [x,z]=planPoint(u,v);box(roads,'asphalt',x,.12,z,21,.19,11);
    for(let i=-4;i<=4;i++)box(roads,'white',x+i*2.15,.25,z,.1,.06,7.5);
    box(detail,'aluminum',x,2.95,z-2.4,16,.22,3.1);
    for(const k of [-7,0,7])cylinder(detail,'steel',x+k,1.45,z-2.6,.09,2.9);
    const wheel=new T.TorusGeometry(.32,.045,4,12);
    for(let i=-5;i<=5;i++){
      const xx=x+i*1.18,zz=z-2.5;
      for(const off of [-.56,.56])put(detail,wheel,'steel',xx,.54,zz+off,1,1,1,Math.PI/2);
      beam(detail,'steel',vec(xx,.57,zz-.53),vec(xx,1.08,zz+.09),.06);
      beam(detail,'steel',vec(xx,1.08,zz+.09),vec(xx,.57,zz+.53),.06);
      box(detail,'timber',xx,1.12,zz+.06,.25,.07,.27);
    }
  }


  // Narrow southeast watercourse and the stadium moat from the blue areas in 01.
  route([[604,279],[605,304],[597,340],[586,369],[570,386]],terrain,'water',4,.52);
  route([[573,413],[561,435],[550,464],[538,481],[524,505],[517,531],[511,556]],terrain,'water',4.3,.52);
  for(const [u,v] of [[334,509],[337,519],[337,529],[282,514],[282,524],[282,534]]){
    const [x,z]=planPoint(u,v);
    for(let j=0;j<5;j++)put(trees,crownGeo,'privet',x+Math.sin(j)*.6,1,z+j*1.25,1.25,.85,1.2);
  }
  const [kx,kz]=planPoint(170,344);box(detail,'ivory',kx,1.8,kz,7.2,3.6,4);box(detail,'steel',kx,3.7,kz,8,.24,4.8);
  for(const bucket of buckets.values()){
    const geo=mergeGeometries(bucket.geos,false);
    const mesh=new T.Mesh(geo,materials[bucket.mat]);mesh.userData.buildingRanges=bucket.ranges;mesh.castShadow=bucket.group!==terrain;mesh.receiveShadow=true;bucket.group.add(mesh);
    for(const g of bucket.geos)g.dispose();
  }
  return {terrain,detail,trees,roads,materials};
}
