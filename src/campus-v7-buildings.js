import * as T from 'three';

const palettes={
  dining:['#d7d4c9','#a95841','#3d515a'],meiyuan:['#e1e2dd','#cecfca','#42606a'],
  tower:['#d5dad9','#b26752','#486673'],apartment:['#dfdcd0','#ab6b55','#455864'],
  research:['#e3e9ec','#acc5ce','#6f9da9'],silver:['#f8fafb','#c8dce3','#99cbd9'],lakeside:['#d1cabe','#938775','#48646a']
};
const materialCache=new Map();
function facade(kind,base){
  const key=kind+base;if(materialCache.has(key))return materialCache.get(key);
  const [wall,podium,glass]=palettes[kind],c=document.createElement('canvas');c.width=c.height=192;
  const ctx=c.getContext('2d');ctx.fillStyle=base?podium:wall;ctx.fillRect(0,0,192,192);
  ctx.fillStyle='#00000015';for(let n=0;n<192;n+=24){ctx.fillRect(0,n,192,1);ctx.fillRect(n,0,1,192);}
  const silver=kind==='silver',curtain=silver||kind==='research'||kind==='lakeside',left=silver?8:curtain?2:21,top=silver?22:curtain?12:26,w=192-2*left,h=silver?132:curtain?155:119;
  ctx.fillStyle=silver?'#a9c3cc':'#454848';ctx.fillRect(left-3,top-3,w+6,h+7);
  const sky=ctx.createLinearGradient(0,top,45,top+h);sky.addColorStop(0,silver?'#d7f0f6':'#769099');sky.addColorStop(.52,glass);sky.addColorStop(1,silver?'#6396a9':'#344148');
  ctx.fillStyle=sky;ctx.fillRect(left,top,w,h);
  ctx.fillStyle='#c6c5b4';for(let j=1;j<4;j++)ctx.fillRect(left+w*j/4-1,top,2,h);
  ctx.fillRect(left,top+h*.32,w,3);ctx.fillStyle='#c5c9c1';ctx.fillRect(left-3,top+h+3,w+6,3);
  ctx.fillStyle='#292f3029';ctx.fillRect(0,181,192,6);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;
  const mat=new T.MeshStandardMaterial({name:key,map:tex,side:T.DoubleSide,roughness:curtain?.39:.74,metalness:silver?.09:curtain?.24:.05});
  materialCache.set(key,mat);return mat;
}

