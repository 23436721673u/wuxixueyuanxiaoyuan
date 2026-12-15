import * as T from 'three';

// Equirectangular Kloofendal 48d Partly Cloudy (Pure Sky), Poly Haven CC0.
// Rotate the photographed sun to the same azimuth as the shadow camera.
export const skyLookup = `
uniform sampler2D summerSky;
vec3 panorama(vec3 ray) {
  float u = atan(ray.z,ray.x) * .15915494 + .1695;
  float v = asin(clamp(ray.y,-1.,1.)) * .31830989 + .5;
  return textureLod(summerSky,vec2(u,v),.55).rgb;
}`;

export function createPanorama(){
  const texture=new T.TextureLoader().load('data:image/webp;base64,'+document.getElementById('summer-sky').textContent);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=T.RepeatWrapping;
  return texture;
}

// Draw these treatments in the PBR pass, without per-window meshes or live cube maps.
export function finishSurface(material,kind,panorama,night){
  const original=material.onBeforeCompile.bind(material);
  const key=material.customProgramCacheKey();
  const glass=kind==='glass'||kind==='curtain'||kind==='mapped';
  const finish=glass ? `
    vec3 eye=normalize(cameraPosition-architecturalPoint);
    vec3 direction=reflect(-eye,normalize(architecturalNormal));
    vec2 plane=vec2(architecturalPoint.x+architecturalPoint.z,architecturalPoint.y);
    vec2 bay=plane/vec2(1.46,3.4);
    vec2 cell=floor(bay);
    float paneValue=fract(52.982*fract(dot(cell,vec2(.06711,.005837))));
    vec2 gradient=max(fwidth(bay),vec2(.0001));
    vec2 edge=abs(fract(bay)-.5);
    float clear=1.-smoothstep(.25,.94,max(gradient.x,gradient.y));
    float panelFrame=smoothstep(.48-gradient.x*.55,.49+gradient.x*.55,edge.x);
    float transom=1.-smoothstep(.009,.012+gradient.y,abs(fract(bay.y)-.74));
    float line=max(panelFrame,transom)*clear;
    float fresnel=pow(1.-abs(dot(eye,normalize(architecturalNormal))),3.);
    direction.y+=.104+.044*(paneValue-.5);
    float skyline=.028+.018*sin(direction.x*43.)+.024*sin(direction.z*65.);
    float above=smoothstep(skyline-.025,skyline+.022,direction.y);
    vec3 skyReflection=panorama(normalize(vec3(direction.x,abs(direction.y)*1.12+.06,direction.z)));
    vec3 reflection=mix(vec3(.029,.060,.071)+vec3(.022,.039,.024)*paneValue,skyReflection*vec3(.41,.59,.72),above);
    float louver=step(.78,paneValue)*smoothstep(.44,.48,fract(bay.y))*(.55+.20*cos(plane.y*31.)*clear);
    vec3 tint=vec3(.015,.048,.069)*(.6+paneValue)+reflection*(.48+.54*fresnel)+louver*vec3(.108,.094,.07);
    tint*=.78+.22*smoothstep(.04,.28,1.-fract(bay.y));
    tint=mix(tint,vec3(.22,.26,.28),line*.72);
    ${material.name.startsWith('silver')?'tint=mix(tint,vec3(.39,.69,.81)+skyReflection*.18,.63);':''}
    float amount=${kind==='mapped'?'step(.085,fract(vMapUv.x))*step(fract(vMapUv.x),.915)*step(.28,fract(vMapUv.y))*step(fract(vMapUv.y),.81)*.58':'.82'};
    outgoingLight=mix(outgoingLight,tint+outgoingLight*.27,amount*(1.-dayNight));
  ` : `
    vec2 p=architecturalPoint.xz;
    vec2 tile=vec2(architecturalPoint.x+architecturalPoint.z,architecturalPoint.y)/vec2(1.18,.47);
    ${kind==='roof'?'tile=vec2(p.x/.62,p.y/5.4);':''}
    ${kind==='radial'?'vec2 arm=p-vec2(.79,-44.07);tile=vec2(atan(arm.y,arm.x)*22.91831,length(arm)/3.2);':''}
    ${kind==='copper'?'tile=vec2(tile.x*2.,tile.y*1.6);':''}
    vec2 spread=max(fwidth(tile),vec2(.0001));
    vec2 seam=1.-smoothstep(vec2(.008),.012+spread,abs(fract(tile+.5)-.5));
    seam*=1.-smoothstep(vec2(.19),vec2(.82),spread);
    float variation=fract(52.982*fract(dot(floor(tile),vec2(.06711,.005837))));
    outgoingLight*=.94+.075*variation-.30*max(seam.x,seam.y);
    outgoingLight*=mix(.62,1.,smoothstep(.3,3.8,architecturalPoint.y));
  `;
  material.onBeforeCompile=(shader,renderer)=>{
    original(shader,renderer);
    shader.uniforms.dayNight=night;
    shader.uniforms.summerSky={value:panorama};
    const varyings='varying vec3 architecturalPoint,architecturalNormal;\n';
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      architecturalPoint=(modelMatrix*vec4(position,1.)).xyz;
      architecturalNormal=inverseTransformDirection(normalMatrix*normal,viewMatrix);
    `);
    shader.fragmentShader=varyings+'uniform float dayNight;\n'+(glass?skyLookup:'')+'\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>','{\n'+finish+'\n}\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey=()=>key+'-architectural-'+kind;
}

// Ground plan in local metres. Paths and entry aprons stay sharp even when the
// imagery layer is off. Feather the contact shadows at several physical scales.
export function campusGround(buildings,lake,points){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#738f5c';ctx.fillRect(0,0,2048,2048);
  const scale=2048/650;
  ctx.setTransform(scale/1.62,0,0,scale/1.6,(310-75.9/1.62)*scale,(432-210.7/1.6)*scale);
  ctx.lineJoin='round';ctx.lineCap='round';
  function outline(ring){
    ctx.beginPath();
    for(const [x,north] of ring)ctx.lineTo(x,-north);
    ctx.closePath();
  }
  function stroke(width,color){
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  outline(lake);
  stroke(19,'#739458');stroke(14,'#b8b3a0');stroke(12,'#d0cbba');stroke(5,'#7b995c');
  for(const b of buildings){
    const [x,n]=b.c;
    if(b.name==='图书馆'){
      ctx.beginPath();ctx.ellipse(x,-n,43,39.8,0,0,Math.PI*2);
    }else if(b.name==='滨江大礼堂'){
      ctx.beginPath();ctx.rect(x-25,-n-29,50,58);
    }else outline(b.pts);
    const apron=b.cat==='teach'?8:11;
    stroke(apron+1.4,'#a0a68d');stroke(apron,'#cbc7b8');
    for(const [w,alpha] of [[12,.055],[7,.08],[4,.17],[2.2,.23]])stroke(w,'rgba(17,32,38,'+alpha+')');
    ctx.fillStyle='#777e73';ctx.fill();
  }
  for(const [x,z,w,d] of [[76,243,62,24],[76,398,69,39],[76,321,38,136],[472,13,97,185],[-172,348,92,148],[51,-100,31,25]]){
    ctx.fillStyle='#c7c5b7';ctx.fillRect(x-w/2,z-d/2,w,d);
  }
  for(const b of buildings.filter(b=>b.cat==='teach')){
    const xs=b.pts.map(p=>p[0]),zs=b.pts.map(p=>-p[1]);
    const x0=Math.min(...xs),z0=Math.min(...zs),x1=Math.max(...xs),z1=Math.max(...zs);
    const x=(x0+x1)/2,z=(z0+z1)/2;
    ctx.beginPath();ctx.moveTo(x,z0-6);ctx.lineTo(x,z1+7);
    ctx.moveTo(x0-5,z);ctx.lineTo(x1+5,z);
    stroke(3.0,'#c2beb2');
    ctx.beginPath();ctx.arc(x,z,5.8,0,Math.PI*2);
    stroke(2.4,'#c8c3b4');
  }
  const contact=document.createElement('canvas');contact.width=contact.height=48;
  const c=contact.getContext('2d'),gradient=c.createRadialGradient(24,24,0,24,24,24);
  gradient.addColorStop(0,'rgba(14,32,28,.62)');gradient.addColorStop(.5,'rgba(19,39,30,.31)');gradient.addColorStop(1,'rgba(15,30,31,0)');
  c.fillStyle=gradient;c.fillRect(0,0,48,48);
  for(const {x,z,size,type} of points){
    const r=size*(type===4?1.75:5.2);
    ctx.drawImage(contact,x-r,z-r,r*2,r*2);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

export function lawnDetail(material){
  const shaderCode=`
    vec2 turf=patchWorld.xz;
    float blade=texture2D(turfGrain,turf*.052).r;
    float field=texture2D(turfGrain,turf*.0004).r;
    float grass=smoothstep(.025,.10,diffuseColor.g-diffuseColor.r);
    float stripes=.027*sin(turf.x*.87+turf.y*.26);
    vec2 slab=turf/vec2(1.6,.8);
    vec2 seam=1.-smoothstep(vec2(.008),.01+fwidth(slab),abs(fract(slab+.5)-.5));
    float detail=1.-smoothstep(.2,1.,fwidth(slab.y));
    float joint=.13*max(seam.x,seam.y)*detail;
    diffuseColor.rgb*=mix(.93-joint,.95+stripes+.39*(field-.5),grass)+.18*(blade-.5);
  `;
  const grain=turfTile();
  material.onBeforeCompile=s=>{
    s.uniforms.turfGrain={value:grain};
    s.vertexShader='varying vec3 patchWorld;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npatchWorld=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader='varying vec3 patchWorld;uniform sampler2D turfGrain;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+shaderCode);
  };
  material.customProgramCacheKey=()=>'campus-turf';
}

let grassNoise;
export function turfTile(){
  if(grassNoise)return grassNoise;
  const tile=document.createElement('canvas');
  tile.width=tile.height=1024;
  const ctx=tile.getContext('2d'),pixels=ctx.createImageData(1024,1024);
  let seed=2114;
  for(let j=0;j<pixels.data.length;j+=4){
    pixels.data[j]=(seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24;
    pixels.data[j+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  grassNoise=new T.CanvasTexture(tile);
  grassNoise.wrapS=grassNoise.wrapT=T.RepeatWrapping;
  grassNoise.magFilter=T.LinearFilter;grassNoise.minFilter=T.LinearMipmapLinearFilter;
  return grassNoise;
}
