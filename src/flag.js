import * as T from 'three';
export function addFlag(group){
  const c=document.createElement('canvas');c.width=768;c.height=512;
  const ctx=c.getContext('2d');ctx.scale(25.6,25.6);ctx.fillStyle='#ee1424';ctx.fillRect(0,0,30,20);
  ctx.fillStyle='#ffdf19';
  for(const [x,y,r] of [[5,5,3],[10,2,1],[12,4,1],[12,7,1],[10,9,1]]){
    const a=r===3?-Math.PI/2:Math.atan2(5-y,5-x);
    ctx.beginPath();
    for(let j=0;j<10;j++){
      const t=a+j*Math.PI/5,d=j%2?r*.382:r;
      ctx.lineTo(x+d*Math.cos(t),y+d*Math.sin(t));
    }
    ctx.closePath();ctx.fill();
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const g=new T.PlaneGeometry(4.8,3.2,34,12).translate(2.4,-1.6,0);
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:.31,side:T.DoubleSide,roughness:.78}));
  mesh.name='中轴 · 五星红旗';mesh.position.set(75.98,19.63,303);group.add(mesh);
  const p=g.attributes.position,base=p.array.slice();let stamp=-1;
  return (time,eye)=>{
    if(time-stamp<.034||eye.distanceToSquared(mesh.position)>550**2&&stamp>=0)return;
    stamp=time;
    for(let j=0;j<p.count;j++){
      const x=base[3*j],y=base[3*j+1],s=x/4.8,phase=x*2.18-time*3.88+y*.37;
      p.setXYZ(j,x-.12*s*Math.sin(phase),y-s*.54+s*.18*Math.sin(phase*.66),s*(Math.sin(phase)*.58+Math.cos(phase*1.83)*.1)-x*.16);
    }
    p.needsUpdate=true;g.computeVertexNormals();
  };
}