export function refineBuilding(b,group,{box,beam,vec}){
  const name=b.name,dining=b.cat==='dining',apartment=name.includes('教师公寓'),tower=['梅园贰号','梅园叁号'].includes(name);
  const activity=name==='大学生活动中心',science=name==='科创楼'||b.i>=710&&b.i<=713;
  if(!(dining||apartment||tower||activity||science))return;
  const kind=b.i>=710&&b.i<=713?'silver':tower?'tower':apartment?'apartment':activity?'lakeside':science?'research':name==='梅园餐厅'?'meiyuan':'dining';
  const height=b.wallM||b.modelHeight||b.floors*3.4,step=height/b.floors;
  const ring=b.pts.map(([x,n])=>[x,-n]);
  const winding=Math.sign(ring.reduce((s,[x,z],i)=>{const q=ring[(i+1)%ring.length];return s+x*q[1]-z*q[0];},0));
  const edges=ring.map(([x,z],i)=>{const q=ring[(i+1)%ring.length],dx=q[0]-x,dz=q[1]-z,len=Math.hypot(dx,dz)||1;
    return {x,z,dx:dx/len,dz:dz/len,nx:winding*dz/len,nz:-winding*dx/len,len,angle:Math.atan2(-dz,dx)};});
  const xs=ring.map(p=>p[0]),span=Math.max(...xs)-Math.min(...xs),mid=(Math.max(...xs)+Math.min(...xs))/2;
  const roofY=x=>height+.34+(activity?2.15*(1-((x-mid)/span*2)**2):0);
  const tiles=[{p:[],uv:[]},{p:[],uv:[]}];
  for(const e of edges){
    const {x,z,dx,dz,nx,nz,len,angle}=e;
    const local=(a,y,d)=>[x+dx*a+nx*d,y,z+dz*a+nz*d];
    function strip(material,a,y,d,w,h,depth){box(group,material,...local(a,y,d),w,h,depth,angle);}
    for(const [low,high,base] of [[.15,step,1],[step,height,0]]){
      const dst=tiles[base],u=Math.max(1,Math.round(len/(tower?3.0:3.8))),v=(high-low)/step;
      const pts=[local(0,low,.39),local(len,low,.39),local(len,high,.39),local(0,high,.39)];
      const uv=[[0,0],[u,0],[u,v],[0,v]];
      for(const i of [0,1,2,0,2,3]){dst.p.push(...pts[i]);dst.uv.push(...uv[i]);}
    }
    for(let f=1;f<=b.floors;f++){
      if(tower&&f!==b.floors&&f%3!==0)continue;
      strip(science?'aluminum':'limestone',len/2,f*step-.12,.44,len,.25,activity?.95:.60);
    }
    if(len>12){
      const spacing=tower?8:science?7:5.2;
      for(let j=spacing/2;j<len;j+=spacing){
        strip(tower?'brick':science?'aluminum':'ivory',j,height/2,.53,.32,height,.54);
        if(apartment&&len>18)for(let f=1;f<b.floors;f++){
          strip('limestone',j,f*step+.16,.83,2.75,.24,1.45);
          strip('steel',j,f*step+.86,1.47,2.72,.095,.09);
          for(const t of [-1.24,0,1.24])strip('steel',j+t,f*step+.55,1.47,.065,.68,.07);
        }
      }
    }
    strip('aluminum',len/2,height+.38,.12,len+.22,.42,.58);
    if(activity)beam(group,'limestone',vec(...local(0,roofY(x),.65)),vec(...local(len,roofY(x+dx*len),.65)),.42);
  }
  function attach(geo,mat,label){const mesh=new T.Mesh(geo,mat);mesh.userData.ownerId=b.i;mesh.name=name+' · '+label;
    mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);}
  tiles.forEach(({p,uv},i)=>{const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
    attach(geo,facade(kind,i),'窗墙分格');});
  const roof=new T.ShapeGeometry(new T.Shape(b.pts.map(([x,n])=>new T.Vector2(x,n))));
  roof.rotateX(-Math.PI/2);const pos=roof.attributes.position;
  for(let j=0;j<pos.count;j++)pos.setY(j,roofY(pos.getX(j)));
  roof.computeVertexNormals();attach(roof,new T.MeshStandardMaterial({color:activity?0xb6b1a6:0xa8aca9,side:T.DoubleSide,roughness:.79}),'屋面');
  const front=edges.reduce((best,e)=>e.len*(1+.38*e.nz)>best.len*(1+.38*best.nz)?e:best);
  const x=front.x+front.dx*front.len*.5,z=front.z+front.dz*front.len*.5;
  const {nx,nz,dx,dz,angle}=front,w=Math.min(front.len*.78,dining?16:activity?23:14);
  const at=(d,a=0)=>[x+nx*d+dx*a,z+nz*d+dz*a];
  function entry(mat,d,a,y,ww,h,depth){const [xx,zz]=at(d,a);box(group,mat,xx,y,zz,ww,h,depth,angle);}
  for(let j=0;j<3;j++)entry('limestone',2.7-j*.48,0,.14+j*.14,w+.7-j*.3,.27,4.7-j*.65);
  entry('glass',.56,0,2.10,w*.88,3.2,.35);
  for(let j=-2;j<=2;j++)entry('aluminum',.80,j*w*.16,2.10,.10,3.2,.14);
  entry(activity?'ceramic':dining?'timber':'limestone',2,0,4.1,w+.85,.39,4.6);
  if(activity||dining)for(let j=-5;j<=5;j++)entry('timber',1.12,j*w/12,4.9,.20,1.2,.65);
  for(const sign of [-1,1])entry('ivory',3.72,sign*(w*.45),2.15,.36,3.75,.40);
  if(tower||science)entry('steel',-2.6,0,height+1.04,w*.68,1.2,2.8);
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=112;
  const ctx=canvas.getContext('2d');ctx.fillStyle=dining?'#e0e0d5':'#415961';ctx.fillRect(0,0,768,112);
  ctx.fillStyle=dining?'#a83723':'#f4f1df';ctx.font='600 67px Microsoft YaHei, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(name.replace('（李园二号）',''),384,57,725);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(w*.83,1.4),new T.MeshStandardMaterial({map:tex,roughness:.68}));
  const [sx,sz]=at(.82);sign.position.set(sx,5.07,sz);sign.rotation.y=Math.atan2(nx,nz);sign.userData.ownerId=b.i;sign.name=name+' · 入口';group.add(sign);
}

