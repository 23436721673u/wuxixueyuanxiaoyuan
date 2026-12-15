import * as T from 'three';
import {screenSpace} from './campus-touch.js';
import data from '../data/xidong.json';
const uses={tower:'高层住宅',midrise:'多层住宅',factory:'产业厂房',office:'商务办公楼',school:'教学楼',podium:'配套用房',villa:'低层住宅',village:'村宅',mall:'商业街区'};
export const neighborhood=data.places;
export function urbanBuilding(index){
  const r=data.buildings[index];
  return {i:'city:'+index,c:r.rect.slice(0,2),pts:r.p,floors:r.f,modelHeight:r.h,
    name:r.name||r.zone||uses[r.type],urban:true,
    heightBasis:uses[r.type]+' · '+r.f+' 层 · 模型高度 '+r.h+' 米。'+(r.basis||'按建筑类型估高')+'。'+(typeof r.id==='number'?'基于 OSM 轮廓。':'位置按地块及影像推定。')};
}
export function highlight(scene){
  let mesh;
  const mat=new T.MeshBasicMaterial({color:0x38e0ba,opacity:.21,transparent:true,depthWrite:false,side:T.DoubleSide});
  const outline=new T.LineBasicMaterial({color:0x80ffda,transparent:true,opacity:.97});
  return b=>{
    if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh.children[0].geometry.dispose();mesh=null;}
    if(!b)return;
    const [x,n]=b.c;
    const shape=new T.Shape(b.pts.map(([u,v])=>new T.Vector2((u-x)*1.018,(v-n)*1.018)));
    const g=new T.ExtrudeGeometry(shape,{depth:(b.modelHeight||b.floors*3.4)+1,bevelEnabled:false}).rotateX(-Math.PI/2);
    mesh=new T.Mesh(g,mat);mesh.name='选中轮廓';mesh.position.set(x,.2,-n);
    mesh.userData.runtimeOnly=true;
    mesh.add(new T.LineSegments(new T.EdgesGeometry(g,24),outline));scene.add(mesh);
  };
}
// Each rendered cell carries a sorted range per source building, so one ray
// lookup identifies the original feature without allocating 1,100 pick meshes.
export function districtHit(hit){
  const entry=hit.object.userData.parcels?.find(([end])=>end>hit.faceIndex);
  if(entry)return urbanBuilding(entry[1]);
}
export function cityLabels(camera,group,select){
  const rows=[...neighborhood,{id:'all',name:'无锡学院',x:0,n:0,h:30}].map(pl=>{
    const el=document.createElement('button');el.textContent=pl.name;el.className='city-pin';el.hidden=true;
    el.onclick=()=>select(pl);document.querySelector('.app').appendChild(el);
    return {el,id:pl.id,p:new T.Vector3(pl.x,pl.h+9,-pl.n)};
  });
  const priority=['无锡学院','无锡东站','红豆财富广场','华润·山河九里','美的云璟','红豆·东望','华润置地·悦景湾','锡东创融大厦 A 座','龙湖·九里香醍','江苏省锡东高级中学','瑞景望府','水岸佳苑','大成工业园 B 区 · 江苏隆达股份','九里东韵生活广场'];
  const order=r=>{const i=priority.indexOf(r.el.textContent);return i<0?99:i;};
  rows.sort((a,b)=>order(a)-order(b));
  const pt=new T.Vector3();let last=-Infinity;
  return ()=>{
    const now=performance.now();if(now-last<55)return;last=now;
    const {width,height,mobile}=screenSpace;
    const taken=[],compact=mobile||width<760;
    const overview=camera.position.y>1120;
    document.documentElement.classList.toggle('city-overview',overview&&group.visible);
    for(const {el,p,id} of rows){
      if(!overview&&camera.position.y<260&&p.distanceTo(camera.position)>(compact?510:880)||id==='all'&&!overview||overview&&order({el})===99){el.hidden=true;continue;}
      if(!group.visible||document.documentElement.matches('.opening,.hide-labels,.isolating')){el.hidden=true;continue;}
      pt.copy(p).project(camera);
      const x=(pt.x+1)*width/2,y=(1-pt.y)*height/2-18;
      const w=el.textContent.length*6.5+11;
      el.hidden=true;
      if(Math.abs(pt.z)>1||x<0||x>width||y<0||y>height)continue;
      const spots=compact?[[0,0],[0,-34],[0,34]]:[[0,0],[0,-33],[0,34],[-86,0],[86,0],[-78,-34],[78,-34],[0,-66],[0,68],[-115,34],[115,34],[0,-98],[0,101],[-125,-76],[123,-73],[115,74],[-127,76],[-155,0],[155,0],[0,134]];
      for(const [dx,dy] of spots){
        const tx=x+dx,ty=y+dy;
        if(tx<w+2||tx>width-w-2||ty<(mobile?65:compact?105:tx+w>width-460?92:28)||ty>height-(mobile?68:compact?126:57)||
           (mobile&&ty>height-165&&(tx<w+158||tx>width-w-150))||
           (!compact&&tx<260+w&&ty<243)||taken.some(([a,b,c])=>Math.abs(a-tx)<w+c+5&&Math.abs(b-ty)<30))continue;
        taken.push([tx,ty,w]);el.hidden=false;
        el.style.left=tx+'px';el.style.top=ty+'px';
        el.style.setProperty('--length',Math.hypot(dx,dy-18)+'px');
        el.style.setProperty('--angle',Math.atan2(dx,18-dy)+'rad');
        break;
      }
    }
  };
}
