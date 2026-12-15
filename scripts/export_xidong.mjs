// Export one local-origin object per footprint. Recreate the browser's facade
// shader with repeatable PBR textures for applications that cannot run GLSL.
import * as T from 'three';
import {Batch,building} from '../src/xidong-geometry.js';
import data from '../data/xidong.json';
const titles={mall:'商业街区',tower:'高层住宅',office:'商务楼',villa:'联排住宅',factory:'工业厂房',school:'学校',village:'村宅',midrise:'多层住宅',podium:'配套'};
function facade(k){
  const label={0:'基座及收边',1:'阳台与窗',2:'幕墙',3:'成排窗',4:'采光窗',5:'民居窗',11:'瓦垄',12:'光伏阵列',20:'铝板',21:'灯带'};
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    name:'锡东 · '+label[k],roughness:[2,12].includes(k)?.27:.74,metalness:[2,12,20].includes(k)?.27:.04});
  if(![1,2,3,4,5,11,12].includes(k))return m;
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d');
  const box=(color,x=0,y=0,w=128,h=128)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  box('#ffffff');
  if(k===11){
    box('#e3e3e3');box('#adadad',0,0,128,6);
    for(let x=0;x<128;x+=32){box('#cbcbcb',x,0,5,128);box('#ffffff',x+5,0,3,128);}
  }else if(k===12){
    box('#d2e4fb');box('#6894ca',4,4,120,120);
    for(let x=16;x<128;x+=16){box('#9db4d3',x,4,1,120);box('#adc3df',4,x,120,1);}
  }else{
    const [x,y,w,h]=[[19,17,90,92],[3,6,122,112],[8,20,112,85],[5,17,118,41],[32,22,64,82]][k-1];
    const grad=ctx.createLinearGradient(0,y,0,y+h);
    grad.addColorStop(0,k===2?'#badaef':'#809ab1');grad.addColorStop(1,k===2?'#5882a1':'#304761');
    box('#404f60',x-2,y-2,w+4,h+4);box(grad,x,y,w,h);
    box('#cfd3d5',62,y,4,h);box('#9ea3a4',x,y+.27*h,w,3);
    if(k===1)box('#c2bdb6',0,105,128,12);
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;m.map=map;return m;
}
export function addCityHouses(scene){
  const city=scene.getObjectByName('周边城市建筑');
  const terrain=scene.getObjectByName('锡东 · Esri 正射底板');
  if(!city||!terrain)throw Error('Xidong layers missing in export');
  const [w,s,e,n]=data.bounds;
  terrain.geometry=new T.PlaneGeometry(e-w+1300,n-s+1100).rotateX(-Math.PI/2);
  const {uv}=terrain.geometry.attributes;
  for(let i=0;i<4;i++)uv.setXY(i,.5+(uv.getX(i)-.5)*(e-w+1300)/(e-w),.5+(uv.getY(i)-.5)*(n-s+1100)/(n-s));
  terrain.position.set((w+e)/2,-.13,-(s+n)/2);
  const mats=new Map(),groups=new Map();
  for(const [i,row] of data.buildings.entries()){
    if(!groups.has(row.type)){
      const group=new T.Group();group.name='锡东 · '+titles[row.type];groups.set(row.type,group);city.add(group);
    }
    const b=new Batch();building(row,b,b,i);
    const obj=b.mesh(groups.get(row.type),(row.name||titles[row.type])+' '+row.id,[]);
    const g=obj.geometry,buckets=new Map();
    for(let j=0;j<b.indices.length;j+=3){
      const k=b.types[b.indices[j]];
      if(!buckets.has(k))buckets.set(k,[]);
      buckets.get(k).push(b.indices[j],b.indices[j+1],b.indices[j+2]);
    }
    const indices=[];
    for(const [kind,faces] of buckets){
      if(!mats.has(kind))mats.set(kind,facade(kind));
      g.addGroup(indices.length,faces.length,obj.material.length);
      indices.push(...faces);obj.material.push(mats.get(kind));
    }
    g.setIndex(indices);g.deleteAttribute('kind');
    const [x,y]=row.rect;
    g.translate(-x,0,y);obj.position.set(x,0,-y);
    Object.assign(obj.userData,{xidong_id:String(row.id),zone:row.zone||'',estimatedHeightM:row.h,
      storeys:row.f,levelSource:row.basis||(row.levelsOSM?'OSM':'估算'),footprint:typeof row.id==='number'?'OSM':'影像补绘'});
  }
}
