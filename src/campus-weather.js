import * as T from 'three';

// Time of day owns the base illumination. Weather contributes a continuous multiplier.
const presets={
  clear:['晴朗',0,0,0,0,0,0,0,1,1],
  drizzle:['江南细雨',.5,.76,0,0,.77,.20,0,.36,.94],
  storm:['雷阵雨',1,1,0,0,1,.35,1,.14,.66],
  mist:['江南薄雾',0,.12,0,0,.34,1,0,.65,1.03],
  snow:['冬日飘雪',0,0,1,0,.78,.27,0,.62,1.12],
  petals:['春季落樱',0,0,0,1,.08,.05,0,.94,1.05]
};
const noise=`
float wxHash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
 q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);
}
float wxNoise(vec2 p){
 vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
 return mix(mix(wxHash(i),wxHash(i+vec2(1,0)),a.x),mix(wxHash(i+vec2(0,1)),wxHash(i+1.),a.x),a.y);
}
`;
const header=`uniform float uWeatherTime,uCloud,uRain,uSnow,uWetness,uMist,uStorm,uNight,uFlash,uPetals;`;
const surface=`
if(uSnow+uWetness>.001){
 float cover=smoothstep(.42,.86,wxPoint.w);
 vec2 wp=wxPoint.xz;
 if(cover>.001){
   if(uSnow>.001){
     float grain=wxHash(floor(wp*34.));
     float blanket=.96+.04*grain-.09*wxNoise(wp*.63);
     vec3 snowLight=mix(vec3(.83,.91,1.03),vec3(.087,.126,.20),uNight);
     float shade=clamp(dot(outgoingLight,vec3(.52,.83,.25)),0.,.75);
     outgoingLight=mix(outgoingLight,snowLight*(.79+shade*.46)*blanket,uSnow*cover*.96);
   }
   if(uWetness>.001){
     float damp=uWetness*cover*(1.-smoothstep(.006,.045,diffuseColor.g-diffuseColor.r)*.86);
     outgoingLight*=1.-.37*damp;
     if(length(cameraPosition-wxPoint.xyz)<370.){
       vec3 sight=normalize(cameraPosition-wxPoint.xyz);
       float tex=wxNoise(wp*.34)+.32*wxNoise(wp*1.4);
       float puddle=smoothstep(.74,.92,tex)*damp;
       float glint=pow(1.-abs(sight.y),3.);
       vec3 reflectedSky=mix(vec3(.43,.54,.64),vec3(.037,.061,.11),uNight);
       outgoingLight=mix(outgoingLight,reflectedSky,damp*(.075+.33*glint)+puddle*.32);
       if(wxPoint.y<5.&&uNight>.01){
          float streak=wxNoise(wp*vec2(.65,.38)+.07*wxNoise(wp*6.));
          float highlight=smoothstep(.56,.93,streak)*(.45+.55*wxHash(floor(wp*vec2(7.,28.))));
          outgoingLight+=mix(vec3(.035,.075,.15),vec3(.068,.046,.032),smoothstep(.32,.63,tex))*highlight*damp*uNight*(.32+puddle+glint);
       }
       if(uStorm>.001&&wxPoint.y<4.){
          float splash=wxHash(floor(wp*7.)+floor(uWeatherTime*13.));
          outgoingLight+=vec3(.35,.45,.56)*smoothstep(.982,1.,splash)*uStorm;
       }
     }
   }
 }
}
`;
function coatSurfaces(uniforms,flora){
 const seen=new WeakSet();
 return function coat(root){
  root.traverse(o=>{
   if(!o.isMesh||!o.material)return;
   for(const mat of [].concat(o.material)){
    if(seen.has(mat)||mat.isShaderMaterial||mat.transparent&&!mat.alphaTest)continue;
    if(!(mat.isMeshStandardMaterial||mat.isMeshLambertMaterial||mat.isMeshPhongMaterial||mat===flora))continue;
    seen.add(mat);
    const leaf=mat===flora||mat.name.includes('树冠')||mat.customProgramCacheKey().includes('foliage');
    const before=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-wx4-'+leaf;
    mat.onBeforeCompile=(s,r)=>{
      before(s,r);Object.assign(s.uniforms,uniforms);
      s.vertexShader='varying vec4 wxPoint;\n'+s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        wxPoint.xyz=cameraPosition+(mvPosition.xyz*mat3(viewMatrix));
        wxPoint.w=${leaf?'smoothstep(.13,.83,uv.y)': 'normalize(transformedNormal*mat3(viewMatrix)).y'};
      `);
      if(!leaf&&mat.side===T.DoubleSide)s.vertexShader=s.vertexShader.replace('wxPoint.w=normalize(transformedNormal*mat3(viewMatrix)).y;', 'wxPoint.w=abs(normalize(transformedNormal*mat3(viewMatrix)).y);');
      if(mat===flora)s.vertexShader=s.vertexShader.replace('gl_Position=projectionMatrix*mvPosition;', 'wxPoint=vec4(cameraPosition+mvPosition.xyz*mat3(viewMatrix),smoothstep(.21,.87,position.y));gl_Position=projectionMatrix*mvPosition;');
      s.fragmentShader=header+noise+'varying vec4 wxPoint;\n'+s.fragmentShader
       .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.16,uWetness*smoothstep(.42,.86,wxPoint.w));`)
       .replace('#include <opaque_fragment>',`{
          ${leaf?'':mat.name.includes('分区幕墙')?'if(abs(tileType-23.)>.1){':''}
          ${leaf?surface.replace('if(uWetness>.001)','if(false)').replace('uSnow*cover*.96','uSnow*cover*.75'):surface}
          ${!leaf&&mat.name.includes('分区幕墙')?'}':''}
        }
        #include <opaque_fragment>`)
       .replace('#include <fog_fragment>',`#include <fog_fragment>
         #ifdef USE_FOG
         if(uMist>.001){
           float dist=length(cameraPosition-wxPoint.xyz);
           float veil=exp(-max(0.,.32*cameraPosition.y+.68*wxPoint.y)/142.);
           float depth=dist*.00155*uMist*veil*(.68+.52*wxNoise(wxPoint.xz*.009+uWeatherTime*.008));
           gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-depth));
         }
         #endif`);
    };
    mat.needsUpdate=true;
   }
  });
 };
}

