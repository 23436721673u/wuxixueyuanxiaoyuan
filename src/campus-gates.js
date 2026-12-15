import * as T from 'three';
import network from '../data/campus-roads.json';
import {raisedName} from './raised-lettering.js';

// All dimensions are local to the entrance. +z faces the street.
export function buildGates(detail,roads,scene,{box,beam,vec}){
  const solids=scene.userData.campusSolids||=[];
  for(const [key,[gx,gz]] of Object.entries({south:[75.9,410.7],...network.gates})){
    const west=key==='westgate',north=key==='northgate',south=key==='south';
    const a=west?-1.39:north?-2.4:south?0:1.32,c=Math.cos(a),s=Math.sin(a);
    const coord=(x,z)=>[gx+x*c+z*s,gz-x*s+z*c];
    const vector=(x,y,z)=>{const [u,v]=coord(x,z);return vec(u,y,v);};
    const part=(m,x,y,z,w,h,d,solid=false,turn=0,group=detail)=>{
      const [u,v]=coord(x,z);box(group,m,u,y,v,w,h,d,a+turn);
      if(solid)solids.push({poly:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>coord(x+i*w/2,z+j*d/2)),base:y-h/2,top:y+h/2});
    };
    const bar=(m,start,end,width)=>beam(detail,m,vector(...start),vector(...end),width);
    const ground=(m,x,z,w,d,y=.62,h=.08,angle=0)=>part(m,x,y,z,w,h,d,false,angle,roads);
    const sign=(str,x,y,z,w)=>{const [u,v]=coord(x,z);raisedName(detail,str,u,y,v,a,w);};
    function planter(x,z,w){
      part('limestone',x,.76,z,w,.56,1.44);
      part('slate',x,1.04,z,w+.1,.1,1.49);
      part('privet',x,1.22,z,w-.14,.38,1.2);
      for(let j=.3;j<w-.12;j+=.41)part(j%2<1?'blossom':'ginkgo',x+j-w/2,1.44,z+.24*Math.cos(4*j),.22,.13,.28);
    }
    function stone(x,y,z,w,h,d,material='portal',tile=1.3){
      part(material,x,y,z,w,h,d,true);
      const face=z+d/2+.011,cols=Math.ceil(w/tile),rows=Math.ceil(h/.76);
      for(let i=1;i<cols;i++)part('joint',x+w*(i/cols-.5),y,face,.019,h,.022);
      for(let i=1;i<rows;i++)part('joint',x,y+h*(i/rows-.5),face,w,.019,.02);
    }
    function lodge(x,z,w){
      part('slate',x,.67,z,w+.38,.52,4.64,true);
      part('booth',x,2.26,z,w-.12,2.92,4.13,true);
      for(const side of [-1,1]){
        for(const end of [-1,1])part('portal',x+side*(w/2-.23),2.25,z+end*2,.53,3.06,.54);
        for(const t of [-1,0,1]){
          part('slate',x+side*w/2,2.26,z+t,.13,2.8,.085);
          part('slate',x+t*w*.21,2.26,z+side*2.11,.087,2.8,.13);
        }
        part('aluminum',x+side*w/2,3.04,z,.18,.1,4.2);
        part('aluminum',x,3.04,z+side*2.13,w,.1,.18);
        part('gatelight',x,3.67,z+side*2.49,w+.8,.13,.14);
      }
      part('slate',x,3.94,z,w+1.82,.44,6.1);
      part('aluminum',x,4.22,z,w+1.93,.12,6.23);
      part('steel',x,4.31,z,w+1.26,.08,5.8);
      part('portal',x,1.05,z+2.19,w,.42,.24);
    }
    function barrier(x,z,direction,length){
      part('steel',x,1.3,z,.59,1.74,.71,true);
      part('marking',x,2.05,z,.61,.28,.74);
      part('slate',x,1.34,z+.83,.32,1.65,.27);
      part('booth',x,2.09,z+.83,.53,.6,.44);
      part('gatelight',x,2.12,z+1.06,.34,.22,.03);
      const n=Math.ceil(length/.6),dx=length*direction/n;
      for(let j=0;j<n;j++){
        const u=x+dx*j,v=u+dx;
        for(const a of [0,1])bar(j%3?'aluminum':'marking',[u,.81+a*.9,z],[v,1.71-a*.9,z],.062);
        part('slate',u,1.25,z,.057,1.16,.18);
        part('white',(u+v)/2,1.81,z,Math.abs(dx)+.015,.14,.16);
        if(j%2===0)part('signal',(u+v)/2,1.81,z+.09,Math.abs(dx)*.84,.12,.03);
      }
      part('slate',x+length*direction,1.19,z,.35,1.42,.55);
    }
    if(south){
      ground('asphalt',0,8.5,49,16,.47,.23);
      ground('plaza',0,2.1,25,10,.61,.12);
      part('slate',0,.8,0,18.2,.65,2.96,true);
      part('granite',0,1.14,0,17.75,.15,2.67);
      stone(0,2.38,0,16.7,2.4,1.65,'rose',1.85);
      part('portal',0,3.64,0,16.91,.15,1.82);
      sign('無錫學院',0,2.38,.855,11.1);
      for(let j=-3;j<=3;j++)part('gatelight',j*2.38,1.27,1.2,1.02,.085,.13);
      part('slate',0,.7,2.17,18,.24,1.4);
      part('water',0,.84,2.16,17.72,.06,1.15);
      for(const side of [-1,1]){
        planter(side*10.2,.06,2.34);
        lodge(side*22.45,1,6.5);
        barrier(side*18.1,1.6,-side,4.74);
        for(let k=0;k<4;k++){
          const u=side*(27.8+k*4.22),v=2+k*1.68;
          stone(u,3.12,v,.83,5.64,.86,'ivory');
          part('granite',u,.89,v,1.12,1.1,1.18);
          part('slate',u,6.02,v,.96,.15,.99);
          part('gatelight',u,6.39,v,.61,.63,.61);
          part('steel',u,6.76,v,.88,.13,.88);
          if(k===3)continue;
          for(const y of [.88,2.28,2.54])bar('aluminum',[u,y,v],[u+side*4.22,y,v+1.68],.102);
          for(let j=1;j<15;j++)bar('steel',[u+side*4.22*j/15,.76,v+1.68*j/15],[u+side*4.22*j/15,2.56,v+1.68*j/15],.05);
        }
        for(let j=0;j<13;j++)ground('white',side*16.5,11+j*.92,5.3,.42,.701,.03);
      }
      // Clipped crosshatch widens toward Xishan Avenue.
      for(const dir of [-1,1])for(let k=-10;k<=10;k++){
        const x0=k*2.55;let lo=0,hi=9.25;
        for(const sign of [-1,1]){
          const slope=sign*dir-.15,limit=12.3-sign*x0;
          if(slope>0)hi=Math.min(hi,limit/slope);else lo=Math.max(lo,limit/slope);
        }
        if(hi>lo)ground('marking',x0+dir*(lo+hi)/2,7.36+(hi+lo)/2,.135,(hi-lo)*Math.SQRT2,.697,.032,dir*Math.PI/4);
      }
      for(const d of [-1,1])ground('marking',d*13,11.98,.18,9.46,.7,.036,d*.149);
      continue;
    }
    ground('asphalt',0,0,west?35:22,14,.43,.12);
    if(west){
      for(const x of [-15,-6,6,15]){
        stone(x,2.38,0,2.75,4.32,2.48);
        part('granite',x,.74,0,2.95,.71,2.66);
        for(let j=0;j<4;j++){
          part('portal',x-1.23+j*.82,5.53,0,.34,2.13,2.5,true);
          part('portal',x,4.64+j*.61,0,2.8,.32,2.5,true);
        }
      }
      stone(0,7.87,0,33.68,2.57,3.08);
      for(const t of [-1,1]){
        part('slate',0,7.85+t*1.32,0,33.87,.12,3.28);
        part('aluminum',0,7.85+t*1.44,0,34.04,.12,3.4);
        for(let j=0;j<14;j++)part('gold',t*(10.2+j*.33),7.86,1.63,.14,1.97,.23);
      }
      sign('無錫學院',0,7.93,1.59,10.3);
      part('white',6,2.74,1.34,.95,3.56,.15);
      const cv=document.createElement('canvas');cv.width=192;cv.height=768;
      const ctx=cv.getContext('2d');ctx.font='bold 157px KaiTi,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#423424';
      Array.from('无锡学院').forEach((ch,i)=>ctx.fillText(ch,96,i*188+100));
      const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
      const plaque=new T.Mesh(new T.PlaneGeometry(.85,3.4),new T.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.18}));
      plaque.position.copy(vector(6,2.73,1.44));plaque.rotation.y=a;plaque.name='西门 · 竖匾';detail.add(plaque);
      lodge(-18.96,-1.18,4.85);
      for(const t of [-1,1]){
        barrier(t*13.12,-.5,-t,4.45);planter(t*15.8,2.53,5.3);
        planter(t*6,2.07,2.72);
      }
    }else if(north){
      for(const t of [-1,1]){
        stone(t*9,3.08,0,1.66,5.93,2.85);
        part('steel',t*8.1,3.14,0,.18,5.57,2.92);
        for(let i=0;i<6;i++)part('ceramic',t*(7.82-i*.31),3.08,0,.13,5.39,1.81,true);
        planter(t*9.55,2.86,4.1);
        barrier(t*5.81,-.39,-t,3.74);
      }
      stone(0,6.92,0,20.5,2.42,3.23);
      part('slate',0,8.25,0,21,.26,3.72);
      part('aluminum',0,8.45,0,21.55,.15,3.91);
      part('gatelight',0,5.67,1.49,17,.1,.12);
      sign('无锡学院 · 北门',0,6.92,1.65,11.05);
      lodge(12.45,-1.53,4.93);
    }else{
      ground('granite',0,7,11.6,17,.52,.65);
      for(const t of [-1,1]){
        part('steel',t*5.7,1.62,7,.12,.18,17);
        for(let j=0;j<6;j++)part('steel',t*5.7,1.15,j*3.1,.13,.95,.13,true);
      }
      (scene.userData.walkSurfaces||=[]).push({a:coord(0,-1.5),b:coord(0,15.5),width:11.6,height:.85});
      lodge(12,-2,4.3);
    }
    for(let i=-6;i<=6;i++)ground('white',i*.9,7,.49,3.1,.57,.035);
  }
}
