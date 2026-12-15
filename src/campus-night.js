import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import roadData from '../data/campus-roads.json';

import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// Smooth mode: filter only bright pixels into a small mip chain, then
// sample three halo radii in the same pass as the display conversion.
function smoothNight(renderer,scene,camera){
  const hdr=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType});
  const glow=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
  const uniforms={source:{value:hdr.texture},halo:{value:glow.texture},pixel:{value:new T.Vector2()},amount:{value:0}};
  const pass=fragmentShader=>new FullScreenQuad(new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader}));
  const extract=pass(`
    varying vec2 st; uniform sampler2D source; uniform vec2 pixel;
    vec3 bright(vec2 d){
      vec3 c=texture2D(source,st+pixel*d).rgb;
      return min(c,vec3(8.))*smoothstep(.88,1.08,dot(c,vec3(.299,.587,.114)));
    }
    void main(){
      gl_FragColor=vec4(.25*(bright(vec2(-1.,-1.))+bright(vec2(1.,-1.))+bright(vec2(-1.,1.))+bright(vec2(1.,1.))),1.);
    }`);
  const output=pass(`
    varying vec2 st; uniform sampler2D source,halo; uniform float amount;
    void main(){
      vec3 c=texture2D(source,st).rgb;
      if(amount>.00015){
        vec2 d=(st-.5)*amount;
        c=c*.5+texture2D(source,st-d*.5).rgb*.3+texture2D(source,st-d).rgb*.2;
      }
      c+=textureLod(halo,st,.65).rgb*.21+textureLod(halo,st,1.8).rgb*.12+textureLod(halo,st,3.1).rgb*.07;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`);
  return (w,h,blur)=>{
    hdr.setSize(w,h);glow.setSize(Math.ceil(w/4),Math.ceil(h/4));
    uniforms.pixel.value.set(1/w,1/h);uniforms.amount.value=blur;
    renderer.setRenderTarget(hdr);renderer.render(scene,camera);
    renderer.setRenderTarget(glow);extract.render(renderer);
    renderer.setRenderTarget(null);output.render(renderer);
  };
}

export function nightPipeline(renderer,scene,camera){
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  let composer,bloom,zoom;
  function prepareFullQuality(){
    composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
    bloom=new UnrealBloomPass(new T.Vector2(320,200),.60,.60,.90);
    bloom.bloomTintColors.forEach((v,i)=>v.setScalar([.77,.54,.36,.23,.16][i]));
    composer.addPass(bloom);
    zoom=new ShaderPass({
      uniforms:{tDiffuse:{value:null},amount:{value:0}},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 vUv;uniform sampler2D tDiffuse; uniform float amount;void main(){vec2 d=(vUv-.5)*amount;gl_FragColor=texture2D(tDiffuse,vUv)*.5+texture2D(tDiffuse,vUv-d*.5)*.3+texture2D(tDiffuse,vUv-d)*.2;}'
    });
    composer.addPass(zoom);composer.addPass(new OutputPass());
  }
  const smooth=smoothNight(renderer,scene,camera);
  let width=0,height=0;
  return (theme,blur=0,full=false)=>{

    if(theme!=='night'){renderer.render(scene,camera);return;}
    const w=renderer.domElement.width,h=renderer.domElement.height;
    if(!full)return smooth(w,h,blur);
    if(!composer)prepareFullQuality();
    zoom.enabled=blur>.00015;zoom.uniforms.amount.value=blur;
    if(w!==width||h!==height){
      width=w;height=h;composer.setPixelRatio(1);composer.setSize(w,h);
      bloom.setSize(Math.max(32,Math.round(w*.5)),Math.max(32,Math.round(h*.5)));
    }composer.render();
  };
}

