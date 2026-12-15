import * as T from 'three';
import {Batch} from './xidong-geometry.js';

const steel=0x566771,cement=0xabb3b4,parapet=0xd5d9d7,sea=0x728991,aluminum=0xdce1df;
const len=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
function chain(points){
  const end=[0];
  for(let i=1;i<points.length;i++)end.push(end.at(-1)+len(points[i-1],points[i]));
  function at(s){
    let i=1;while(i+1<end.length&&end[i]<s)i++;
    const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y,t=(s-end[i-1])/(end[i]-end[i-1]);
    return [x+dx*t,y+dy*t,Math.atan2(dy,dx)];
  }
  return {length:end.at(-1),at};
}
function spoon(p,side,z,along=0){
  const [x,y,a]=p;
  return [x-Math.sin(a)*side+Math.cos(a)*along,y+Math.cos(a)*side+Math.sin(a)*along,z];
}
function beam(b,p,q,y,w,d,color,offset=0){
  const [x,n]=p,dx=q[0]-x,dy=q[1]-n,a=Math.atan2(dy,dx);
  b.box(x+dx/2-Math.sin(a)*offset,n+dy/2+Math.cos(a)*offset,y,Math.hypot(dx,dy)+.18,w,d,a,color,true,true);
}
function ribbon(b,p,q,left,right,y,c,kind=0){
  b.quad(spoon(p,left,y),spoon(q,left,y),spoon(q,right,y),spoon(p,right,y),c,kind,len(p,q)/3,1);
}
function station(group,mat,parts){
  // East station roof corner from OSM way 800689597. Local U follows the tracks.
  const hull=parts.find(r=>r.id===800689597).p;
  const a=Math.atan2(hull[1][1]-hull[0][1],hull[1][0]-hull[0][0]);
  const x=(hull[0][0]+hull[2][0])/2,y=(hull[0][1]+hull[2][1])/2;
  const b=new Batch(),base=[x,y,a],Q=(u,v,h)=>spoon(base,v,h,u);
  const box=(u,v,h,l,d,t,c)=>b.box(...Q(u,v,h),l,d,t,a,c,true,true);
  // Both station platforms use their mapped boundaries, leaving clearance for through tracks.
  for(const part of parts.filter(r=>r.id!==800689597)){
    const p=part.p;
    for(let i=1;i<p.length-1;i++)b.triangle([p[0],p[i],p[i+1]].map(q=>[...q,12.02]),0xbac2c2,0,()=>[0,0]);
  }
  // Concourse paving follows the same axes as the hall. The platform ends
  // meet the three ground-level access streets and the elevated ramp.
  box(0,0,.005,433,185,.26,0xaaaead);
  for(const side of [-1,1]){
    for(let i=-7;i<=7;i++){
      const u=13*i;
      box(u,side*67,.16,12.45,40,.045,0xcbc6b8);
      if(i%2===0){
        box(u,side*89,.42,10.4,4.2,.68,0xaaa794);
        box(u,side*89,.87,10,3.8,.79,0x6a874a);
      }
    }
    for(const rc of [-1,1]){
      box(rc*153,side*49,.20,105,18,.11,0x72787a);
      for(let i=0;i<31;i++){
        const u=rc*(105+i*3.16);
        box(u,side*46,.28,.13,5.42,.04,0xe9e2d6);
        if(i%3===1)continue;
        box(u+rc*1.52,side*46,.91,1.93,4.48,1.14,[0xb5b5b3,0x657b8f,0x917572,0x425359][i%4]);
        box(u+rc*1.52,side*46,1.59,1.76,2.43,.49,0x465660);
      }
    }
  }
  box(0,0,5.08,182,111,9.98,0x819498);
  box(0,0,10.28,468,65,1.7,cement);
  for(const side of [-1,1]){
    for(const sign of [-1,1]){
      box(sign*152,side*18,20.8,153,13,.73,aluminum);
      for(let i=0;i<11;i++){
        const u=sign*(79+14*i);
        box(u,side*18,16.1,.54,.58,9.3,parapet);
        box(u,side*18,20,1.15,11,.46,parapet);
      }
    }
    box(0,side*43.5,14.6,128,26,18,0x667e88);
    box(0,side*55,22.9,165,11,2.5,aluminum);
    box(0,side*75,8.4,198,21,1.9,cement);
    box(0,side*75,9.39,198,18,.14,0x505761);
    for(const off of [65,85])box(0,side*off,9.83,198,.46,1.13,parapet);
    for(let i=-8;i<=8;i++){
      box(i*11.65,side*75,3.7,1.45,2.55,8.1,cement);
      box(i*11.65,side*75,9.505,5,.18,.045,0xf4e2a8);
    }
    for(const k of [-1,1]){
      if(k===1&&side===1)continue; // connected to the district off-ramp
      for(let i=0;i<28;i++){
        const t=(i+.5)/28;
        box(k*(99+115*t),side*(75+t*8),9.33-t*8.98,4.42,18,.61,0x747f85);
        if(i%5===0)box(k*(99+115*t),side*(75+t*8),(9-t*8.98)/2,1.65,5.5,9-t*8.98,cement);
      }
    }
    for(let k=-20;k<=20;k++)box(k*3.31,side*56.65,16.26,.19,.42,13.8,aluminum);
    for(let i=0;i<4;i++)box(0,side*56.87,11+i*3.2,133,.21,.17,0xbac8c9);
  }
  // Raised centre barrel and tapering cantilever wings, seamed at 4 m intervals.
  function skin(u,v){
    const side=Math.abs(v)/64,span=Math.abs(u)/87;
    return Q(u,v,25.2+7.8*Math.cos(Math.min(1,span)*Math.PI*.5)**2+3.2*side**3-4.9*span**5+2*Math.sin(span*7)*side);
  }
  for(let i=-22;i<22;i++)for(let j=-9;j<9;j++){
    const u=i*3.96,v=j*7.11,A=skin(u,v),B=skin(u+3.96,v),C=skin(u+3.96,v+7.11),D=skin(u,v+7.11);
    b.quad(A,B,C,D,i%6===0?0xdde4e5:0xf4f5f0);
    if(i%2===0)b.quad(A,skin(u+.21,v),skin(u+.21,v+7.11),D,0x9caeb9);
    for(const [edge,P,R] of [[j===-9,A,B],[j===8,D,C],[i===-22,A,D],[i===21,B,C]]){
      if(edge)b.quad(P,R,[R[0],R[1],R[2]-1.47],[P[0],P[1],P[2]-1.47],aluminum,20);
    }
  }
  for(let k=-7;k<=7;k++)for(const side of [-1,1]){
    const u=k*11,top=skin(u,side*54)[2];
    box(u,side*56.27,(top+22)/2,.42,.55,Math.max(1,top-22),0xcbd6d9);
    box(u,side*49,(top+10)/2,1.28,1.2,top-10,0xe4e5dc);
  }
  for(const side of [-1,1]){
    for(let k=-15;k<15;k++){
      const u=4*k,v=side*55;
      b.quad(Q(u,v,21),Q(u+4,v,21),skin(u+4,v),skin(u,v),0x66828d,2,3,3);
    }
  }
  const high=b.pos.reduce((mx,v,i)=>i%3===1?Math.max(mx,v):mx,0);
  for(let j=1;j<b.pos.length;j+=3)if(b.pos[j]>22)b.pos[j]=22+10*(b.pos[j]-22)/(high-22);
  b.mesh(group,'无锡东站 · 主站房／翼形屋盖／落客高架',mat);
  const c=document.createElement('canvas');c.width=1024;c.height=192;
  const ctx=c.getContext('2d');ctx.font='bold 150px SimHei, Microsoft YaHei, sans-serif';ctx.fillStyle='#c21d25';
  ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText('无 锡 东 站',512,101);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  const nameMat=new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.39,side:T.DoubleSide,toneMapped:false});
  for(const side of [-1,1]){
    const name=new T.Mesh(new T.PlaneGeometry(40,7.5),nameMat);
    const [X,N,H]=Q(0,side*63.87,26.9);
    name.position.set(X,H,-N);name.rotation.y=a+(side>0?Math.PI:0);
    name.name='无锡东站 · 红色站名';group.add(name);
  }
  // Surface metro entrances. The two subway tracks themselves run below the streets.
  const m=new Batch();
  for(const k of [-1,1]){
    m.box(...Q(14,k*103,2.15),18,6,4.4,a,0x3d6878);
    m.box(...Q(14,k*103,4.55),19,7,.62,a,0x427bab);
    m.box(...Q(5,k*104,3.4),.6,1.1,7,a,0x526470);
  }
  m.mesh(group,'地铁 2 号线 · 站口',mat);
}
function train(group,mat,route){
  const set=new T.Group();set.name='京沪高铁 · 八辆编组';group.add(set);
  const cars=[];
  function car(front){
    const b=new Batch();
    const white=0xf7f9fa,blue=0x284a70,glass=0x1a3447;
    // The nose tapers in both width and height, with a sloping cab windscreen.
    const slices=front?[[-12.28,1,1], [3.9,1,1],[6.3,.985,.97],[8.7,.858,.77],[10.6,.67,.53],[12.1,.3,.29],[12.48,.05,.17]]:
      [[-12.27,1,1],[12.27,1,1]];
    function loop([x,w,h]){
      return [[-1.31,.12],[1.31,.12],[1.64,.58],[1.64,1.53],[1.62,1.74],[1.59,2.66],[1.48,3.17],
        [1.08,3.56],[0,3.71],[-1.08,3.56],[-1.48,3.17],[-1.59,2.66],[-1.62,1.74],[-1.64,1.53],[-1.64,.58]]
        .map(([u,z])=>[x,u*w,.95+(z-.95)*h]);
    }
    const rings=slices.map(loop);
    for(let i=1;i<rings.length;i++){
      const A=rings[i-1],B=rings[i];
      for(let j=0;j<A.length;j++){
        const k=(j+1)%A.length;
        let color=j===0?steel:[3,12].includes(j)?blue:white;
        if(front&&i===3&&j>=5&&j<=10)color=glass;
        if(i===1&&[4,11].includes(j))color=glass;
        b.quad(A[j],A[k],B[k],B[j],color);
      }
    }
    for(const p of [rings[0],rings.at(-1)]){
      for(let j=1;j<p.length-1;j++)b.triangle([p[0],p[j],p[j+1]],white,0,()=>[0,0]);
    }
    for(let x=-11.72;x<(front?4:12);x+=1.9)for(const side of [-1,1])b.box(x,side*1.611,2.21,.19,.06,.95,0,white);
    for(const side of [-1,1]){
      for(const x of front?[-10.1]:[-10.1,10.1])b.box(x,side*1.642,1.92,.96,.075,2.28,0,0xd6dfe4);
      if(front)b.box(11.1,side*.66,1.19,.33,.44,.18,0,0xffde96);
      b.box(side*8,0,.14,3.15,2.44,.54,0,0x303b42,true,true);
    }
    b.box(0,0,3.7,3.35,1.97,.27,0,0xc0cacf);
    b.box(-12.42,0,1.88,.36,2.57,2.99,0,steel);
    return b.mesh(set,front?'动车组 · 流线车头':'动车组 · 中间车',mat);
  }
  const head=car(true),middle=car(false);
  for(let i=0;i<8;i++){
    const obj=i===0?head:i===1?middle:i===7?head.clone():middle.clone();
    if(i>1)set.add(obj);cars.push(obj);
  }
  let progress=1120;
  const half=7*12.5,last=route.length-half-22,start=half+22;
  function place(s){
    const t=(s-start)%(2*(last-start));
    const centre=start+Math.min(t,2*(last-start)-t);
    cars.forEach((car,i)=>{
      const p=centre+half-25*i;
      const [x,y]=route.at(p),A=route.at(p-9),B=route.at(p+9);
      car.position.set(x,12.01,-y);car.rotation.y=Math.atan2(B[1]-A[1],B[0]-A[0])+(i===7?Math.PI:0);
    });
    set.userData.distance=centre;
  }
  place(progress);
  return {group:set,tick(dt){progress+=dt*23;place(progress);}};
}
export function railway(data,group,city,mat){
  const main=chain(data.main),b=new Batch(),fine=new Batch(),metro=new Batch();
  // Every rail pair follows its own mapped centreline, including station switches.
  for(const [i,line] of data.rails.entries()){
    const sub=line.metro,z=sub?-7.4:11.89,m=sub?metro:b;
    for(let j=1;j<line.p.length;j++){
      const p=line.p[j-1],q=line.p[j];
      if(sub)beam(m,p,q,z-.72,5.2,1.02,0x969fa0);
      else if([3,5,6,7,8,9,10,11,12,13,14,15,17,18,26,27,28,29,30,31].includes(i)){
        beam(m,p,q,10.08,5.45,2.24,cement);
        if([8,9,10,28].includes(i)){
          const branch=chain([p,q]);
          for(let t=17;t<branch.length;t+=34){
            const [x,y,a]=branch.at(t);m.box(x,y,4.42,1.45,2.4,9.1,a,cement);
          }
        }
      }
      beam(m,p,q,z-.24,3.13,.24,0x6a7172);
      for(const offset of [-.7175,.7175])beam(m,p,q,z,.17,.22,0x38434b,offset);
    }
  }
  // Offset the main box girder toward the second line. Preserve bends at original vertices.
  const points=data.main;
  for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i],angle=Math.atan2(q[1]-p[1],q[0]-p[0]);
    beam(b,p,q,9.26,10.4,2.67,0xa8aeac,-3);
    beam(b,p,q,10.99,15.75,1.18,parapet,-3);
    for(const side of [-1,1]){
      const v=-3+side*7.61;
      beam(b,p,q,11.64,.45,.8,parapet,v);
      if(p[0]<-715)continue;
      beam(b,p,q,12.79,.18,1.6,sea,v);
      beam(b,p,q,13.62,.27,.13,aluminum,v);
      for(let k=0;k<len(p,q);k+=4.5){
        const P=spoon([...p,angle],v,12.64,k);
        fine.box(...P,.14,.28,2.04,angle,parapet);
      }
    }
  }
  const streetLines=data.roads.flatMap(r=>r.p.slice(1).map((v,i)=>[r.p[i],v,r.w*.5+1.9]));
  function overRoad(x,y){
    return streetLines.some(([[a,b],[c,d],w])=>{
      const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v)));
      return (x-a-u*t)**2+(y-b-v*t)**2<w*w;
    });
  }
  for(let i=6;i<main.length;i+=32){
    let p=main.at(i),P=spoon(p,-3,0);
    if(overRoad(...P)){
      p=main.at(i+9);P=spoon(p,-3,0);
      if(overRoad(...P))continue;
    }
    const a=p[2];b.box(P[0],P[1],7.52,2.15,10.8,1.38,a,cement);
    for(const k of [-1,1]){
      b.box(...spoon(p,-3+2.5*k,3.2),1.76,1.94,7.75,a,0xbac0c0);
      b.box(...spoon(p,-3+2.5*k,.24),2.56,2.65,.62,a,cement);
    }
  }
  for(let i=0;i<main.length-1;i+=45){
    const p=main.at(i),q=main.at(Math.min(main.length,i+45));
    for(const k of [-1,1]){
      const side=-3+6.63*k;
      b.box(...spoon(p,side,15.26),.24,.27,8.16,p[2],steel);
      b.box(...spoon(p,side-k*1.74,18.54),.17,3.86,.17,p[2],steel);
      const d=k>0?0:-5.9;
      beam(fine,p,q,17.74,.057,.061,steel,d);
      beam(fine,p,q,18.54,.055,.052,steel,d);
      ribbon(fine,p,q,d-.03,d+.03,17.81,steel);
    }
  }
  b.mesh(group,'京沪高铁 · 连续箱梁、双柱桥墩、声屏障与轨道',mat);
  metro.mesh(group,'无锡地铁 2 号线 · 地下双线',mat);
  const near=fine.mesh(group,'高铁 · 屏障立筋和接触网',mat);
  station(city,mat,data.station);
  return {near,train:train(group,mat,main)};
}
