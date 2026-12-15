import {traffic} from './campus-traffic.js';
import {raisedName} from './raised-lettering.js';
import {turfTile} from './daylight.js';
import * as T from 'three';
import data from '../data/xidong.json';
import {Batch,buildings,cityMaterial} from './xidong-geometry.js';
import {railway} from './xidong-rail.js';
import {crownGeometry} from './campus-planting.js';

function drawGround(terrain){
  const [w,s,e,n]=data.bounds;
  const size=2048,canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#758565';ctx.fillRect(0,0,size,size);
  const image=new Image(),surface=new T.CanvasTexture(canvas);
  surface.colorSpace=T.SRGBColorSpace;surface.anisotropy=2;
  surface.wrapS=surface.wrapT=T.MirroredRepeatWrapping;
  let showBuildings=true,showGreen=true;
  function paint(){
    ctx.resetTransform();
    ctx.drawImage(image,0,0,size,size);
    ctx.setTransform(size/(e-w),0,0,-size/(n-s),-w*size/(e-w),n*size/(n-s));
    // Infill only where the imagery predates construction. Keep the original bounds.
    if(showBuildings)for(const [x,y,w,h,c] of [[-554,-84,362,330,'#81975e'],[-574,-321,237,218,'#92a46e'],[669,-276,185,217,'#849b61']]){
      const grad=ctx.createRadialGradient(x,y,18,x,y,Math.min(w,h)*.57);
      grad.addColorStop(0,c);grad.addColorStop(.7,c+'d9');grad.addColorStop(1,c+'00');
      ctx.fillStyle=grad;ctx.fillRect(x-w/1.6,y-h/1.6,w*1.25,h*1.25);
    }
    // The eastern training grounds and station have their own material pads.
    // Shrub borders and entry paving follow each measured footprint.
    if(showBuildings)for(const {p,type} of data.buildings){
      if(!['tower','school','office','midrise','villa'].includes(type))continue;
      ctx.beginPath();for(const [x,y] of p)ctx.lineTo(x,y);ctx.closePath();
      ctx.strokeStyle='rgba(92,135,69,.51)';ctx.lineWidth=21;ctx.stroke();
      ctx.strokeStyle='#c2bdac';ctx.lineWidth=12;ctx.stroke();
      ctx.strokeStyle='#96988d';ctx.lineWidth=8;ctx.stroke();
    }
    // Feathered contact around roof footprints plus low-opacity, sun-aligned shadows.
    ctx.lineJoin='round';
    if(showBuildings)for(const {p,h} of data.buildings){
      ctx.beginPath();for(const [x,y] of p)ctx.lineTo(x,y);ctx.closePath();
      ctx.strokeStyle='rgba(22,38,41,.30)';ctx.lineWidth=5;ctx.stroke();
      ctx.strokeStyle='rgba(23,44,48,.13)';ctx.lineWidth=11;ctx.stroke();
      ctx.fillStyle='rgba(24,43,56,.27)';
      const u=.61*h,v=.31*h;
      ctx.beginPath();
      for(let i=0;i<p.length;i++){
        const [x,y]=p[i],[a,b]=p[(i+1)%p.length];
        if((a-x)*v-(b-y)*u>=0)continue;
        ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.lineTo(a+u,b+v);ctx.lineTo(x+u,y+v);ctx.closePath();
      }
      ctx.fill();
    }
    ctx.strokeStyle='rgba(17,28,36,.31)';ctx.lineWidth=16;
    ctx.beginPath();for(const [x,y] of data.main)ctx.lineTo(x+5,y+1);ctx.stroke();
    ctx.fillStyle='rgba(11,35,27,.33)';
    if(showGreen)for(const [x,y,h] of data.trees){
      ctx.beginPath();ctx.ellipse(x+h*.29,y+h*.15,h*.62,h*.41,.46,0,Math.PI*2);ctx.fill();
    }
    surface.needsUpdate=true;
  };
  image.src='data:image/jpeg;base64,'+document.getElementById('xidong-image').textContent;
  // Preserve exact bounds in EPSG-independent local metres. Only the faded skirt
  // beyond the survey uses mirrored texels, so there is no hard tile edge.
  const geom=new T.PlaneGeometry(22000,22000).rotateX(-Math.PI/2);
  const {position,uv}=geom.attributes;
  for(let j=0;j<4;j++)uv.setXY(j,(position.getX(j)-w)/(e-w),(-position.getZ(j)-s)/(n-s));
  terrain.geometry.dispose();terrain.geometry=geom;
  terrain.position.y=-.13;terrain.name='锡东 · Esri 正射底板';
  const mat=new T.MeshLambertMaterial({name:'锡东底板',map:surface,color:0xffffff});
  const grain=turfTile();
  mat.onBeforeCompile=shader=>{
    shader.uniforms.lawnTile={value:grain};
    shader.fragmentShader='uniform sampler2D lawnTile;float turf(vec2 a){vec3 p=fract(a.xyx*vec3(.0813,.1137,.1019));p+=dot(p,p.yzx+33.31);return fract((p.x+p.y)*p.z); }\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float edge=max(abs(vMapUv.x-.5),abs(vMapUv.y-.5))-.5;
      float skirt=smoothstep(.0,.235,edge);
      vec3 local=diffuseColor.rgb;
      vec2 xy=vMapUv*vec2(3224.,3173.);
      float grass=smoothstep(-.02,.05,local.g-local.r);
      vec2 cell=xy*.67;
      vec2 f=smoothstep(vec2(0.),vec2(1.),fract(cell)),q=floor(cell);
      float grain=mix(mix(turf(q),turf(q+vec2(1,0)),f.x),mix(turf(q+vec2(0,1)),turf(q+vec2(1)),f.x),f.y)-.5;
      float detail=texture2D(lawnTile,xy*.027).r-.5;
      float blades=texture2D(lawnTile,xy*vec2(.065,.022)+vec2(0.,sin(xy.x*4.)*.0006)).r-.5;
      detail+=blades*.49;
      vec3 land=mix(local,vec3(.091,.214,.085),.14+.28*grass)*1.12;
      land*=1.+detail*.7+grain*.14*(1.-smoothstep(.8,6.,length(fwidth(xy))));
      diffuseColor.rgb=mix(land,vec3(.152,.244,.161),skirt*.69);
    `).replace('#include <opaque_fragment>',`
      float distant=smoothstep(.02,.36,edge);
      outgoingLight=mix(outgoingLight,fogColor*.54,distant*.74);
      #include <opaque_fragment>`);
  };
  terrain.material=mat;terrain.receiveShadow=true;
  terrain.userData.contextTerrain=true;
  return {
    ready:image.decode().then(paint),
    repaint(city,green){
      showBuildings=city;showGreen=green;
      if(image.complete&&image.naturalWidth)paint();
    }
  };
}