// Sample occupied rooms in world metres. The mask is evaluated only on glass;
// textured research/dining facades additionally mask out their opaque spandrels.
export const roomClock={value:0};
export function roomLights(material,night,style='rooms',seed=0){
  if(material.userData.hasRoomLights)return;
  material.userData.hasRoomLights=true;
  const previous=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
  material.onBeforeCompile=(s,r)=>{
    previous(s,r);s.uniforms.campusNightLevel=night;s.uniforms.roomClock=roomClock;
    s.uniforms.roomOffset={value:new T.Vector2(seed+.31,seed*1.7+.1)};
    s.vertexShader='varying vec3 nightWorld;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nnightWorld=(modelMatrix*vec4(position,1.)).xyz;');
    const panel=style==='mapped';
    const main=style==='landmark',warm=style==='dorm'||main;
    s.fragmentShader='uniform vec2 roomOffset; uniform float campusNightLevel,roomClock; varying vec3 nightWorld;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(campusNightLevel>0.001){
        vec2 coord=vec2((nightWorld.x+nightWorld.z*.93)/${main?'2.65':'3.85'},nightWorld.y/3.4);
        vec2 cell=floor(coord)+roomOffset;
        vec3 v=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
        v+=dot(v,v.yzx+33.33);vec3 rng=fract((v.xxy+v.yzz)*v.zyx);
        float lit=step(.40,rng.x);
        if(rng.z>.94){float cycle=fract(roomClock/(49.+41.*rng.y)+rng.x);lit=smoothstep(.003,.027,cycle)*(1.-smoothstep(.59,.615,cycle));}
        vec3 col=rng.y<${warm?'.74':'.39'}?vec3(1.,.43,.13):rng.y<.91?vec3(1.,.72,.45):vec3(.72,.85,1.);
        float power=(.68+.32*floor(rng.z*3.))*${main?'1.50':'.84'};
        vec2 f=fract(coord);float frame=smoothstep(.018,.055,min(f.x,1.-f.x));
        float shade=.76+.24*smoothstep(.04,.88,f.y);
        ${panel?'vec2 tile=fract(vMapUv);frame*=step(.025,tile.x)*step(tile.x,.973)*step(.14,tile.y)*step(tile.y,.92);':''}
        totalEmissiveRadiance=mix(totalEmissiveRadiance,col*power*lit*frame*shade,campusNightLevel);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.43+vec3(.008,.014,.025),campusNightLevel);
      }`);
  };material.customProgramCacheKey=()=>key+'night-'+style;material.needsUpdate=true;
}

export function nightScenery(scene){
  let rng=8753;const rnd=()=>((rng=Math.imul(1664525,rng)+1013904223>>>0)/4294967296);
  const positions=[],sizes=[],phases=[];
  for(let i=0;i<2700;i++){
    const a=rnd()*Math.PI*2,h=.04+.96*rnd(),k=Math.sqrt(1-h*h);
    positions.push(1700*k*Math.cos(a),1700*h,1700*k*Math.sin(a));sizes.push(.8+1.2*rnd()**3);phases.push(rnd()*6.28);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('diameter',new T.Float32BufferAttribute(sizes,1));g.setAttribute('phase',new T.Float32BufferAttribute(phases,1));
  const stars=new T.Points(g,new T.ShaderMaterial({uniforms:{clock:{value:0}},transparent:true,depthWrite:false,depthTest:true,
    vertexShader:'attribute float diameter,phase;uniform float clock;varying float lum;void main(){lum=(.64+.13*sin(clock*.48+phase))*smoothstep(60.,520.,position.y);gl_PointSize=diameter;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying float lum;void main(){float a=1.-smoothstep(.08,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(.63,.76,1.,lum*a);}' }));
  stars.name='薄暮星空';stars.frustumCulled=false;stars.renderOrder=-9998;stars.userData.runtimeOnly=true;scene.add(stars);
  const routes=roadData.streets.filter(r=>['镜湖路','滨江大道','月湖路','教学东环'].includes(r.name)).map(r=>new T.CurvePath());
  const lines=roadData.streets.filter(r=>['镜湖路','滨江大道','月湖路','教学东环'].includes(r.name));
  routes.forEach((route,i)=>{const pts=lines[i].points;for(let j=1;j<pts.length;j++)route.add(new T.LineCurve3(new T.Vector3(pts[j-1][0],.72,pts[j-1][1]),new T.Vector3(pts[j][0],.72,pts[j][1])));});
  const lights=new T.InstancedMesh(new T.SphereGeometry(1,7,4),new T.MeshBasicMaterial({color:0xffffff}),routes.length*4);
  for(let i=0;i<lights.count;i++)lights.setColorAt(i,i%4<2?new T.Color(2.,1.72,1.28):new T.Color(1.8,.10,.04));
  lights.frustumCulled=false;lights.userData.runtimeOnly=true;scene.add(lights);
  const o=new T.Object3D();
  return (theme,camera,time)=>{
    stars.visible=lights.visible=theme==='night';if(!stars.visible)return;
    stars.position.copy(camera.position);stars.material.uniforms.clock.value=time;
    routes.forEach((route,i)=>{const t=(time*3/route.getLength()+i*.17)%1,p=route.getPointAt(t),d=route.getTangentAt(t);
      for(let j=0;j<4;j++){const side=(j%2?1:-1)*.69+2.1,along=j<2?1.5:-1.6;
        o.position.set(p.x+d.x*along+d.z*side,.72,p.z+d.z*along-d.x*side);o.rotation.y=Math.atan2(d.x,d.z);o.scale.set(.16,.11,j<2?.58:.80);o.updateMatrix();lights.setMatrixAt(i*4+j,o.matrix);}
    });lights.instanceMatrix.needsUpdate=true;
  };
}

// Reduce reflected ambient light on solids while keeping emissive sources independent.
export function nightFill(scene,level){
  scene.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of [].concat(o.material||[])){
      if(!m.isMeshStandardMaterial||m.userData.nightFill)continue;
      m.userData.nightFill=true;const before=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
      m.onBeforeCompile=(s,r)=>{
        before(s,r);s.uniforms.blueHour=level;
        s.fragmentShader='uniform float blueHour;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
           'outgoingLight=totalEmissiveRadiance+(outgoingLight-totalEmissiveRadiance)*mix(vec3(1.),vec3(.12,.19,.32),blueHour);\n#include <opaque_fragment>');
      };m.customProgramCacheKey=()=>key+'blue-hour';m.needsUpdate=true;
    }
  });
}