function atmosphere(dome,glass,u){
 const m=dome.material;Object.assign(m.uniforms,u);
 m.fragmentShader=header+noise+'uniform vec3 uFlashDir;\n'+m.fragmentShader.replace('gl_FragColor=vec4(col,1.);',`
   if(uCloud>.001){
     vec2 q=dir.xz/(.18+h)*1.74+uWeatherTime*vec2(.014,-.004);
     float cloud=.56*wxNoise(q)+.26*wxNoise(q*2.41)+.12*wxNoise(q*6.3)+.06*wxNoise(q*14.);
     vec3 bank=mix(vec3(.68,.737,.806),vec3(.15,.21,.29),uStorm);
     bank*=mix(1.16,.53,smoothstep(.0,.47,h))*(.54+.90*cloud);
     bank=mix(bank,vec3(.021,.031,.065)*(.3+cloud),skyNight);
     bank=mix(bank,bank*vec3(1.41,.84,.67),skyDusk);
     col=mix(col,bank,uCloud);
     col+=vec3(.55,.73,1.)*uFlash*pow(max(0.,dot(dir,uFlashDir)),9.)*(.26+1.3*cloud);
   }
   col=mix(col,mix(vec3(.96,.91,.83),vec3(.12,.145,.23),skyNight),uMist*(1.-smoothstep(.02,.32,h))*.48);
   col*=mix(vec3(1.),vec3(1.09,1.,.93),uPetals);
   gl_FragColor=vec4(col,1.);`);
 const lake=glass.material;Object.assign(lake.uniforms,u);
 lake.fragmentShader=header+noise+`
 vec3 rainRing(vec2 a,float speed){
   vec2 cell=floor(a);
   float offset=wxHash(cell);
   vec2 o=fract(a)-.5-.24*(vec2(offset,wxHash(cell+12.))-.5);
   float t=fract(uWeatherTime*speed+offset);
   float len=length(o),s=len-t*.38;
   float wavelet=sin(s*87.)*exp(-abs(s)*21.)*(1.-t)*smoothstep(.0,.10,t);
   return vec3(o/max(.003,len),1.)*wavelet;
 }
 `+lake.fragmentShader.replace('vec3 reflected=',`
 vec3 rings=vec3(0.);
 if(uRain>.001){
   float lodFade=1.-smoothstep(.14,.6,length(fwidth(q)));
   rings=(rainRing(q*.78,1.14)+rainRing(q*1.27+7.7,1.54)*.86+uStorm*rainRing(q*1.81-.9,1.92))*uRain*lodFade;
   st+=.016*rings.xy;
 }
 vec3 reflected=`).replace('gl_FragColor=vec4(water,1.);',`
   water=mix(water,vec3(.23,.30,.34),uCloud*day*.24);
   water+=vec3(.45,.64,.83)*max(0.,rings.z)*.57;
   water+=vec3(.065,.118,.171)*uFlash;
   water=mix(water,vec3(.57,.63,.68),uMist*day*.29);
   gl_FragColor=vec4(water,1.);`);
}