// Miter offsets for road ribbons, riverbanks, bridge decks and the riverside path.
function offset(points){
  const dirs=points.slice(1).map(([x,y],i)=>{
    const dx=x-points[i][0],dy=y-points[i][1],l=Math.hypot(dx,dy)||1;return [-dy/l,dx/l];
  });
  const vec=points.map(([x,y],i)=>{
    const a=dirs[i-1]||dirs[i],b=dirs[i]||a,k=Math.max(.6,1+a[0]*b[0]+a[1]*b[1]);
    return [(a[0]+b[0])/k,(a[1]+b[1])/k];
  });
  return (i,r,h)=>[points[i][0]+vec[i][0]*r,points[i][1]+vec[i][1]*r,h];
}
function section(b,points,w,height,color,style=0,dx=0){
  const Q=offset(points);
  for(let i=0;i<points.length-1;i++){
    const j=i+1,h=height+(points[i][2]||0),k=height+(points[j][2]||0);
    const l=Math.hypot(points[i][0]-points[j][0],points[i][1]-points[j][1]);
    b.quad(Q(i,dx-w/2,h),Q(j,dx-w/2,k),Q(j,dx+w/2,k),Q(i,dx+w/2,h),color,style,Math.max(1,Math.round(l/7)),1);
  }
}
function waterways(group,mat){
  const b=new Batch();
  for(const r of data.rivers){
    const {p,w}=r;
    section(b,p,w+3.3,-.025,0x7f916d);
    section(b,p,w,.023,0x356e76,23);
    if(r.main){

      const walk=[];
      let dist=0;
      for(let i=1;i<p.length;i++){
        const [x,y]=p[i-1],dx=p[i][0]-x,dy=p[i][1]-y,d=Math.hypot(dx,dy),steps=Math.ceil(d/7);
        for(let k=0;k<steps;k++){
          const t=k/steps,s=dist+t*d,rad=30+4.3*Math.sin(.04*s)+2.8*Math.sin(.092*s);
          walk.push([x+dx*t+dy*rad/d,y+dy*t-dx*rad/d]);
        }
        dist+=d;
      }
      section(b,walk,5,.09,0xd3cdb4);
      section(b,walk,3.7,.139,0x428cbf);
    }
  }
  b.mesh(group,'九里河 · 河道、支流与滨河蓝道',mat);
}
function highway(group,mat){
  const b=new Batch();
  group.userData.roadLamps=[];
  for(const [idx,{k,p:line,w,gap,grade}] of data.roads.entries()){
    const p=line.map(([x,y,h])=>[x,y,h+.012*(4-grade)+.0003*idx]);
    const through=k==='primary'||k==='secondary'||k==='trunk';
    // Keeping the road shoulders below the wearing course prevents seams at crossings.
    section(b,p,w+1.55,-.095,through?0xbab7a8:0xaaa79b);
    section(b,p,w,0,through?0x52595e:0x686e70);
    const Q=offset(p);
    for(let i=1;i<p.length;i++){
      const [x,y,h]=p[i-1],[u,v,t]=p[i];
      const len=Math.hypot(u-x,v-y);
      if(!gap[i-1]){
        const strip=(center,width,color,up=.052,kind=0)=>{
          const l=center-width/2,r=center+width/2;
          b.quad(Q(i-1,l,h+up),Q(i,l,t+up),Q(i,r,t+up),Q(i-1,r,h+up),color,kind,len/6,1);
        };
        const lanes=w>=30?3:w>=18?2:1;
        const median=w>=22?Math.min(3.45,w*.115):0;
        if(median){
          strip(0,median+.48,0xccc8b8,.09);
          strip(0,median,k==='trunk'?0x767d7b:0x6a8950,.138);
        }else strip(0,.17,0xe2c884);
        for(const side of [-1,1]){
          strip(side*(w*.5-.44),.16,0xf1eedd);
          for(let j=1;j<lanes;j++)strip(side*(median*.5+(w-median)*.5*j/lanes),.185,0xe8e7d9,.054,24);
          if(k!=='trunk'&&w>=20&&len>15){
            const count=Math.floor(len/37),angle=Math.atan2(v-y,u-x);
            for(let j=0;j<count;j++){
              const f=(j+.5)/count,l=side*(w*.5+.76);
              const X=x+(u-x)*f-l*Math.sin(angle),Y=y+(v-y)*f+l*Math.cos(angle),z=h+f*(t-h);
              group.userData.roadLamps.push([X,-Y,z+.096]);
              b.box(X,Y,z+3.67,.154,.16,7.68,angle,0x7a8383);
              b.box(X,Y,z+7.5,.36,1.36,.25,angle,0xe7dfce);
              b.quad([X-.15,Y-.61,z+7.34],[X+.15,Y-.61,z+7.34],[X+.15,Y+.61,z+7.34],[X-.15,Y+.61,z+7.34],0xffe5bd,21);
            }
          }
        }
      }
      if(Math.max(h,t)<.8)continue;
      const length=Math.hypot(u-x,v-y),a=Math.atan2(v-y,u-x);
      for(const m of [-w*.52,w*.52]){
        b.quad(Q(i-1,m,h-.7),Q(i,m,t-.7),Q(i,m,t),Q(i-1,m,h),0x919d9e);
        b.quad(Q(i-1,m,h),Q(i,m,t),Q(i,m,t+.79),Q(i-1,m,h+.79),0xc4c5bd);
      }
      b.quad(Q(i-1,-w*.52,h-.72),Q(i-1,w*.52,h-.72),Q(i,w*.52,t-.72),Q(i,-w*.52,t-.72),0x8d9a9d);
      const count=Math.ceil(length/30);
      if(k==='trunk'&&length<14&&i%3!==0)continue;
      for(let j=0;j<count;j++){
        const f=(j+.5)/count,H=h+f*(t-h)-.55;
        if(H>1.1&&length>6){
          const X=x+(u-x)*f,Y=y+(v-y)*f;
          if(k==='trunk'&&Math.hypot(X+697,Y-1208)<47)continue;
          if(k==='trunk'&&data.junctions.some(q=>!q.elevated&&Math.hypot(X-q.e,Y-q.n)<19))continue;
          // Side piers leave the surface lane clear along the shared viaduct.
          for(const l of k==='trunk'&&w>20?[-w*.435,w*.435]:[0]){
            b.box(X-Math.sin(a)*l,Y+Math.cos(a)*l,H/2-.07,1.59,1.65,H+.26,a,0xabb4b0);
          }
          b.box(X,Y,H-.46,1.86,w*.93,1.02,a,0xb4bdbc);
        }
      }
    }
  }
  b.mesh(group,'锡山大道 · 城市路网、跨河桥与新华路高架',mat);
}
function shoppingPlaza(group,mat){
  const b=new Batch(),a=Math.PI*.4;
  // Positive u follows the shopping street northwards, v points into the block.
  const xy=(u,v)=>[-499+Math.cos(a)*u-Math.sin(a)*v,-259+Math.sin(a)*u+Math.cos(a)*v];
  const slab=(u,v,y,w,d,h,c)=>b.box(...xy(u,v),y,w,d,h,a,c,true);
  slab(6,7,.005,124,119,.29,0xcbbfaf);
  slab(3,-41,.181,117,19,.08,0x727679);
  for(let i=-52;i<62;i+=3)slab(i,2,.17,.057,66,.04,0xb7ac9c);
  for(let j=-29;j<40;j+=3)slab(3,j,.17,116,.065,.04,0xb7ac9c);
  for(let j=0;j<2;j++){
    const base=j===0?-53:15;
    for(let i=0;i<16;i++){
      const u=base+i*2.71;
      slab(u,-44.3,.245,.105,5.43,.052,0xf5eee1);
      if((i+3*j)%4===0||i===15)continue;
      const tone=[0x425669,0xd1d5dc,0x345569,0xdfdad0,0xa64136][i%5];
      slab(u+1.34,-44.45,.79,1.87,4.42,.89,tone);slab(u+1.34,-44.31,1.39,1.71,2.48,.72,0x3c5463);
      slab(u+1.34,-44.3,1.79,1.66,1.95,.119,tone);
    }
  }
  for(const v of [-33.8,-48.6])for(const u of [-46,-27,22,42]){
    slab(u,v,.48,12,1.67,.64,0xe8dfd2);slab(u,v,.98,11.8,1.48,.62,0x688753);
  }
  for(let j=-5;j<=5;j++)slab(j*.95,-41,.245,.49,15,.05,0xe1ded2);
  for(let j=0;j<9;j++)slab(-13.4+j*3.4,-22.3,3.9,.28,8.53,.35,0xa28760);
  for(const u of [-13.4,-.1,13.8])for(const v of [-19,-26])slab(u,v,2.06,.37,.39,3.94,0x716053);
  slab(.1,-22.3,4.12,28.8,8.69,.17,0x95b2b1);
  slab(.1,-26.8,4.43,28.95,.51,1.39,0x5d5042);
  const [x,n]=xy(0,-27.13);raisedName(group,'九里东韵生活广场',x,4.5,-n,Math.PI/2-.314159,12.5);
  const [mx,mn]=xy(0,-9.83);
  raisedName(group,'九里东韵生活广场',mx,10.98,-mn,a,19);
  slab(0,-9.64,10.96,22,.32,2.77,0x435663);
  for(const [x,n,L,D,a] of [[-351,37,72,42,Math.PI*.4],[-385,58,32,23,0]]){
    b.box(x,n,.012,L,D,.27,a,0xbfb9ac);
  }
  const mesh=b.mesh(group,'九里东韵 · 入口、步行街及停车位',mat);
  mesh.userData.plaza=true;
}

