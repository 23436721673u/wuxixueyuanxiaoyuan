import {raisedName} from './raised-lettering.js';
import * as T from 'three';
import network from '../data/campus-roads.json';
export const gates=network.gates;

function paving(kind){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');let seed=631;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  ctx.fillStyle=kind==='road'?'#494d50':'#928880';ctx.fillRect(0,0,256,256);
  if(kind==='walk')for(let row=0;row<16;row++)for(let col=-1;col<9;col++){
    const r=random();ctx.fillStyle=r<.23?'#ae8780':r<.6?'#c2b3a2':'#b6aba0';
    ctx.fillRect(col*32+(row%2)*16,row*16,31,15);
  }
  for(let i=0;i<27000;i++){ctx.fillStyle=random()<.5?'rgba(255,255,255,.10)':'rgba(15,19,18,.12)';ctx.fillRect(random()*256,random()*256,1.5,1);}
  const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshStandardMaterial({name:kind==='road'?'细粒沥青':'红灰透水砖',map,bumpMap:map,bumpScale:.035,roughness:.91,side:T.DoubleSide});
}
export function streetDistrict(roads,detail,{box,cylinder,materials},scene){
  const colors={road:paving('road'),walk:paving('walk'),curb:materials.limestone,median:materials.privet};
  const levels={road:.42,walk:.57,curb:.57,median:.64};
  for(const [kind,polys] of Object.entries(network.surfaces)){
    const xyz=[],uv=[],ix=[];
    for(const [outer,...holes] of polys){
      const loops=[outer,...holes].map(r=>r.map(([x,z])=>new T.Vector2(x,z)));
      const tris=T.ShapeUtils.triangulateShape(loops[0],loops.slice(1)),offset=xyz.length/3;
      for(const line of loops)for(const p of line){xyz.push(p.x,levels[kind],p.y);uv.push(p.x/3.2,p.y/3.2);}
      for(const [a,b,c] of tris)ix.push(offset+a,offset+c,offset+b);
      if(kind==='curb')for(const line of loops)for(let j=0;j<line.length;j++){
        const a=line[j],b=line[(j+1)%line.length],start=xyz.length/3;
        xyz.push(a.x,.4,a.y,b.x,.4,b.y,b.x,.57,b.y,a.x,.57,a.y);uv.push(0,0,1,0,1,1,0,1);
        ix.push(start,start+1,start+2,start,start+2,start+3);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
    const mesh=new T.Mesh(g,colors[kind]);mesh.name=kind;mesh.receiveShadow=true;roads.add(mesh);
  }
  const lanes=network.streets.filter(r=>r.width>=5);
  const distance=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);};
  for(const road of lanes)for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);if(d<1)continue;
    const ux=dx/d,uz=dz/d,angle=Math.atan2(dx,dz);
    for(let t=1;t<d;t+=3){
      const x=a[0]+ux*t,z=a[1]+uz*t;
      if(lanes.some(r=>r!==road&&r.points.some((q,j)=>j&&distance(x,z,q,r.points[j-1])<r.width*.5+1.5)))continue;
      for(const side of [-1,1]){
        const stripe=(off,w,len,mat)=>box(roads,mat,x+side*uz*off,.445,z-side*ux*off,w,.025,Math.min(len,2*(d-t),2*t),angle);
        stripe(road.width*.5-.38,.12,3.03,'white');
        if(road.width>=9&&road.width<18)stripe(.18,.12,3.03,'gold');
        if(road.width>=18&&Math.floor(t/3)%3===0)stripe(road.width*.26,.16,2.9,'white');
      }
      if(road.width<9&&Math.floor(t/3)%3===0)box(roads,'white',x,.446,z,.12,.025,2.3,angle);
    }
  }
  for(const r of lanes.filter(r=>r.width>=10&&r.width<18)){
    let carry=10;
    for(let j=1;j<r.points.length;j++){
      const a=r.points[j-1],b=r.points[j],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<1)continue;
      for(;carry<len;carry+=28){
        const x=a[0]+dx*carry/len+dz/len*(r.width/2+1.15),z=a[1]+dz*carry/len-dx/len*(r.width/2+1.15);
        cylinder(detail,'steel',x,2.90,z,.12,4.9);box(detail,'light',x,5.43,z,.49,.28,.56);
        (scene.userData.walkLights ||= []).push([x,z,6.4]);
        const tx=x+dz/len*1.7,tz=z-dx/len*1.7;
        const junction=lanes.some(other=>other!==r&&other.points.some((end,n)=>n&&distance(tx,tz,end,other.points[n-1])<other.width/2+2));
        if(!junction){
          (scene.userData.campusPlantings ||= []).push({x:tx,z:tz,size:.85,type:0});
          for(const side of [-1,1]){
            box(roads,'granite',tx+side*.88,.61,tz,.17,.18,1.94);
            box(roads,'granite',tx,.61,tz+side*.88,1.62,.18,.17);
          }
          if(Math.floor(carry/28)%3===0){
            for(let k=0;k<7;k++){
              const px=tx+dx/len*(2.2+k*.5),pz=tz+dz/len*(2.2+k*.5);
              box(detail,'privet',px,.71,pz,.64,.65,.82);
              for(let f=0;f<3;f++)box(detail,k%2?'blossom':'ginkgo',px+.15*Math.sin(k+f*2),1.06,pz+.23*Math.cos(k+f*2),.17,.12,.17);
            }
          }
        }
      }carry-=len;
    }
  }
  for(const r of lanes.filter(r=>r.width<18&&r.points.length>2)){
    const [a,b]=r.points,dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);if(d<16)continue;
    for(let k=-Math.floor(r.width/2)+1;k<=Math.floor(r.width/2)-1;k++){
      box(roads,'white',a[0]+dx/d*9+dz/d*k,.461,a[1]+dz/d*9-dx/d*k,.46,.02,2.9,Math.atan2(dx,dz));
    }
  }
  return network;
}
export function buildGates(detail,roads,scene,{box,cylinder,materials}){
  const solids=scene.userData.campusSolids||=[];
  function label(text,w,h,x,y,z,a,vertical=false){
    const c=document.createElement('canvas');c.width=vertical?128:768;c.height=vertical?512:128;
    const ctx=c.getContext('2d');ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold '+(vertical?92:103)+'px KaiTi,serif';ctx.fillStyle=vertical?'#554b3c':'#d6ad4d';ctx.shadowColor='#594520';ctx.shadowOffsetX=2;ctx.shadowOffsetY=2;
    if(vertical)Array.from(text).forEach((ch,i)=>ctx.fillText(ch,64,64+128*i));else ctx.fillText(text,c.width/2,c.height/2);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:tex,transparent:true,alphaTest:.24,side:T.DoubleSide,roughness:.38,metalness:.26}));m.rotation.y=a;m.position.set(x,y,z);detail.add(m);
  }
  for(const [id,[gx,gz]] of Object.entries(gates)){
    const west=id==='westgate',north=id==='northgate',angle=west?-1.39:north?-2.4:1.32;
    const coord=(x,z)=>[gx+Math.cos(angle)*x+Math.sin(angle)*z,gz-Math.sin(angle)*x+Math.cos(angle)*z];
    const block=(mat,x,y,z,w,h,d,collide=false,group=detail)=>{
      const [px,pz]=coord(x,z);box(group,mat,px,y,pz,w,h,d,angle);
      if(collide)solids.push({poly:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>coord(x+u*w/2,z+v*d/2)),base:y-h/2,top:y+h/2});
    };
    block('asphalt',0,.40,0,west?34:22,.08,22,false,roads);
    for(let i=-6;i<=6;i++)block('white',i*.9,.465,8,.47,.04,3.5,false,roads);
    if(west){
      for(const x of [-15,-6,6,15]){
        block('limestone',x,2.25,0,2.6,4.5,2.4,true);
        // Masonry around nine actual openings.
        for(let j=0;j<4;j++)block('limestone',x-1.2+j*.8,5.44,0,.22,1.9,2.4,true);
        for(let j=0;j<4;j++)block('limestone',x,4.55+j*.58,0,2.6,.24,2.4,true);
      }
      block('ivory',0,7.35,0,33.4,2.05,2.65,true);let [x,z]=coord(0,1.34);raisedName(detail,'無錫學院',x,7.3,z+.015,angle,9.5);
      block('white',6,2.8,1.25,.87,3.5,.14);[x,z]=coord(6,1.34);label('无锡学院',.78,3.12,x,2.8,z,angle,true);
    }else if(north){
      for(const x of [-9,9])block('limestone',x,3,0,1.25,6,2,true);
      block('ivory',0,5.9,0,20,1.42,2.7,true);
      for(let i=0;i<10;i++)block('ceramic',-8+i*.36,3.5,0,.16,4.1,1.3,true);
      const [x,z]=coord(2,1.37);raisedName(detail,'无锡学院 · 北门',x,5.91,z,angle,9);
    }else{
      block('granite',0,.52,7,11.6,.65,17,false,roads);
      for(const side of [-1,1]){block('steel',side*5.7,1.62,7,.12,.18,17);for(let n=0;n<6;n++)block('steel',side*5.7,1.15,n*3.1,.13,.95,.13,true);}
      (scene.userData.walkSurfaces||=[]).push({a:coord(0,-1.5),b:coord(0,15.5),width:11.6,height:.85});
    }
    const bx=west?18:12;
    block('limestone',bx,1.7,-2,4.3,3.4,4.2,true);block('glass',bx,2.02,.13,3.6,1.24,.12);
    block('ivory',bx,3.54,-2,5.15,.34,4.9);block('steel',-3.5,1.02,-3,.47,1.3,.5,true);
    block('white',-2,1.54,-3,3.4,.18,.19);
    for(let j=0;j<4;j++)block('ceramic',-3.2+j*.72,1.54,-2.89,.32,.16,.04);
    for(const side of [-1,1]){block('limestone',side*(bx-2),.61,5,3.8,.5,1.6);block('privet',side*(bx-2),1.01,5,3.4,.52,1.25);}
    for(let j=0;j<14;j++)block(j%2?'gold':'steel',-5+j*.77,.47,10,.76,.08,.39,false,roads);
  }
}