// One instanced strip pass. The world-space wind field stays continuous as the eye moves.
function precipitation(scene,u){
 const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
 g.instanceCount=0;
 const counts=new T.Vector3(),mat=new T.ShaderMaterial({
  uniforms:{...u,wxCounts:{value:counts}},transparent:true,depthWrite:false,
  side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
  vertexShader:header+noise+`
  uniform vec3 wxCounts;
  varying vec2 st;
  varying vec4 flake;
  void main(){
    float id=float(gl_InstanceID),t=uWeatherTime;
    float kind=0.;
    if(id>=wxCounts.x){id-=wxCounts.x;kind=1.;if(id>=wxCounts.y){id-=wxCounts.y;kind=2.;}}
    vec2 j=vec2(id,kind);
    vec3 seed=vec3(wxHash(j+1.),wxHash(j+23.),wxHash(j-7.));
    float k=wxHash(j+46.),a=seed.y*6.283;
    vec3 vel=vec3(6.6+k*2.4,-16.-k*6.,6.);
    vec3 flow=t*vel;
    if(kind>.5){
      flow=vec3((1.32+k)*t+1.36*sin(.86*t+a),-(1.1+k)*t+.4*sin(t+a),.61*t+1.7*cos(t*.6+a));
    }
    const vec3 box=vec3(90.,45.,90.);
    vec3 q=(fract(seed+(flow-cameraPosition)/box+.5)-.5)*box;
    vec3 anchor=q+cameraPosition;
    float depth=length(q);
    float fade=smoothstep(.45,2.6,depth)*(1.-smoothstep(.77,.997,max(max(abs(q.x),abs(q.z))/45.,abs(q.y)/22.5)));
    fade*=smoothstep(-.04,.35,anchor.y);
    vec3 v=mat3(viewMatrix)*q;
    vec2 p=position.xy;st=uv*2.-1.;
    if(kind<.5){
      vec3 fall=mat3(viewMatrix)*normalize(vel);
      vec2 side=normalize(vec2(-fall.y,fall.x)+.00001);
      v+=p.y*fall*(.39+.29*k+.65*uStorm);
      v.xy+=side*p.x*(.011+.00145*depth+.012*uStorm);
      flake=vec4(kind,fade*uRain*(.54+.30*k)*mix(.76,1.,uStorm)*(1.-.37*uNight),k,1.);
    }else if(kind<1.5){
      v.xy+=p*(.052+.124*k*k+.0015*depth);
      flake=vec4(kind,fade*uSnow,k,1.);
    }else{
      float spin=a+t*(1.82+k*2.9),tilt=.5+1.65*sin(t*1.75+a);
      float size=(.14+.135*k+.001*depth);
      vec3 petal=vec3(p.x*cos(tilt),p.y*1.31,p.x*sin(tilt));
      petal.xy=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*petal.xy;
      v+=petal*size;
      float area=min(length(anchor.xz-vec2(165.,-42.)),length(anchor.xz-vec2(12.,-54.)));
      area=min(area,length(anchor.xz-vec2(76.,clamp(anchor.z,160.,420.))));
      float abundance=1.-smoothstep(48.,148.,area);
      flake=vec4(kind,fade*uPetals*(1.-smoothstep(.54+.45*abundance,.6+.46*abundance,seed.x)),k,abs(cos(tilt)));
    }
    gl_Position=projectionMatrix*vec4(v,1.);
  }`,
  fragmentShader:header+`
   varying vec2 st; varying vec4 flake;
   void main(){
     float alpha=flake.y;vec3 col;
     if(flake.x<.5){
       alpha*=(1.-smoothstep(.02,.95,abs(st.x)))*(1.-smoothstep(.25,1.,abs(st.y)));
       col=mix(vec3(.74,.85,.94),vec3(.48,.63,.82),uNight);
     }else if(flake.x<1.5){
       float d=length(st);
       alpha*=1.-smoothstep(.18,.98,d);col=vec3(.93,.97,1.);
     }else{
       vec2 p=st;p.x*=1.12+.38*p.y;p.y+=.34*exp(-abs(p.x)*10.);
       alpha*=1.-smoothstep(.76,.99,length(p));
       col=mix(vec3(1.,.21,.42),vec3(1.,.795,.87),clamp(.6-.38*st.y+.33*flake.z,0.,1.))*(.61+.42*flake.w);
     }
     if(alpha<.007)discard;
     gl_FragColor=vec4(col,alpha);
     #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(g,mat);mesh.name='风雨 · 雪与落樱';mesh.frustumCulled=false;
 mesh.userData.runtimeOnly=true;mesh.renderOrder=9999;mesh.visible=false;mesh.raycast=()=>{};scene.add(mesh);
 return (detail,hidden)=>{
  const scale=detail?2:1;
  const rain=u.uRain.value,storm=u.uStorm.value;
  counts.set(rain>.001?Math.round(2500+2000*storm):0,u.uSnow.value>.001?3000:0,u.uPetals.value>.001?1500:0).multiplyScalar(scale);
  g.instanceCount=counts.x+counts.y+counts.z;mesh.visible=!hidden&&g.instanceCount>0;
  return g.instanceCount;
 };
}

function ambience(){
 let ctx,master,hiss,wind,boom,pink;
 function band(freq,type){
   const node=ctx.createBiquadFilter(),gain=ctx.createGain();
   node.type=type;node.frequency.value=freq;node.Q.value=.42;
   node.connect(gain).connect(master);gain.gain.value=0;
   return {node,gain:gain.gain};
 }
 function init(){
   ctx=new AudioContext();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
   pink=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);
   const data=pink.getChannelData(0);let b0=0,b1=0,b2=0;
   for(let i=0;i<data.length;i++){
     const w=Math.random()*2-1;b0=.99765*b0+w*.099046;b1=.963*b1+w*.2965164;b2=.57*b2+w*1.0526913;
     data[i]=(b0+b1+b2+w*.1848)*.13;
   }
   hiss=band(3400,'highpass');wind=band(395,'lowpass');boom=band(92,'lowpass');
   for(const mix of [hiss,wind,boom]){
     const source=ctx.createBufferSource();source.buffer=pink;source.loop=true;
     source.connect(mix.node);source.start(0,Math.random()*4);
   }
 }
 let on=false;
 return {
  get on(){return on},
  toggle(value){
    if(value&&!ctx)init();
    on=value;
    if(ctx){if(on)ctx.resume();master.gain.setTargetAtTime(on?.86:0,ctx.currentTime,.13);}
  },
  thunder(){
    if(!on)return;
    const at=ctx.currentTime+.6+.9*Math.random(),g=boom.gain;
    g.setValueAtTime(0,at);g.linearRampToValueAtTime(1.5,at+.19);g.exponentialRampToValueAtTime(.001,at+3.8);
  },
  mix(rain,storm,t){
    if(!ctx||!on)return;
    hiss.node.frequency.setTargetAtTime(2750-storm*1580,ctx.currentTime,.12);
    hiss.gain.setTargetAtTime(rain*.81,ctx.currentTime,.14);
    wind.gain.setTargetAtTime(.052+.025*Math.sin(t*.63)+storm*.31+rain*.09,ctx.currentTime,.26);
  }
 };
}


// Reflected street lamps use their actual coordinates and road elevations. No extra camera pass.
function wetLamps(scene,roads,u){
 const lights=[...(scene.userData.walkLights||[]).map(([x,z])=>[x,z,.627]),...roads.userData.roadLamps];
 const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
 g.setAttribute('lightBase',new T.InstancedBufferAttribute(new Float32Array(lights.flat()),3));
 g.instanceCount=lights.length;
 const mat=new T.ShaderMaterial({uniforms:u,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
   vertexShader:`attribute vec3 lightBase;varying vec2 vLamp,vPos;varying float intensity;
     void main(){
       vec3 d=cameraPosition-lightBase; vec2 axis=normalize(d.xz+vec2(.001));
       vec2 across=vec2(axis.y,-axis.x);
       float offset=clamp(length(d.xz)*5./(max(0.,d.y)+5.),1.,9.);
       vLamp=vec2(position.x*2.,position.y*2.);
       vPos=lightBase.xz+across*position.x*3.8+axis*(offset*.55+position.y*(4.+offset));
       intensity=(1.-smoothstep(65.,205.,length(d)))*(.28+.72*offset/9.);
       gl_Position=projectionMatrix*viewMatrix*vec4(vPos.x,lightBase.y,vPos.y,1.);
     }`,
   fragmentShader:header+noise+`varying vec2 vLamp,vPos;varying float intensity;
    void main(){
      float flutter=wxNoise(vPos*vec2(1.5,15.));
      float streak=exp(-5.*abs(vLamp.x+.18*(flutter-.5)))*(1.-smoothstep(.04,1.,abs(vLamp.y)));
      gl_FragColor=vec4(vec3(1.,.58,.235),intensity*streak*uWetness*uNight*(.21+.84*flutter));
      #include <colorspace_fragment>
    }`});
 const obj=new T.Mesh(g,mat);obj.visible=false;obj.userData.runtimeOnly=true;
 obj.name='湿地 · 路灯反光';obj.frustumCulled=false;obj.raycast=()=>{};scene.add(obj);
 return visible=>{obj.visible=visible&&roads.visible&&u.uNight.value>.01&&u.uWetness.value>.01;};
}

export function campusWeather({scene,camera,dome,glass,sky,sun,fill,roads,flora}){
 const keys=['uRain','uWetness','uSnow','uPetals','uCloud','uMist','uStorm','sunScale','skyScale'];
 const u={uNight:{value:0},uFlash:{value:0},uWeatherTime:{value:0},uFlashDir:{value:new T.Vector3()}};
 keys.forEach((k,i)=>u[k]={value:presets.clear[i+1]});
 const lamps=wetLamps(scene,roads,u),audio=ambience(),particles=precipitation(scene,u);
 const coat=coatSurfaces(u,flora);coat(scene);atmosphere(dome,glass,u);
 const $=s=>document.querySelector(s),button=$('#wx-button'),menu=$('#wx-menu'),sound=$('#wx-sound');
 let id='clear',base,from=presets.clear.slice(1),start=-10,t=0,lastSound=-1,bolt=-50,next=Infinity,flashes=0,count=0;
 const air=new T.Color(),ice=new T.Color(0xd6e5fc),lightning=new T.Color(0xc5eaff),warm=new T.Color(0xffdbbb);
 const tint={day:new T.Color(0xc6d3dc),dusk:new T.Color(0xe5baa7),night:new T.Color(0x243247)};
 const fogWhite={day:new T.Color(0xe0e6e6),dusk:new T.Color(0xf4cfb6),night:new T.Color(0x41516a)};
 const now=()=>performance.now()*.001;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function setBase(mode){
   base={mode,sun:sun.intensity,fill:fill.intensity,sky:sky.intensity,color:sun.color.clone(),air:scene.fog.color.clone(),env:scene.environmentIntensity};
   u.uNight.value=mode==='night'?1:mode==='dusk'?.34:0;
 }
 function menuOpen(open){menu.hidden=!open;button.setAttribute('aria-expanded',String(open));}
 function choose(key){
   if(!presets[key])return;
   menuOpen(false);if(id===key)return;
   from=keys.map(k=>u[k].value);start=now();id=key;
   next=id==='storm'?start+8+Math.random()*10:Infinity;
   button.dataset.weather=id;button.textContent=presets[id][0]+' ▾';
   for(const b of menu.querySelectorAll('[data-wx]'))b.setAttribute('aria-checked',String(b.dataset.wx===id));
 }
 button.onclick=()=>menuOpen(menu.hidden);
 menu.querySelectorAll('[data-wx]').forEach(b=>b.onclick=()=>{choose(b.dataset.wx);button.focus({preventScroll:true});button.blur()});
 sound.onchange=()=>{try{audio.toggle(sound.checked)}catch(e){sound.checked=false;sound.disabled=true;sound.title='当前浏览器无法使用音频'}};
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#wx'))menuOpen(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')menuOpen(false)});
 function update(detail,hide){
   t=now();const fade=T.MathUtils.smoothstep(t-start,0,1.5);
   for(let i=0;i<keys.length;i++)u[keys[i]].value=T.MathUtils.lerp(from[i],presets[id][i+1],fade);
   if(t>=next){
     camera.getWorldDirection(u.uFlashDir.value);const dir=u.uFlashDir.value;
     dir.y=.18+Math.random()*.19;dir.normalize().applyAxisAngle(T.Object3D.DEFAULT_UP,(Math.random()-.5)*.84);
     next=t+8+10*Math.random();bolt=t;flashes++;audio.thunder();
   }
   const flash=u.uFlash.value=Math.exp((bolt-t)*5)*u.uStorm.value*(reduce.matches?.14:.62);
   u.uWeatherTime.value=t;
   const mist=u.uMist.value,cloud=u.uCloud.value,storm=u.uStorm.value;
   const sc=u.skyScale.value,mode=base.mode;
   scene.fog.density*=1+.53*cloud+mist*.55;
   air.copy(base.air).lerp(tint[mode],cloud).lerp(fogWhite[mode],mist).multiplyScalar(1-.35*storm+flash*.22);
   scene.fog.color.copy(air);dome.material.uniforms.cityHorizon.value.copy(air).convertLinearToSRGB();
   sun.intensity=base.sun*u.sunScale.value+flash*.64;
   sky.intensity=base.sky*sc+flash*.38;fill.intensity=base.fill*sc;
   scene.environmentIntensity=base.env*sc;
   sun.color.copy(base.color).lerp(ice,cloud*.72).lerp(warm,u.uPetals.value*.75).lerp(lightning,flash);
   count=particles(detail,hide);lamps(!hide&&camera.position.y<170);
   if(t-lastSound>.075){audio.mix(u.uRain.value,storm,t);lastSound=t}
 }
 return {coat,update,setBase,choose,get transition(){return t-start<1.5},get active(){return id!=='clear'||t-start<1.5},get state(){return {id,mode:base.mode,transition:t-start<1.5,particles:count,draws:count?1:0,sound:audio.on,flashes,next:next-t,wet:u.uWetness.value,rain:u.uRain.value,snow:u.uSnow.value,mist:u.uMist.value,petals:u.uPetals.value}}};
}