function schoolTracks(group,mat){
  const b=new Batch();
  for(const [x,y,r,d,angle,paint] of [[-150,1087,36.5,84.39,.018,0xb35841],[466,1440,24,73,0,0x416fa7],[-1330,-244,38,53,-.39,0x3976ae],[-1446,-570,42,60,.20,0x448da5]]){
    const P=(dx,dy,h)=>[x+Math.cos(angle)*dx-Math.sin(angle)*dy,y+Math.sin(angle)*dx+Math.cos(angle)*dy,h];
    const outline=(j,w,h)=>{
      const side=j<32?1:-1,a=(j%32)*Math.PI/31+(side>0?0:Math.PI);
      return P((r+w)*Math.cos(a),side*d/2+(r+w)*Math.sin(a),h);
    };
    for(let i=0;i<64;i++){
      const j=(i+1)%64;
      b.quad(outline(i,0,.22),outline(j,0,.22),P(0,0,.22),P(0,0,.22),0x54853f);
      b.quad(outline(i,8.8,.27),outline(j,8.8,.27),outline(j,0,.27),outline(i,0,.27),paint);
      for(let k=0;k<8;k++){
        const a=k*1.23;
        b.quad(outline(i,a,.31),outline(i,a+.14,.31),outline(j,a+.14,.31),outline(j,a,.31),0xf6e3c9);
      }
    }
    for(const side of [-1,1]){
      b.box(...P(side*r*.72,0,.28),.29,d+23,.09,angle,0xe5e7d8);
      b.box(...P(0,side*(d+23)*.5,.28),r*1.45,.29,.09,angle,0xe5e7d8);
    }
    b.box(x,y,.28,r*1.45,.34,.09,angle,0xf4eadc);
  }
  // Kindergarten play courts and slender shade pergola.
  b.box(-628,-244,.03,70,30,.32,.06,0xc1ae79);
  for(let j=0;j<4;j++)b.box(-653+16*j,-244,.218,14,23,.072,.06,[0xda8766,0x699ca1,0xe4b862,0x84a371][j]);
  b.box(-623,-232,2.94,47,3,.29,.06,0xf1d9b5);
  for(let j=-3;j<=3;j++)b.box(-623+j*7,-232+j*.42,1.45,.3,.3,2.92,.06,0xebeadf);
  // A paved entrance, planted strips and a compact test loop on the east parcel.
  b.box(658,-278,-.03,187,181,.24,.03,0xbac0b2);
  b.box(685,-357,.12,113,18,.14,.01,0x799459);
  b.box(650,-276,.12,51,36,.14,-.06,0x78a264);
  b.box(669,-273,.21,13,41,.09,0,0xc6bba8);
  b.box(636,-333,.12,22,16,.14,0,0x78a264);
  b.box(722,-347,.12,41,11,.13,0,0x85a061);
  b.box(695,-277,.12,91,8,.13,0,0x858989);
  b.box(605,-266,.13,75,8,.13,-.11,0x83878a);
  for(let i=0;i<6;i++)b.box(641+i*3,-327,.23,.12,5,.05,0,0xfffbdd);
  for(let i=0;i<6;i++)b.box(700+i*6,-342,.23,.12,5,.05,0,0xfffbdd);
  for(let j=0;j<3;j++)b.box(631,-246+j*1.3,.25+j*.09,27,1.4,.46-j*.12,-.27,0xe1ddd2);
  for(let j=0;j<5;j++)b.box(648+j*3,-277,.136,1.5,9,.05,0,0xefeee6);
  b.mesh(group,'锡东高级中学与西南学校 · 体育场',mat);
}
function planting(group,atlas){
  const canopy=crownGeometry(0,false);
  canopy.setDrawRange(0,6);
  const mat=new T.MeshBasicMaterial({map:atlas,alphaTest:.69,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`
      vec4 base=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      float height=length(instanceMatrix[1].xyz);
      vec4 mvPosition=base;
      mvPosition.xy+=vec2(position.x*1.13,position.y-.30*abs(viewMatrix[1].z))*height;
      gl_Position=projectionMatrix*mvPosition;
    `);
  };
  const mesh=new T.InstancedMesh(canopy,mat,data.trees.length);
  const matrix=new T.Matrix4(),c=new T.Color(),d=new T.Color(0xddeeae);
  data.trees.forEach(([x,y,h],i)=>{
    const t=h*1.19;
    matrix.makeScale(t,t,t);matrix.setPosition(x,-.13,-y);
    mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c.set(0xaccab3).lerp(d,(i*.618)%1));
  });
  mesh.name='滨河、田埂与街道绿化';mesh.userData.runtimeOnly=true;group.add(mesh);
  return mesh;
}

