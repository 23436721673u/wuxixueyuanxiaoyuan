import * as T from 'three';

// Author in east, north, height, metres. Only this writer converts to WebGL axes.
// One indexed vertex-colour buffer per spatial cell, including glass, eaves and roof details.
export class Batch {
  constructor(){
    this.pos=[];this.uv=[];this.colors=[];this.indices=[];this.types=[];
  }
  vertex(p,u,v,t,c){
    this.pos.push(p[0],p[2],-p[1]);this.uv.push(u,v);this.types.push(t);
    this.colors.push(c.r,c.g,c.b);
  }
  quad(a,b,c,d,color,style=0,u=1,v=1){
    const i=this.types.length,m=coat(color);
    this.vertex(a,0,0,style,m);this.vertex(b,u,0,style,m);
    this.vertex(c,u,v,style,m);this.vertex(d,0,v,style,m);
    this.indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  triangle(tri,color,style,texture){
    const i=this.types.length,c=coat(color);
    for(const p of tri){
      const [u,v]=texture(p);this.vertex(p,u,v,style,c);
    }
    this.indices.push(i,i+1,i+2);
  }
  box(x,y,h,L,D,H,angle,color,top=true,bottom=false){
    const u=Math.cos(angle)*L*.5,v=Math.sin(angle)*L*.5,a=-Math.sin(angle)*D*.5,b=Math.cos(angle)*D*.5;
    const p=[[x-u-a,y-v-b],[x+u-a,y+v-b],[x+u+a,y+v+b],[x-u+a,y-v+b]];
    const low=p.map(q=>[...q,h-H*.5]),high=p.map(q=>[...q,h+H*.5]);
    for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(low[i],low[j],high[j],high[i],color);}
    if(top)this.quad(...high,color);
    if(bottom)this.quad(...low.reverse(),color);
  }
  mesh(group,name,material){
    if(!this.indices.length)return;
    const g=new T.BufferGeometry();
    for(const [k,arr,size] of [['position',this.pos,3],['color',this.colors,3],['uv',this.uv,2],['kind',this.types,1]]){
      g.setAttribute(k,new T.Float32BufferAttribute(arr,size));
    }
    g.setIndex(this.indices);g.computeVertexNormals();g.computeBoundingSphere();
    const obj=new T.Mesh(g,material);obj.name=name;group.add(obj);return obj;
  }
}
const colors=new Map();
function coat(color){
  if(!colors.has(color))colors.set(color,new T.Color(color));
  return colors.get(color);
}
export function cityMaterial(light,sky){
  const mat=new T.MeshLambertMaterial({name:'锡东 · 分区幕墙与屋面',vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.uniforms.cityNight=light;s.uniforms.cloudMap={value:sky};
    s.vertexShader='attribute float kind; varying float tileType; varying vec2 panel; varying vec3 districtPos;\n'+
      s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      panel=uv;tileType=kind;
      districtPos=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader=`uniform float cityNight; uniform sampler2D cloudMap;
      varying float tileType; varying vec2 panel; varying vec3 districtPos;
      float districtHash(vec2 xy){
        vec3 v=fract(vec3(xy.xyx)*vec3(.1031,.103,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
    `+s.fragmentShader.replace('#include <opaque_fragment>',`
    float k=tileType;
    vec2 cell=fract(panel);
    vec2 fw=max(vec2(.0001),fwidth(panel));
    float legible=1.-smoothstep(.36,1.35,max(fw.x,fw.y));
    vec3 nightLight=vec3(0.);
    if(k>.5 && k<8.5){
      bool office=abs(k-2.)<.4;
      bool school=abs(k-3.)<.4;
      bool works=abs(k-4.)<.4;
      bool house=abs(k-5.)<.4;
      float noise=districtHash(floor(panel)+floor(districtPos.xz/vec2(11.,13.)));
      float sx=office?.478:school?.438:works?.46:house?.25:.352;
      float sy=office?.44:works?.16:house?.319:school?.33:.359;
      vec2 q=abs(cell-vec2(.5,works?.71:.515));
      vec2 aperture=vec2(1.)-smoothstep(vec2(sx,sy)-fw*.35,vec2(sx,sy)+fw*.35,q);
      float windowMask=mix(4.*sx*sy,aperture.x*aperture.y,legible);
      float frame=(1.-smoothstep(.012,.017+fw.x,abs(cell.x-.5)))*legible;
      float spandrel=1.-smoothstep(.025,.04+fw.y,abs(cell.y-.14));
      float inner=step(.68,noise)*step(.52,cell.y);
      vec3 window=mix(vec3(.032,.071,.105),vec3(.186,.283,.33),noise);
      window*=.7+.26*cell.y;
      if(office){
        vec3 V=normalize(districtPos-cameraPosition);
        vec3 R=reflect(V,inverseTransformDirection(normal,viewMatrix));
        vec2 env=vec2(atan(R.z,R.x)*.159155+.1695,asin(clamp(abs(R.y)+.068,0.,1.))*.31831+.5);
        vec3 clouds=textureLod(cloudMap,env,1.8).rgb;
        float reflectionBand=smoothstep(-.19,.12,R.y+.07*sin(R.x*24.+R.z*32.));
        vec3 paneTint=mix(vec3(.19,.36,.45),vec3(.61,.79,.88),diffuseColor.r);
        vec3 wn=inverseTransformDirection(normal,viewMatrix);
        float rim=pow(1.-abs(clamp(dot(-V,wn),-1.,1.)),4.);
        float sunGlint=pow(max(dot(R,normalize(vec3(-.59,.83,.3))),0.),98.);
        window=vec3(.018,.058,.084)+clouds*paneTint*(.40+.082*noise+.29*reflectionBand+.27*rim)
             + vec3(.88,.75,.46)*sunGlint;
        window*=1.-.10*legible*(1.-smoothstep(.01,.04+fw.x,min(cell.x,1.-cell.x)));
        window*=mix(.51,1.0,smoothstep(1.,75.,districtPos.y));
        window*=.83+.17*step(.20,cell.y);
      }else if(works){
        float rib=abs(fract(panel.x*6.)-.5);
        outgoingLight*=1.-.15*(1.-smoothstep(.05,.08+fw.x*3.,rib))*legible;
      }
      window=mix(window,outgoingLight,.51*frame+.17*inner);
      float balcony=step(.25,fract(panel.x*.25))*(1.-smoothstep(.21,.24+fw.y,cell.y))*legible;
      outgoingLight=mix(outgoingLight,window,windowMask);
      if(abs(k-1.)<.45){
        outgoingLight=mix(outgoingLight,vec3(.32,.33,.32),balcony*.47);
        outgoingLight*=1.-.29*spandrel*legible;
      }
      outgoingLight*=.66+.34*smoothstep(-1.,8.,districtPos.y);
      float lit=step(office?.54:.65,noise);
      vec3 lamp=mix(vec3(1.,.54,.23),vec3(.74,.87,1.),step(office?.77:.93,noise));
      nightLight=lamp*windowMask*mix(.19,lit,legible)*(1.-.62*frame)*.99;
    }else if(k>9.5&&k<13.5){
      float seam=abs(cell.x-.5);
      if(k>11.5){
        vec2 panelEdge=abs(cell-.5);
        float metal=step(.456,max(panelEdge.x,panelEdge.y));
        float gap=step(.84,fract(panel.y*.25));
        outgoingLight=mix(vec3(.029,.093,.158)+vec3(.039,.061,.076)*cell.y,vec3(.26,.35,.41),.45*metal*legible+.08);
        outgoingLight=mix(outgoingLight,vec3(.31,.42,.47),gap*.85*legible);
      }else{
        float ridge=1.-smoothstep(.046,.074+fw.x,seam);
        outgoingLight*=.90+legible*(.24*ridge-.14*step(.94,cell.y));
      }
    }else if(abs(k-20.)<.4){
      nightLight=vec3(.72,.89,1.)*1.9;
    }else if(abs(k-21.)<.4){
      nightLight=vec3(1.,.64,.32)*1.6;
    }else if(abs(k-22.)<.4){
      float dash=step(.49,cell.x);
      float stripe=1.-smoothstep(.006,.013+fw.y,abs(cell.y-.5));
      float edge=step(.464,abs(cell.y-.5));
      outgoingLight=mix(outgoingLight,vec3(.74,.74,.63),max(edge,dash*stripe)*.6*legible);
    }else if(abs(k-24.)<.4){
      outgoingLight*=mix(.12,1.,1.-smoothstep(.45,.52,fract(panel.x)));
    }else if(abs(k-23.)<.4){
      vec3 V=normalize(districtPos-cameraPosition);
      vec2 env=vec2(atan(V.z,V.x)*.159155+.1695,asin(clamp(-V.y,0.,1.))*.31831+.5);
      float ripple=sin(districtPos.x*1.72+3.2*sin(districtPos.z*.98))+sin(districtPos.z*4.2+.83*cos(districtPos.x*1.55));
      float underBridge=1.-smoothstep(5.,11.,abs(-districtPos.z+.928*districtPos.x-637.));
      outgoingLight=mix(vec3(.023,.093,.094),textureLod(cloudMap,env,3.).rgb*vec3(.36,.54,.57),.39+.23*V.y)+.006*ripple;
      outgoingLight*=1.-.48*underBridge;
    }
    outgoingLight=outgoingLight*mix(vec3(1.),vec3(.24,.33,.46),cityNight)+nightLight*cityNight*cityNight;
    #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey=()=>'xidong-facades-v1';
  return mat;
}

function bisect(poly,side){
  const out=[];
  for(let j=0;j<poly.length;j++){
    const a=poly[j],b=poly[(j+1)%poly.length];
    if(a[2]*side>=0)out.push(a);
    if(a[2]*b[2]<0){
      const t=a[2]/(a[2]-b[2]);
      out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,0]);
    }
  }
  return out;
}
const wall={mall:[0xf5ebdf,0xdedccd],
  tower:[0xe0d1b7,0xf6e7ca,0xd8cbbe,0xccc2af,0xeed7be,0xdbc4aa],office:[0xb7cad0,0xa8c1ca,0xc4d2db],
  school:[0xf1e6d2,0xe8ded0,0xe2ccb4],factory:[0xbdc7cb,0xc3cecd,0xc2b8ab],podium:[0xcfc6b6],
  villa:[0xeaccac,0xe4decf,0xdbb58f],village:[0xe1dfd5,0xf7f3e3,0xe3e0d6],midrise:[0xd7c7ae,0xe2dacc]
};
const style={mall:2,tower:1,office:2,school:3,factory:4,villa:5,village:5,midrise:1,podium:3};

export function building(row,b,details,index){
  const {p,f,type}=row, premium=row.group==='wealth', lab=row.group==='training';
  const begin=b.pos.length, second=details.pos.length;
  // The survey value is the architectural top, including roof rails and plant.
  const h=row.h;
  const [cx,cy,L,D,a]=row.rect,U=Math.cos(a),V=Math.sin(a);
  const local=(x,y)=>[cx+x*U-y*V,cy+x*V+y*U];
  const pitch=['factory','villa','village'].includes(type);
  const office=type==='office',tower=type==='tower'||type==='midrise',works=type==='factory';
  const palette=wall[type],base=premium?[0x739cb3,0xc5dce2,0x8caebf][[38,34,24].indexOf(f)]:lab?0xedece5:['dongwang','yunjing'].includes(row.group)?0xaed1e5:palette[(index*23+f)%palette.length];
  const trim=office?0xc9d4de:type==='school'?0xa35138:0x987f68;
  const roofColor=works?[0x779fb8,0x99aeb4,0x437da6,0x91a6b1,0xa6604a][index%5]:
    type==='village'?0x515b5f:type==='villa'?[0xa75e44,0xc6704c,0x755245][index%3]:office?0x758799:0xb9b6a7;
  const pv=works&&D>22&&L>38&&(index%3!==0||cy>460);
  const high=pitch?Math.min(works?2.2:3.1,D*(works?.075:.204)):0;
  const across=([x,y])=>(y-cy)*U-(x-cx)*V;
  const roof=q=>h+high*Math.max(0,1-2*Math.abs(q)/D);
  for(let i=0;i<p.length;i++){
    const A=p[i],B=p[(i+1)%p.length],dx=B[0]-A[0],dy=B[1]-A[1],len=Math.hypot(dx,dy);
    if(len<.01)continue;
    const pos=(t,z,d=0)=>[A[0]+dx*t+dy*d/len,A[1]+dy*t-dx*d/len,z];
    const strip=(lo,hi,c,kind=0,depth=.02,begin=0,end=1)=>
      b.quad(pos(begin,lo,depth),pos(end,lo,depth),pos(end,hi,depth),pos(begin,hi,depth),c,kind);
    b.quad(pos(0,-.2),pos(1,-.2),pos(1,h),pos(0,h),base,['dongwang','yunjing'].includes(row.group)?2:style[type],Math.max(1,Math.round(len/(office?1.78:works?4:3.14))),f);
    if(pitch){
      const r=across(A),t=across(B);
      if(r*t<0){
        const mid=r/(r-t);
        b.quad(pos(0,h),pos(mid,h),pos(mid,h+high),pos(0,roof(r)),base);
        b.quad(pos(mid,h),pos(1,h),pos(1,roof(t)),pos(mid,h+high),base);
      }else if(Math.max(roof(r),roof(t))>h+.02)b.quad(pos(0,h),pos(1,h),pos(1,roof(t)),pos(0,roof(r)),base);
    }else{
      strip(h-.66,h+.28,office?0xe1e8ed:0xe0d9cc,office?20:0,.126);
      if(office&&len>6){
        // Horizontal mechanical storeys and bright corner cappings.
        strip(h-3.15,h-.64,0x567381,0,.09);
        strip(h-3.21,h-2.78,0xc3d1db,20,.16);
        for(let level=5+(index%4);level<f-2;level+=7){
          strip(level*h/f,level*h/f+.5,0xa8bac6,0,.18);
        }
        strip(0,h,0xcfdae0,0,.22,0,Math.min(1,1.7/len));
        strip(0,h,0xcfdae0,0,.22,Math.max(0,1-1.7/len),1);
      }
      if(tower&&len>12){
        strip(h-1.02,h-.66,0x62594e,0,.21);
        strip(3.34,3.83,0xd1cabf,0,.22);
        for(let level=7;level<f-3;level+=8)strip(level*h/f,level*h/f+.39,0xb0a195,0,.16);
      }
      if(len>8){
        strip(.04,Math.min(2.4,h*.19),trim,0,.06);
        const bands=Math.min(6,Math.max(1,Math.floor(len/16)));
        for(let k=0;k<=bands;k++){
          const w=Math.min(.2,(office?.4:tower?1.65:1.1)/len);
          const u=(1-w)*k/bands;
          strip(.3,h-.6,tower&&k%2===0?trim:office?0xb6c9ce:type==='school'?0xb4604c:0xf2e8d7,0,.09,u,u+w);
        }
      }
      if(tower&&row.zone!=='东城·美的东望府'&&len>17&&Math.abs(dx*U+dy*V)>.76*len){
        for(let floor=1;floor<f;floor++){
          const z=h*floor/f+.28;
          for(let j=0;j<2;j++){
            const l=.064+j*.52,r=l+.344;
            details.quad(pos(l,z,.84),pos(r,z,.84),pos(r,z+.48,.84),pos(l,z+.48,.84),0xdad1c4);
            details.quad(pos(l,z+.48,.84),pos(r,z+.48,.84),pos(r,z+.48),pos(l,z+.48),0x8d8780);
          }
        }
      }
    }
  }
  const uv=([x,y])=>[((x-cx)*U+(y-cy)*V)/(pv?2.1:works?1.05:1.8),across([x,y])/(pv?1.06:2.4)];
  const tri=T.ShapeUtils.triangulateShape(p.map(([x,y])=>new T.Vector2(x,y)),[]);
  for(const ids of tri){
    const face=ids.map(i=>[...p[i],across(p[i])]);
    for(const poly of pitch?[bisect(face,1),bisect(face,-1)]:[face]){
      for(let j=1;j<poly.length-1;j++){
        const corners=[poly[0],poly[j],poly[j+1]].map(([x,y,t])=>[x,y,roof(t)]);
        b.triangle(corners,roofColor,pv?12:pitch?11:0,uv);
      }
    }
  }
  if(type==='mall'){
    b.box(cx,cy,h+.24,L+.75,D+.75,.56,a,0xf4e8d7);
    b.box(cx,cy,h+1.2,L*.68,D*.58,2.15,a,0x698d9d);
    b.box(cx,cy,h+2.36,L*.71,D*.62,.25,a,0xdfe6e6);
    for(const side of [-1,1]){
      const edge=local(0,side*D*.5);
      const terrace=local(0,side*D*.39);
      b.box(...terrace,h+.71,L*.7,1.19,.42,a,0xbfa58c);
      b.box(...terrace,h+1.07,L*.69,1.09,.44,a,0x739057);
      for(let i=1;i<L*.68;i+=3.33){
        b.box(...local(i-L*.34,side*D*.29),h+1.45,.16,.34,1.91,a,0xafbec4);
      }
      for(let i=4;i<L-3;i+=8){
        const edge=local(i-L/2,side*(D*.5+1));
        b.box(...edge,3.76,6,.66,.8,a,[0xa85b42,0x447477,0xdcb062,0x497d89][(index+Math.floor(i/8))%4]);
      }
      for(let j=1;j<f;j++)b.box(...edge,j*h/f,L+.5,j===1?4:1.5,j===1?.62:.41,a,0xf1e5d5,true,true);
      for(let i=2;i<L;i+=6)b.box(...local(i-L/2,side*(D*.5+.44)),h/2,.52,.87,h,a,0xe5d6c4);
      b.box(...local(0,side*(D*.5+.78)),4.02,L,.2,.24,a,0xedbf71);
    }
  }
  if(works&&L>36&&D>24){
    for(const side of [-1,1]){
      const [x,y]=local(0,side*D*.23);
      b.box(x,y,h+high*.57+.19,L*.73,.64,.43,a,0xc0c8c8);
    }
  }
  if(['dongwang','yunjing'].includes(row.group)&&type==='tower'){
    for(const k of [-1,1]){
      for(let j=1;j<f;j++){
        const edge=local(0,k*(D*.5+.12));
        b.box(...edge,j*h/f,L*.94,.49,.26,a,0xcbd5d8);
      }
      for(let i=-1;i<=1;i++)b.box(...local(i*L*.362,k*(D*.5+.24)),h*.5,.71,.62,h,a,0xd9e4e9);
    }
  }
  // Projecting mullions, shadow gaps and a crown, using the local survey axes.
  if(premium||lab||['chuangrong','chuangrongD','yixin'].includes(row.group)){
    const fins=premium?2.68:lab?4.52:5.15;
    for(const side of [-1,1]){
      const flank=side*(D*.5+.26);
      for(let j=-L*.47,i=0;j<L*.48;j+=fins,i++){
        const tone=premium?(i%5===0?0xb8d2df:0x86a7ba):row.group==='yixin'?[0xe7b559,0x64ada4,0xc98166][i%3]:i%4===0?0xb78c65:0xdedfd9;
        b.box(...local(j,flank),h*.5,premium?.30:.41,.84,h-.12,a,tone);
      }
      for(let j=1;j<f;j++){
        b.box(...local(0,flank),j*h/f,L+.15,.69,premium?.22:.41,a,premium?0x9cb3c1:0xd1d7d6);
      }
      b.box(...local(0,flank+side*1.8),4.21,L*.43,4.6,.43,a,0xafbfc2,true,true);
      for(const dir of [-1,1])b.box(...local(dir*L*.18,flank+side*3.22),2,.46,.46,4.2,a,0xc9c4b4);
    }
    if(premium){
      const rise=f===38?8:f===34?6.8:5.6;
      for(let k=0;k<3;k++){
        const height=rise*(.43-k*.08);
        b.box(cx,cy,h+rise*(k===0?.2:k===1?.56:.864),L*(.97-.11*k),D*(.97-.095*k),height,a,k===1?0x55768c:0xa4bbc4);
      }
      for(let j=0;j<4;j++){
        const A=p[j],B=p[(j+1)%p.length];
        if(!A||!B)continue;
        const a1=(t,y)=>[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,y];
        b.quad(a1(0,h+.35),a1(1,h+.35),a1(1,h+1.09),a1(0,h+1.09),0xd1ecff,20);
      }
    }
    if(lab){
      b.box(cx,cy,h+.41,L*.48,D*.23,.88,a,0x889aaa);
      for(let j=-3;j<=3;j++) b.box(...local(j*L*.099,D*.29),h+.23,L*.083,D*.26,.28,a,0x526c83);
      for(const side of [-1,1])b.box(...local(side*L*.435,0),h+.62,3,D*.47,1.32,a,0xbac5c3);
    }
  }
  if(!premium&&(tower||office)&&D>7&&L>13){
    const w=Math.min(12,L*.25),d=Math.min(D*.58,9);
    const offsets=tower&&L>39?[-.24,.24]:[0];
    for(const offset of offsets){
      const [x,y]=local(offset*L,0);
      b.box(x,y,h+1.38,w,d,3.15,a,office?0x6e8796:0xc4b8a6);
      b.box(x,y,h+3.05,w+.9,d+.9,.38,a,0xe0e0d5);
      if(tower){
        for(const k of [-1,1])for(const side of [-1,1]){
          const q=local(offset*L+k*w*.45,side*d*.42);
          b.box(...q,h+4.16,.43,.46,2.15,a,0xb6a892);
        }
        b.box(x,y,h+5.16,w+.15,d,.32,a,0xb7ab9a);
      }
    }
    if(office){
      if(!row.group&&index%3===0){
        for(const x of [-L*.25,L*.25]){
          const xy=local(x,0);
          b.box(...xy,h+7,.31,.31,14,a,0xcfd8dc);
        }
      }
      b.box(cx,cy,h+2.2,L*.58,D*.49,4.4,a,0x64889c);
      b.box(cx,cy,h+4.58,L*.61,D*.52,.42,a,0xc3cdd3);
    }
  }
  // Fit vertices of both LOD batches, never shifting the footprint or base.
  let top=0;
  for(let i=begin+1;i<b.pos.length;i+=3)top=Math.max(top,b.pos[i]);
  const head=top-h;
  const body=h-Math.min(head,premium?9:pitch?high:office?3.6:type==='mall'?2.48:tower?Math.min(h*.09,2.26):1.3);
  function fit(dst,start){
    for(let j=start+1;j<dst.pos.length;j+=3){
      const z=dst.pos[j];
      dst.pos[j]=z<=0?z:z<=h?z*body/h:body+(z-h)*(h-body)/Math.max(.001,head);
    }
  }
  fit(b,begin);
  if(details!==b)fit(details,second);
}

export function buildings(rows,group,material){
  const cells=new Map();
  for(const [i,row] of rows.entries()){
    const [x,y]=row.rect;
    const key=[Math.floor(x/410),Math.floor(y/410)].join('/');
    if(!cells.has(key))cells.set(key,[new Batch(),new Batch(),[],[]]);
    const [main,details,ids,balconies]=cells.get(key);
    building(row,main,details,i);ids.push([main.indices.length/3,i]);balconies.push([details.indices.length/3,i]);
  }
  const tiles=[];
  for(const [key,[b,d,ids,balconies]] of cells){
    const main=b.mesh(group,'城市楼群 '+key,material);main.receiveShadow=false;
    const detail=d.mesh(group,'阳台 '+key,material);
    main.userData.parcels=ids;
    if(detail)detail.userData.parcels=balconies;
    const {center,radius}=main.geometry.boundingSphere;
    tiles.push({main,detail,center,radius});
  }
  return tiles;
}
