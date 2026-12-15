// Metres in the horizontal world plane. Footprints are indexed in 32 m cells.
export function collisionWorld(buildings,extras){
  const grid=new Map(),radius=1.2,cell=32;
  const key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  const bodies=buildings.map(b=>({poly:b.pts.map(([x,y])=>[x,-y]),top:b.modelHeight||({'图书馆':43,'滨江大礼堂':22,'体育馆':16}[b.name])||b.floors*3.4,base:0})).concat(extras);
  for(const obj of bodies){
    const xs=obj.poly.map(p=>p[0]),zs=obj.poly.map(p=>p[1]);
    for(let i=Math.floor((Math.min(...xs)-radius)/cell);i<=Math.floor((Math.max(...xs)+radius)/cell);i++)
      for(let j=Math.floor((Math.min(...zs)-radius)/cell);j<=Math.floor((Math.max(...zs)+radius)/cell);j++){
        const k=i+','+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(obj);
      }
  }
  function contact(p){
    for(const b of grid.get(key(p.x,p.z))||[]){
      if(b.city&&!b.city.visible)continue;
      if(p.y>b.top+radius||p.y<(b.base||0)-radius)continue;
      let inside=false,dist=Infinity,qx,qz,nx,nz;
      for(let i=0,j=b.poly.length-1;i<b.poly.length;j=i++){
        const [x,z]=b.poly[j],[xx,zz]=b.poly[i],dx=xx-x,dz=zz-z;
        if((z>p.z)!==(zz>p.z)&&p.x<(p.z-z)*dx/dz+x)inside=!inside;
        const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)));
        const ax=x+t*dx,az=z+t*dz,d=Math.hypot(p.x-ax,p.z-az);
        if(d<dist){dist=d;qx=ax;qz=az;nx=dz;nz=-dx;}
      }
      if(!inside&&dist>=radius)continue;
      let dx=p.x-qx,dz=p.z-qz;
      if(inside){dx=-dx;dz=-dz;}
      if(dist<1e-6){dx=nx;dz=nz;}
      const l=Math.hypot(dx,dz)||1;
      return {x:qx+dx/l*(radius+.006),z:qz+dz/l*(radius+.006)};
    }
  }
  function resolve(p){
    p.y=Math.max(.85,p.y);
    for(let i=0;i<12;i++){const c=contact(p);if(!c)break;p.x=c.x;p.z=c.z;}
    return p;
  }
  function move(start,end){
    const out=start.clone(),diff=end.clone().sub(start),n=Math.max(1,Math.ceil(diff.length()/1.0));diff.multiplyScalar(1/n);
    for(let i=0;i<n;i++)resolve(out.add(diff));
    return out;
  }
  return {move,resolve,contact,count:bodies.length};
}