export function xidong(scene,terrain,atlas,panorama){
  const root=new T.Group();root.name='锡东新城 · 本地米制';
  const city=new T.Group(),roads=new T.Group(),tracks=new T.Group();
  city.name='周边城市建筑';roads.name='市政道路';tracks.name='轨道交通';
  root.add(city,roads,tracks);scene.add(root);
  const night={value:0},mat=cityMaterial(night,panorama);
  const {ready,repaint}=drawGround(terrain);
  const tiles=buildings(data.buildings,city,mat);
  const flora=planting(root,atlas);
  const landscape=new Batch();
  for(const [x,n,rx,ry,H] of [[-350,-780,85,58,10],[-1050,-780,84,48,13]]){
    function point(j,r){
      const angle=j*Math.PI/24,k=r*(1+.062*Math.sin(5*angle));
      return [x+rx*k*Math.cos(angle),n+ry*k*Math.sin(angle),H*(1-r*r)**2-.14];
    }
    for(let j=0;j<48;j++)for(let r=0;r<12;r++){
      landscape.quad(point(j,r/12),point(j,(r+1)/12),point(j+1,(r+1)/12),point(j+1,r/12),r>8?0x7c935c:0x678552);
    }
  }
  landscape.mesh(root,'鞋山与陀山 · 低丘示意',mat);
  highway(roads,mat);waterways(root,mat);schoolTracks(city,mat);shoppingPlaza(city,mat);
  const rail=railway(data,tracks,city,mat),motor=traffic(roads,night);
  function lighting(theme){
    night.value=theme==='night'?1:theme==='dusk'?.44:0;
    flora.material.color.set(theme==='night'?0x253e51:theme==='dusk'?0xc4a791:0xffffff);
  }
  function update(camera,dt,detail,exporting){
    const eye=camera.position;
    rail.train.tick(dt);motor.tick(dt,camera,exporting);
    rail.near.visible=exporting||detail||eye.y<235;
    for(const tile of tiles){
      const range=eye.distanceTo(tile.center);
      // Include the cell radius so no geometry beyond the 600 m limit casts shadows.
      tile.main.castShadow=range+tile.radius<=600;
      tile.main.receiveShadow=detail&&tile.main.castShadow;
      if(tile.detail)tile.detail.visible=exporting||range<tile.radius+(detail?510:270);
    }
  }
  const solids=data.buildings.map(b=>({poly:b.p.map(([x,y])=>[x,-y]),top:b.h,city}));
  const streets=data.roads.filter(r=>r.k!=='trunk').map(r=>({points:r.p.map(([x,y])=>[x,-y]),width:r.w}));
  const bridges=[];
  for(const r of data.roads)if(r.k!=='trunk')for(let i=1;i<r.p.length;i++){
    const [x,y,z]=r.p[i-1],[X,Y,Z]=r.p[i];
    if(Math.max(z,Z)>.6)bridges.push({x,y,dx:X-x,dy:Y-y,z,Z,rad:r.w*.53});
  }
  function deckHeight(p){
    if(!roads.visible)return 0;
    let high=0;
    for(const {x,y,dx,dy,z,Z,rad} of bridges){
      const u=p.x-x,v=-p.z-y,t=(dx*u+dy*v)/(dx*dx+dy*dy);
      if(t>=0&&t<=1&&(u-dx*t)**2+(v-dy*t)**2<=rad*rad)high=Math.max(high,z+t*(Z-z));
    }
    return high;
  }
  const stationPlan={p:data.station.find(r=>r.id===800689597).p,x:data.places.find(p=>p.id==='station').x,n:data.places.find(p=>p.id==='station').n};
  city.traverse(o=>{if(o.name.startsWith('无锡东站'))o.userData.ownerId='station';});
  return {root,motor,city,roads,tracks,flora,solids,streets,stationPlan,deckHeight,update,lighting,ready,train:rail.train.group,
    refreshGround(){repaint(city.visible,flora.visible);},
    counts:{buildings:data.buildings.length,stationParts:data.station.length,tiles:tiles.length,tracks:data.rails.length,trees:data.trees.length}};
}
