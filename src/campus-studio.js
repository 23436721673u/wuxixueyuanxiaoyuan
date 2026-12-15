import {campusWeather} from './campus-weather.js';
import {setupScreen,screenSpace,canvasPoint,setupPad} from './campus-touch.js';
import {highlight,neighborhood,districtHit,urbanBuilding,cityLabels} from './place-selection.js';
import {campusGround,createPanorama,lawnDetail,finishSurface} from './daylight.js';
import {infillGardens} from './district.js';
import {xidong} from './xidong.js';
import {opening} from './overture.js';
import roadNetwork from '../data/campus-roads.json';
import {nightPipeline,nightScenery,roomLights,nightFill,roomClock} from './campus-night.js';
import {collisionWorld} from './campus-collision.js';
import {gates} from './campus-streets.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {installSunShadows} from '../vendor/city-sandbox/src/sun-shadows.js';
import {createSky} from '../vendor/city-sandbox/src/sky.js';
import {plantCampus} from './campus-planting.js';
import {facadeFiltering} from '../vendor/city-sandbox/src/architectural-surface.js';
import {addLandscape,planPoint} from './campus-landscape.js';
import {surfaceDetail,lightPools,campusSky} from './campus-atmosphere.js';
import {buildingViewer} from './building-viewer.js';
import {clipModel} from './model-geometry.js';

const widerViews=[
  ...neighborhood.filter(p=>p.id!=='station').map(p=>[p.id,p.name,[p.x,p.h*.42,-p.n],p.radius||205,p.theta??.45,p.phi??1.07,p.desc]),
  ['xidong','锡东全景鸟瞰（3.2km）',[28,14,344],4240,-.039,.762,'锡山大道以南是田园，校园东北是高铁与九里河，西北是无锡东站。'],
  ['station','西北 · 无锡东站与商务区',[-1050,37,-1480],870,.63,1.334,'沿京沪高铁向西北看，白色站房与锡东商务区分列站前。'],
  ['rail','京沪高铁与九里河',[-267,13,-876],215,.11,1.351,'八辆编组列车往返于高架上。桥下可见九里河与蓝色滨河步道。'],
  ['northwest','西北 · 高铁与商务区',[-901,54,-1029],1030,.60,1.18,'红豆财富广场与锡东创融大厦。'],
  ['runxi','山河路 × 润锡中路',[-1355,2,103],94,.64,1.065,'西北为映月华府，西南为融创东方御园，东南侧为协和学校。道路灯控为演示配时。'],
  ['westmap','西侧 · 道路俯视',[-563,12,18],1015,.04,.24,'山河路、新韵北路和东翔路。'],
  ['northrim','正北 · 文瑞路至大成路',[100,21,-1285],1100,.11,.75,'锡东高中与天一实验学校、碧桂园。'],
  ['westcity','西门 · 住宅与校园',[-363,32,-68],402,1.58,1.145,'新韵北路两侧的住宅与校园。部分轮廓依据卫星图补绘，层高为估算。']
];
const regionIds=new Set(widerViews.map(v=>v[0]));
const views=[
  ...Object.entries(gates).map(([id,[x,z]])=>[id,{westgate:'西门',northgate:'北门',eastgate:'东入口'}[id],[x,3.0,z],id==='westgate'?48:40,id==='westgate'?-1.36:id==='northgate'?-2.4:1.32,1.44,id==='westgate'?'浅米石材三跨门楼、九宫格开孔与金色校名参照西门实拍。':'入口位置按卫星影像推定，岗亭和构造为示意复原。']),
  ['central','明湖与教学区',[30,13,-31],235,1.17,1.361,'从明湖看向两侧教学楼。'],
  ['all','校园鸟瞰',[46,0,98],1290,-.19,.845,'沿南北中轴俯瞰教学、生活与体育片区。'],
  ...widerViews,
  ['westlink','九里东韵与校园西门',[-450,16,129],618,1.12,.81,'新韵北路沿街商区、住宅和无锡学院西门。'],
  ['terrace','西看台 · 钢结构',[392,7.5,25],106,.38,1.397,'落地钢柱支承弧形罩棚，北侧广场与体育馆相邻。'],
  ['island','明湖 · 天鹅小屋',[81,2.6,41],36,1.16,1.28,'临水木屋与卵石浅滩，按明湖参考照片重建。'],
  ['axis','南门中轴',[75.9,8,241],147,.21,1.441,'穿过中央草坪，滨江大礼堂、明湖与北岸教学楼依次展开。'],
  ['gate','南大门',[75.9,3,410.7],63,.09,1.456,'花岗岩校名墙、门卫室与门前铺装标记校园南入口。'],
  ['hall','滨江大礼堂',[76,10,219],99,.23,1.484,'四坡主屋面南端伸出玻璃山墙，两侧为橙色遮阳板。门前石牌依 38 号历史照片重建，题字反映当时景象。'],
  ['lake','明湖全景',[64,7,-45],134,1.40,1.40,'湖畔木廊与亲水平台环绕明湖，生态岛上设天鹅小屋。'],
  ['library','图书馆',null,162,1.17,1.435,'明湖西岸的圆形图书馆，48 号资料记载总面积约 2.73 万平方米。卫星影像确定了环形屋面与中央穹顶，径向肋和压条由 Blender 独立建模。'],
  ['admin','行政楼',null,119,.32,1.15,'对称入口、石材台阶和柱廊组织南侧行政空间。'],
  ['west','西教学楼群',null,174,.59,1.05,'思源、思泉、思贤、思齐四楼围合庭院，窗带沿各栋真实轮廓展开。'],
  ['east','东教学楼群',null,170,-.55,1.05,'尚美、尚诚、尚真、尚善楼沿中轴东侧分布。'],
  ['north','湖北教学楼群',null,191,.45,1.06,'勤学、笃学与敏学楼在湖北岸形成连续的教学组团。'],
  ['activity','学生活动中心',null,105,.55,1.13,'弧形体量面向明湖西南岸，连接活动场地与步行路线。'],
  ['stadium','主体育场',[388,6,15],237,.61,1.05,'环形分道线、足球场、看台罩棚与北侧球场构成东部运动区。'],
  ['homes','宿舍区',null,172,-.52,1.06,'宿舍按组团设置阳台和外机，食堂入口与教学建筑采用不同处理。'],
  ['innovation','科教与协同创新组团',null,215,.65,1.18,'科教中心、协同创新中心与智能制造实训附楼。分栋功能和立面为参考重建。'],
  ['canteen','梅园餐厅',null,96,.56,1.25,'三层餐厅，白色面砖、玻璃入口与红字招牌依据 47 号实拍。'],
  ['science','科创楼与运动馆',null,162,.40,1.08,'西南片区的科创楼、运动馆与西侧田径场相邻。']
];
const anchors={library:'图书馆',innovation:'协同创新中心',canteen:'梅园餐厅',admin:'行政楼',west:'思源楼',east:'尚美楼',north:'笃学楼',activity:'大学生活动中心',homes:'李园壹号',science:'科创楼'};
const $=s=>document.querySelector(s);
const V=(x,y,z)=>new T.Vector3(x,y,z);
function makeOverlay(buildings){
  const pts=[];
  for(const b of buildings)for(let i=0;i<b.pts.length;i++){
    for(const p of [b.pts[i],b.pts[(i+1)%b.pts.length]])pts.push(p[0],.72,-p[1]);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  return new T.LineSegments(geo,new T.LineBasicMaterial({color:0xfaad56,depthTest:false,transparent:true,opacity:.9}));
}
async function loadModel(id){
  const encoded=document.getElementById('model-'+id).textContent;
  const data=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const bytes=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const gltf=await new GLTFLoader().parseAsync(bytes,'');clipModel(gltf.scene,id);return gltf.scene;
}
let preload;
export function boot(boundary,lake){setupScreen();preload=opening(boundary,lake);}
export function install({boundary,scene,camera,controls,renderer,sun,fill,buildings,meshes,lake,ground,pick,fit,cancel}){
  const legacyLayers={roads:[],trees:[]};
  scene.children.forEach(o=>{if(o.userData.layer)legacyLayers[o.userData.layer]?.push(o);});
  const groups=addLandscape(scene,buildings,lake);
  const panorama=createPanorama();
  const plantings=scene.userData.campusPlantings;
  infillGardens(plantings,boundary,buildings,lake);
  const clearances=[[75.9,411,0,42],[...gates.westgate,-1.39,23],[...gates.northgate,-2.4,17]];
  for(let i=plantings.length-1;i>=0;i--){
    const {x,z}=plantings[i];
    if(clearances.some(([gx,gz,a,w])=>{
      const u=(x-gx)*Math.cos(a)-(z-gz)*Math.sin(a),v=(x-gx)*Math.sin(a)+(z-gz)*Math.cos(a);
      return Math.abs(u)<w+16&&v>-17&&v<52;
    }))plantings.splice(i,1);
  }
  ground.material.map=campusGround(buildings,lake,plantings);
  lawnDetail(ground.material);
  const terrain=scene.children.find(o=>o.isMesh&&o.geometry.parameters?.width===6000);
  const atlas=new T.TextureLoader().load('data:image/webp;base64,'+$('#species-atlas').textContent);
  atlas.colorSpace=T.SRGBColorSpace;
  // Draw the two broad ground planes behind opaque architecture, before the sky.
  ground.renderOrder=25;terrain.renderOrder=30;
  const district=xidong(scene,terrain,atlas,panorama);
  const nightStrength={value:0},draw=nightPipeline(renderer,scene,camera),animateNight=nightScenery(scene);
  let exportTrees=false;
  const collision=collisionWorld(buildings,[...(scene.userData.campusSolids||[]),...district.solids]);
  const decks=scene.userData.walkSurfaces||[];
  function groundLevel(p){
    let y=Math.max(.52,district.deckHeight(p));
    for(const s of decks){
      const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],t=((p.x-s.a[0])*dx+(p.z-s.a[1])*dz)/(dx*dx+dz*dz||1);
      if(t>=0&&t<=1&&Math.hypot(p.x-s.a[0]-t*dx,p.z-s.a[1]-t*dz)<=s.width/2)y=Math.max(y,s.height+(s.arch||0)*Math.sin(t*Math.PI));
    }return y;
  }

  const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info');
  const handheld=matchMedia('(pointer:coarse)').matches;
  const software=dbg && /swiftshader|llvmpipe|software/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
  let detailed=false;
  const smoothLimit=()=>Math.min(software?.65:handheld?1.45:1,devicePixelRatio,Math.sqrt((software?530000:handheld?630000:1220000)/Math.max(1,innerWidth*innerHeight)));
  let smoothRatio=smoothLimit();
  window.addEventListener('resize',()=>{
    smoothRatio=smoothLimit();
    if(!detailed)renderer.setPixelRatio(smoothRatio);
    dirty=true;
  });
  renderer.setPixelRatio(smoothRatio);
  controls.maxPolarAngle=Math.PI*.985;
  controls.dampingFactor=.14;
  camera.near=.15;camera.updateProjectionMatrix();
  const tiles={};
  for(const tag of document.querySelectorAll('[id^="finish-"]')){
    const type=tag.id.slice(7),img=new Image(),tex=new T.Texture();
    img.onload=()=>{const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
      ctx.drawImage(img,0,0);const pixels=ctx.getImageData(0,0,128,128),a=pixels.data;
      let lum=0;for(let i=0;i<a.length;i+=4)lum+=(a[i]*.3+a[i+1]*.5+a[i+2]*.2);
      lum/=a.length/4;for(let i=0;i<a.length;i+=4)for(let k=0;k<3;k++)a[i+k]=Math.min(255,Math.max(130,215+(a[i+k]-lum)*.43));
      ctx.putImageData(pixels,0,0);tex.image=c;tex.needsUpdate=true;};
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;img.src='data:image/jpeg;base64,'+tag.textContent;tiles[type]=tex;
  }
  const finishFor=b=>b.cat==='dorm'?'homes':b.cat==='teach'?(b.c[1]>110?'north':b.c[0]>76?'east':'west'):
    b.name==='图书馆'?'library':b.name==='行政楼'?'admin':b.name.includes('活动')?'activity':b.cat==='sport'?'stadium':b.name.includes('大礼堂')?'hall':'science';
  for(const [i,b] of buildings.entries()){
    const mesh=meshes[i],tex=tiles[finishFor(b)];mesh.material=mesh.material.clone();mesh.userData.ownMat=true;
    mesh.material.color.set(mesh.userData.color||'#ece6d9');mesh.material.map=tex;mesh.material.bumpMap=tex;mesh.material.bumpScale=.045;mesh.material.roughness=.73;
    const g=mesh.geometry,uv=g.attributes.uv,pos=g.attributes.position,norm=g.attributes.normal;
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j);
      uv.setXY(j,(Math.abs(norm.getX(j))>.58?z:x)/2.6,(Math.abs(norm.getY(j))>.62?z:y)/2.6);
    }
    if(b.i>=710&&b.i<=713){mesh.userData.color='#e2eaee';mesh.material.color.set('#e2eaee');mesh.material.map=null;mesh.material.bumpMap=null;}
    uv.needsUpdate=true;
  }
  const finishAssignments={stone:'gate',glass:'east',fin:'hall',timber:'lake',roof:'stadium'};
  for(const mesh of scene.children){
    const type=finishAssignments[mesh.userData.finish];
    if(!type||!mesh.geometry)continue;
    const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,uv=[];
    for(let j=0;j<p.count;j++)uv.push((Math.abs(n.getX(j))>.58?p.getZ(j):p.getX(j))/2,(Math.abs(n.getY(j))>.62?p.getZ(j):p.getY(j))/2);
    mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));mesh.material.map=tiles[type];mesh.material.bumpMap=tiles[type];mesh.material.bumpScale=.025;
  }
  const skydome=createSky(T,scene);
  const dome=scene.children.find(o=>o.renderOrder===-10000);
  campusSky(dome,panorama);
  const avenueBatches=plantCampus(groups.trees,plantings,atlas);
  for(const mesh of scene.children){
    const mat=mesh.material;if(!mesh.userData.finish||!mat)continue;
    const glassy=['glass','amber','skylight'].includes(mesh.userData.finish);
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 finishPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfinishPos=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 finishPos;\n'+facadeFiltering+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 fuv=vec2(finishPos.x+finishPos.z,finishPos.y);
        float grain=bHash(floor(fuv*14.));
        float relief=1.-smoothstep(.03,.33,length(fwidth(fuv)));
        diffuseColor.rgb*=1.+(grain-.5)*.13*relief;
        ${glassy?`float mull=bBand(fuv.x/1.45,.042,fwidth(fuv.x)/1.45);
        float blind=bBand(fuv.y/.31,.25,fwidth(fuv.y)/.31);
        float room=bHash(floor(fuv/vec2(4.8,3.4)));
        diffuseColor.rgb=mix(diffuseColor.rgb*mix(.69,1.3,room),vec3(.33,.39,.39),mull*.86);
        diffuseColor.rgb+=vec3(.07,.075,.064)*blind*step(.65,room);`:
        `float seam=bBand(fuv.x/1.9,.017,fwidth(fuv.x)/1.9);
        diffuseColor.rgb*=1.-.16*seam;`}
      `);
    };
    mat.customProgramCacheKey=()=>glassy?'campus-glass-finish':'campus-stone-finish';
    if(glassy){mat.envMapIntensity=.74;mat.metalness=.38;}
  }
  for(const m of scene.children){
    const type=m.userData.finish;
    if(type==='pavement'||type==='walk')surfaceDetail(m.material,'paving');
    if(type==='asphalt')surfaceDetail(m.material,'asphalt');
    if(type==='lawn')surfaceDetail(m.material,'lawn');
  }
  surfaceDetail(groups.materials.grass,'lawn');
  surfaceDetail(groups.materials.plaza,'paving');
  let seedIndex=0;
  const handled=new Set();
  scene.traverse(o=>{
    if(!o.isMesh||!o.material||handled.has(o.material))return;
    const m=o.material,kind=o.userData.finish||'';
    if(['glass','amber','northGlass','westGlass','eastGlass'].includes(kind)){
      finishSurface(m,'glass',panorama,nightStrength);
      handled.add(m);roomLights(m,nightStrength,kind==='glass'||kind==='amber'?'dorm':'rooms',seedIndex++%7);
    }else if(m.map&&o.name.includes('窗墙分格')){
      finishSurface(m,'mapped',panorama,nightStrength);
      handled.add(m);roomLights(m,nightStrength,'mapped',seedIndex++%7);
    }
  });
  for(const mesh of scene.children){
    if(mesh.userData.finish==='roof'||mesh.userData.ownerId&&mesh.geometry.type==='ShapeGeometry'){
      finishSurface(mesh.material,'roof',panorama,nightStrength);
    }
  }
  nightFill(scene,nightStrength);
  const pools=lightPools(scene,scene.userData.walkLights||[]);
  const extra=new T.Group();extra.name='独立地标模型';scene.add(extra);
  const outline=makeOverlay(buildings);outline.visible=false;outline.renderOrder=9;scene.add(outline);
  const planGround=ground.material.map,photo=new Image(),photoGround=new T.Texture(photo);
  photoGround.colorSpace=T.SRGBColorSpace;photo.onload=()=>photoGround.needsUpdate=true;
  $('#layer-aerial').onchange=e=>{
    if(e.target.checked&&!photo.src)photo.src='data:image/jpeg;base64,'+$('#aerial-survey').textContent;
    ground.material.map=e.target.checked?photoGround:planGround;ground.material.needsUpdate=true;
  };
  // Use a compact daylight probe instead of rendering an indoor environment at startup.
  const probeCanvas=document.createElement('canvas');
  probeCanvas.width=256;probeCanvas.height=128;
  const probeTexture=new T.CanvasTexture(probeCanvas);
  probeTexture.mapping=T.EquirectangularReflectionMapping;
  probeTexture.colorSpace=T.SRGBColorSpace;
  function updateProbe(){
    probeCanvas.getContext('2d').drawImage(panorama.image,0,0,256,128);
    probeTexture.needsUpdate=true;probeTexture.needsPMREMUpdate=true;
  }
  if(panorama.image?.complete)updateProbe();
  else panorama.onUpdate=()=>{updateProbe();panorama.onUpdate=null;};
  scene.environment=probeTexture;
  const sky=scene.children.find(o=>o.isHemisphereLight);
  const shadow=installSunShadows(T,renderer,scene,sun,{layers:{terrain:groups.terrain,roads:groups.roads,buildings:meshes[0].parent,landmarks:extra,trees:groups.trees}});
  for(const {batch,overview} of avenueBatches){
    batch.receiveShadow=false;
    overview.receiveShadow=false;
  }
  sun.shadow.normalBias=.41;
  sun.shadow.bias=-.000025;
  const initialShadow=software?512:1024;
  sun.shadow.mapSize.set(initialShadow,initialShadow);
  // A single lake surface avoids precision conflicts with the old flat fill.
  const originalWater=scene.children.find(o=>o.isMesh&&o.position.y===.55&&o.geometry.type==='ShapeGeometry');
  if(originalWater)originalWater.visible=false;
  const shape=new T.Shape(lake.map(([x,n])=>new T.Vector2(x,n)));
  const mirrorSize=software?192:handheld?320:448;
  const glass=new Reflector(new T.ShapeGeometry(shape),{textureWidth:mirrorSize,textureHeight:mirrorSize,color:0x295d67,multisample:0,clipBias:.002});
  glass.rotation.x=-Math.PI/2;glass.position.y=.59;scene.add(glass);
  const wave={value:0};glass.material.uniforms.wave=wave;glass.material.uniforms.nightStrength=nightStrength;
  glass.material.uniforms.summerSky={value:panorama};
  glass.material.vertexShader='varying vec3 lakeWorld;\n'+glass.material.vertexShader.replace(
    'vUv = textureMatrix', 'lakeWorld=(modelMatrix*vec4(position,1.)).xyz; vUv = textureMatrix');
  glass.material.fragmentShader=`
    uniform float wave,nightStrength;
    uniform sampler2D tDiffuse,summerSky;
    uniform vec3 color;
    varying vec4 vUv;
    varying vec3 lakeWorld;
    void main(){
      vec3 sight=normalize(cameraPosition-lakeWorld);
      vec2 q=lakeWorld.xz;
      float swell=sin(q.x*1.9+.63*wave+sin(q.y*1.3+sin(q.x*.63)))+.44*cos(q.y*4.2+q.x*.87-wave);
      float ripple=cos(q.y*2.74+wave+1.85*sin(q.x*.75-wave*.2));
      vec2 st=vUv.xy/vUv.w+vec2(.00082*swell,.00163*ripple+.00086*swell);
      vec3 reflected=texture2D(tDiffuse,st).rgb;
      vec3 ray=vec3(-sight.x,sight.y,-sight.z);
      vec2 env=vec2(.1695+atan(ray.z,ray.x)*.159155,.5+asin(clamp(ray.y,0.,1.))*.31831);
      vec3 atmosphere=textureLod(summerSky,env,1.5).rgb;
      float shallow=smoothstep(.18,.54,sight.y);
      float day=1.-nightStrength;
      vec3 skyBlue=atmosphere*vec3(.18,.33,.39);
      vec3 deep=vec3(.008,.076,.079)+skyBlue*.36;
      vec3 tint=mix(color*.53,deep,day);
      vec3 mirror=mix(reflected*vec3(.51,.68,.69),skyBlue,day*(.11+.73*shallow));
      vec3 water=mix(tint,mirror,.69-.30*shallow);
      water+=day*(.011+.0025*swell+.002*ripple)*vec3(.45,.77,1.);
      water+=nightStrength*.14*max(texture2D(tDiffuse,st+vec2(0.,.009)).rgb-.48,0.);
      gl_FragColor=vec4(water,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;
  let reflections=-1000,economy=false;
  const reflect=glass.onBeforeRender.bind(glass);
  const reflectedCamera=new T.Matrix4();let lastTheme='';
  glass.onBeforeRender=(...args)=>{
    const now=performance.now();
    const wait=detailed?100:software?650:camera.position.y>280?1000:economy?520:handheld?310:245;
    if(!dirty&&lastTheme===theme&&now-reflections<wait)return;
    if(!dirty&&lastTheme===theme&&!weather.transition&&reflectedCamera.equals(camera.matrixWorld)&&
      (theme!=='night'||now-reflections<2300))return;
    reflections=now;lastTheme=theme;reflectedCamera.copy(camera.matrixWorld);
    // Road surfaces are below the reflection plane. Omit their entire pass.
    const roads=groups.roads.visible;
    const context=district.root.visible;
    groups.roads.visible=false;
    district.root.visible=false;
    try{reflect(...args);}finally{
      groups.roads.visible=roads;district.root.visible=context;
    }
  };
  let dirty=true,theme='day',flying=false,transition=null,selected='all';
  const settings={buildings:true,vegetation:true};const keys=new Set();
  const spots=views.map(([id,name,target,radius,theta,phi,desc])=>{
    const b=buildings.find(b=>b.name===anchors[id]);return {id,name,target:target||[b?.c[0]||0,7,-(b?.c[1]||0)],radius,theta,phi,desc};
  });
  const picker=$('#landmark-view');picker.replaceChildren(...spots.map(s=>new Option(s.name,s.id)));
  const buildingOptions=document.createElement('optgroup');buildingOptions.label='逐栋查看';
  for(const b of buildings)buildingOptions.append(new Option(b.name||('校园建筑 '+b.i),'building-'+b.i));
  picker.append(buildingOptions);
  let previousPick=null;
  function card(name,desc){
    $('#place-title').textContent=name;
    const pin=neighborhood.find(p=>p.name===name), row=selectedBuilding;
    const point=pin?[pin.x,pin.n]:row?.name===name?row.c:null;
    if(point){
      const [x,n]=point,prev=previousPick;
      const unit=t=>t>0?'+'+Math.round(t):String(Math.round(t));
      desc+='　'+(pin?'地标':'楼体')+'中心 E '+unit(x)+' / N '+unit(n)+' 米。';
      if(prev&&prev.name!==name){
        const d=Math.hypot(x-prev.x,n-prev.n);
        if(d>.5)desc+='与「'+prev.name+'」中心直线相距约 '+Math.round(d)+' 米。';
      }
      previousPick={name,x,n};
    }
    $('#place-description').textContent=desc;$('#place-card').hidden=false;
  }
  const viewer=buildingViewer(scene),isolateButton=$('#isolate-place');
  let selectedBuilding=null,chosenSpot=null;
  const mark=highlight(scene);
  function selectBuilding(building){
    viewer.close();mark(null);chosenSpot=null;selectedBuilding=building;isolateButton.hidden=!building;
    isolateButton.textContent='只看此楼';isolateButton.setAttribute('aria-pressed','false');dirty=true;
  }
  isolateButton.onclick=()=>{
    if(!selectedBuilding)return;
    if(viewer.active){viewer.close();mark(selectedBuilding);}else {mark(null);viewer.open(selectedBuilding.i);}
    isolateButton.textContent=viewer.active?'返回校园':'只看此楼';
    isolateButton.setAttribute('aria-pressed',String(viewer.active));dirty=true;
  };
  addEventListener('keydown',e=>{if(e.key==='Escape'&&viewer.active)isolateButton.click();});
  function inspectBuilding(id){
    const b=buildings.find(row=>row.i===Number(id));if(!b)return;
    focusBuilding(b);document.querySelector('.sheet.show button')?.click();
  }
  function focusBuilding(b){
    selectBuilding(b);closeIntro();cancel();controls.autoRotate=false;
    if(nav==='walk')setMode('fly');
    previousValid=false;
    $('#orbit-place').setAttribute('aria-pressed','false');
    const target=V(b.c[0],Math.max(3,(b.modelHeight||b.floors*3.3)*.48),-b.c[1]);
    const radius=Math.max(...b.pts.map(([x,y])=>Math.hypot(x-b.c[0],y-b.c[1])),(b.modelHeight||b.floors*3.4)*.5);
    const halfFov=camera.fov*Math.PI/360;
    const distance=radius*1.12/Math.sin(Math.min(halfFov,Math.atan(Math.tan(halfFov)*camera.aspect)));
    const angle=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const pos=target.clone().add(V(0,0,0).setFromSphericalCoords(distance,1.22,angle.theta));
    transition={t:0,from:camera.position.clone(),at:controls.target.clone(),pos,target};
    if(!b.urban){selected=finishFor(b);picker.value='building-'+b.i;}
    card(b.name||('校园建筑 '+b.i),description(b));
  }
  function description(b){
    const notes={'体育馆':'资料记载总面积约 2.40 万平方米。大跨屋盖、顶部采光带及入口挑檐按图重建。',
      '大学生活动中心':'明湖南岸低层公共建筑。三层、约 13.5 米为估算，微曲屋面与玻璃门厅依据 51 号参考。',
      '梅园餐厅':'三层，资料记载总面积约 4979 平方米。红字招牌和浅色墙面对照 47 号照片。',
      '桃园餐厅':'桃园四号楼对面的三层餐厅。入口和窗带参照 52 号示意。',
      '李园餐厅':'李园五号楼附近的三层餐厅。入口和窗带参照 52 号示意。',
      '教师公寓（李园二号）':'北部李园教师公寓。白墙、外挑阳台与底层色带参照 52 号。',
      '图书馆':'明湖西岸环形图书馆。48 号资料记载总面积约 27294 平方米、阅览座位 2564 个。'};
    if(b.modelHeight&&!b.urban)return b.floors+' 层 · 模型总高 '+b.modelHeight+' 米。'+(notes[b.name]||b.heightBasis||'');
    return notes[b.name]||b.heightBasis||('校内'+({teach:'教学楼',dorm:'学生宿舍',dining:'餐厅'}[b.cat]||'建筑')+'，约 '+b.floors+' 层。');
  }
  function go(id,instant=false,offset=0){
    const v=spots.find(s=>s.id===id);if(!v)return;
    const anchor=anchors[id]||({hall:"滨江大礼堂",library:"图书馆"})[id];
    selectBuilding(buildings.find(b=>b.name===anchor));
    chosenSpot=v;selected=id;picker.value=id;cancel();controls.autoRotate=false;
    $('#orbit-place').setAttribute('aria-pressed','false');
    if(nav==='walk')setMode('fly');
    document.querySelector('.sheet.show button')?.click();
    const radius=id==='xidong'?v.radius*Math.max(1,1.34/camera.aspect):id==='all'?v.radius*Math.max(1,1.15/camera.aspect):id==='central'?v.radius*Math.max(1,.73/camera.aspect):v.radius*Math.max(1,.78/camera.aspect);
    if(id==='all'||id==='central'||id==='xidong'){
      controls.maxDistance=Math.max(controls.maxDistance,radius*1.12);
      if(camera.far<radius+3600){camera.far=radius+3600;camera.updateProjectionMatrix();}
    }
    const phi=offset&&id==='gate'?1.02:v.phi;
    const target=new T.Vector3(...v.target),pos=target.clone().add(new T.Vector3().setFromSphericalCoords(radius,phi,v.theta+offset));
    previousValid=false;
    if(instant){reflections=-1000;dirty=true;camera.position.copy(pos);controls.target.copy(target);camera.lookAt(target);if(!flying)controls.update();transition=null;}
    else transition={t:0,from:camera.position.clone(),at:controls.target.clone(),pos,target};
    if(id==='all'||id==='central'||id==='xidong')$('#place-card').hidden=true;else card(v.name,v.desc);
  }
  picker.addEventListener('change',()=>{
    closeIntro();
    if(picker.value.startsWith('building-')){document.querySelector('.sheet.show button')?.click();inspectBuilding(picker.value.slice(9));}
    else go(picker.value);
    picker.blur();
  });
  const root=document.documentElement;
  let intro=null,painted=false,introPaintTime=0;
  function closeIntro(){
    intro?.dispose();intro=null;root.classList.remove('opening');
  }
  function playOpening(){
    if(viewer.active)isolateButton.click();
    if(nav!=='fly')setMode('fly');
    closeIntro();releaseKeys();controls.autoRotate=false;
    // Keep the user's current label preference when replaying the intro.
    lighting('day');go('central',true);root.classList.add('opening');
    intro=preload||opening(boundary,lake);preload=null;painted=false;
  }
  $('#replay-opening').onclick=playOpening;
  addEventListener('keydown',e=>{if(e.key==='Escape')closeIntro();});
  function beginWalk(){
    if(nav==='walk')return;
    if(viewer.active){viewer.close();isolateButton.setAttribute('aria-pressed','false');}
    if(camera.position.y>12){
      // Land on the nearest accessible campus lane to the place being viewed.
      const focus=controls.target;let closest=Infinity,landing=null;
      for(const road of [...roadNetwork.streets,...district.streets]){
        if(road.width>=18)continue;
        for(let i=1;i<road.points.length;i++){
          const [ax,az]=road.points[i-1],[bx,bz]=road.points[i],dx=bx-ax,dz=bz-az;
          const t=T.MathUtils.clamp(((focus.x-ax)*dx+(focus.z-az)*dz)/(dx*dx+dz*dz||1),0,1);
          const q=V(ax+dx*t,2.27,az+dz*t),d=(q.x-focus.x)**2+(q.z-focus.z)**2;
          if(d<closest&&!collision.contact(q)){closest=d;landing=q;}
        }
      }
      if(landing){
        const look=focus.clone().sub(landing);look.y=0;
        if(look.lengthSq()<1)look.set(0,0,-1);look.normalize();
        camera.position.copy(landing);controls.target.copy(landing).add(look);camera.lookAt(controls.target);
      }
    }
    setMode('walk');$('#place-card').hidden=true;
  }
  $('#goto-place').onclick=()=>{
    if(selectedBuilding)focusBuilding(selectedBuilding);
    else if(chosenSpot)go(chosenSpot.id);
  };
  $('#close-card').onclick=()=>{manualControl();selectBuilding(null);$('#place-card').hidden=true;};
  $('#orbit-place').onclick=event=>{
    const active=!controls.autoRotate;
    if(active){
      setMode('orbit');
      const b=selectedBuilding;
      if(b)controls.target.set(b.c[0],(b.modelHeight||b.floors*3.4)*.5,-b.c[1]);
      else if(chosenSpot)controls.target.set(...chosenSpot.target);
      camera.lookAt(controls.target);
    }
    controls.autoRotate=active;controls.autoRotateSpeed=.72;
    event.currentTarget.setAttribute('aria-pressed',String(active));
  };
  function manualControl(){
    transition=null;cancel();closeIntro();controls.autoRotate=false;
    $('#orbit-place').setAttribute('aria-pressed','false');
  }
  controls.addEventListener('start',manualControl);
  const probes=new Map();let probesReady=false;
  const accentMaterials=new Set();
  const weather=campusWeather({scene,camera,dome,glass,sky,sun,fill,roads:district.roads,flora:district.flora.material});
  function lighting(next){
    theme=next;const night=theme==='night',dusk=theme==='dusk';
    const apply=window.campusLighting;apply?.(night);
    if(dusk){
      scene.background.set('#dab69a');sky.color.set('#ffd8b4');sky.groundColor.set('#9690a0');sky.intensity=1.18;
      sun.color.set('#ffa876');sun.intensity=1.76;fill.intensity=.45;renderer.toneMappingExposure=1.05;
    }else{sky.color.set(night?'#b7cced':'#f3f8ff');sky.groundColor.set(night?'#50627b':'#a4afa4');
      if(!night){sky.intensity=1.29;sky.color.set('#c5dffc');sky.groundColor.set('#84918e');sun.color.set('#fff2dc');sun.intensity=3.28;fill.intensity=.49;renderer.toneMappingExposure=.91;}}
    accentMaterials.forEach(tuneAccent);pools(theme);
    scene.environmentIntensity=night?.12:dusk?.26:.39;nightStrength.value=night?1:dusk?.30:0;
    if(night){sun.intensity=.29;sun.color.set('#9bb6ea');fill.intensity=.10;sky.intensity=.30;sky.color.set('#a2bbdf');sky.groundColor.set('#25344b');renderer.toneMappingExposure=1.06;}
    district.lighting(theme);
    groups.materials.gatelight.emissive.set(0xffbd66);groups.materials.gatelight.emissiveIntensity=night?2.4:dusk?1.1:.13;
    groups.materials.rose.emissive.set(0xffb372);groups.materials.rose.emissiveIntensity=night?.32:dusk?.12:0;
    groups.materials.booth.emissive.set(0xffb757);groups.materials.booth.emissiveIntensity=night?.54:dusk?.25:0;
    groups.detail.traverse(o=>{if(o.material?.name==='门楣鎏金')o.material.emissiveIntensity=night?1.7:dusk?.87:.38;});
    const asphalt=groups.roads.getObjectByName('road')?.material;
    if(asphalt){asphalt.color.set(night?'#727e92':'#ffffff');asphalt.roughness=night?.60:.91;}
    groups.materials.white.emissive.set(night?'#9aa9bc':'#000000');groups.materials.white.emissiveIntensity=night?.045:0;
    groups.materials.shoreLight.emissive.set('#ffba69');groups.materials.shoreLight.emissiveIntensity=night?2.8:dusk?1:.0;
    groups.materials.grass.color.set(night?'#334b3c':'#769759');

    skydome.setTheme(theme);groups.materials.light.emissive.set(night||dusk?0xffc483:0);groups.materials.light.emissiveIntensity=night?3.4:1;glass.material.uniforms.color.value.set(night?'#263d52':dusk?'#b89e88':'#16525d');
    terrain.material.color.set(night?'#485572':'#f4f7f9');
    scene.fog=new T.FogExp2(night?0x0b1226:dusk?0xd4a688:0xaccada,night?.00061:.00084);
    dome.material.uniforms.cityHorizon.value.copy(scene.fog.color).convertLinearToSRGB();
    const mode=$('#light-cycle');mode.textContent={day:'日景 ▾',dusk:'黄昏 ▾',night:'夜景 ▾'}[theme];mode.dataset.theme=theme;
    document.documentElement.dataset.theme=theme;weather.setBase(theme);dirty=true;refreshGlass();
  }
  $('#light-cycle').onclick=()=>lighting(theme==='day'?'dusk':theme==='dusk'?'night':'day');lighting('day');
  let nav='fly',speedFactor=1,jump=0,vertical=0,rapid=false,lastW=-Infinity;
  const previous=camera.position.clone();let previousValid=false;
  const canvas=renderer.domElement,lock=$('#lock-look');
  const pad=setupPad({canvas,manualControl,jump(){if(nav==='walk'&&jump<=0)vertical=4.15;},refresh:showSpeed});
  const analog=pad.input;
  const sprinting=()=>nav==='fly'&&(analog.boost||rapid||keys.has('ControlLeft')||keys.has('AltLeft')||keys.has('AltRight'));
  function showSpeed(){
    $('#fly-speed').textContent='飞行 '+speedFactor+'×'+(sprinting()?' · 冲刺 3×':'');
  }
  function releaseKeys(){keys.clear();pad.clear();rapid=false;lastW=-Infinity;showSpeed();}
  function setMode(mode,init=false){
    const on=mode!=='orbit';nav=mode;jump=0;vertical=0;
    if(!on&&document.pointerLockElement===canvas)document.exitPointerLock();
    if(!init)manualControl();releaseKeys();
    if(mode==='walk'){
      const dir=camera.getWorldDirection(new T.Vector3());dir.y=0;dir.normalize();
      camera.position.y=groundLevel(camera.position)+1.75;if($('#collision').checked)collision.resolve(camera.position);
      controls.target.copy(camera.position).add(dir);camera.lookAt(controls.target);
    }
    previousValid=false;
    if(!on&&camera.position.distanceTo(controls.target)<3){
      const front=camera.getWorldDirection(new T.Vector3());
      controls.target.copy(camera.position).addScaledVector(front,Math.max(5,Math.min(80,camera.position.y*1.2)));
    }
    flying=on;controls.enabled=!on;
    $('#nav-mode').value=mode;pad.mode(mode);$('#fly-speed').hidden=mode!=='fly';
    $('#move-help').textContent=mode==='fly'?'拖动环视 · WASD 平移 · 空格上升 · Shift 下降 · Ctrl 冲刺 · 滚轮调速':mode==='walk'?'拖动环视 · WASD 行走 · Shift 跑步 · 空格跳跃':'拖动环绕 · 滚轮缩放 · 右键平移';
    canvas.style.touchAction='none';
  }
  function switchMode(mode){
    closeIntro();if(mode==='walk')beginWalk();else setMode(mode);
    if(!viewer.active){selectBuilding(null);$('#place-card').hidden=true;}
  }
  document.querySelector('.studio-controls').addEventListener('change',e=>{if(e.target.matches('input[type=checkbox]'))e.target.blur();});
  $('#nav-mode').onchange=e=>{switchMode(e.target.value);e.target.blur();};
  const directions=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyC','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','AltLeft','AltRight','ControlLeft']);
  addEventListener('keydown',e=>{
    if(e.metaKey||e.target.matches('input:not([type=checkbox]),textarea,select,[contenteditable=true]')||document.querySelector('dialog[open]'))return;
    const mode={Digit1:'fly',Digit2:'walk',Digit3:'orbit'}[e.code];
    if(mode&&!e.ctrlKey&&!e.altKey){if(!e.repeat)switchMode(mode);e.preventDefault();return;}
    if(!directions.has(e.code))return;
    if(e.code==='Space'&&e.target.closest('button')&&e.target.matches(':focus-visible')&&nav!=='fly')return;
    if((e.ctrlKey||e.altKey)&&nav!=='fly')return;
    if(e.code==='Space'&&nav==='walk'){if(jump<=0&&!e.repeat)vertical=4.15;e.preventDefault();return;}
    if(nav!=='fly'&&['KeyC','KeyQ','KeyE','Space','AltLeft','AltRight','ControlLeft'].includes(e.code))return;
    if(!e.repeat){
      manualControl();
      if(e.code==='KeyW'&&nav==='fly'){const now=performance.now();rapid=now-lastW<310;lastW=now;}
    }
    keys.add(e.code);showSpeed();e.preventDefault();
  });
  addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyW')rapid=false;showSpeed();});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  const held=new Map();
  function resetInput(){held.clear();start=null;releaseKeys();}
  addEventListener('blur',resetInput);
  addEventListener('pagehide',resetInput);
  addEventListener('resize',resetInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput();});
  function look(dx,dy,sens){
    manualControl();
    const angle=new T.Spherical().setFromVector3(camera.getWorldDirection(new T.Vector3()));
    angle.theta-=dx*sens;
    angle.phi=T.MathUtils.clamp(angle.phi+dy*sens,.015,Math.PI-.015);
    controls.target.copy(camera.position).add(new T.Vector3().setFromSpherical(angle));
    camera.lookAt(controls.target);
  }
  addEventListener('keydown',event=>{
    if(event.key==='Escape'&&document.pointerLockElement===canvas)document.exitPointerLock();
  });
  lock.parentElement.hidden=!canvas.requestPointerLock;
  lock.onchange=()=>{lock.blur();if(!lock.checked&&document.pointerLockElement===canvas)document.exitPointerLock();};
  document.addEventListener('pointerlockchange',()=>{
    held.clear();start=null;releaseKeys();
    if(document.pointerLockElement===canvas)$('#move-help').textContent='鼠标环视 · Esc 退出锁定';
    else if(flying)$('#move-help').textContent='拖动环视 · WASD 移动 · 点击空白处锁定鼠标';
  });
  document.addEventListener('pointerlockerror',()=>{lock.checked=false;$('#move-help').textContent='当前浏览器未启用鼠标锁定，可用左键或右键拖动';});
  document.addEventListener('mousemove',e=>{if(flying&&document.pointerLockElement===canvas)look(e.movementX,e.movementY,.0022);});
  // Allow an uninterrupted swipe even if the right thumb starts on a label.
  const field=canvas.closest('.app');
  let labelDrag=null;
  field.addEventListener('pointerdown',e=>{
    if(!flying||document.pointerLockElement)return;
    if(e.target!==canvas&&!(screenSpace.mobile&&e.target.closest('.map-label,.city-pin')))return;
    labelDrag=null;
    held.set(e.pointerId,[e.clientX,e.clientY]);e.target.setPointerCapture(e.pointerId);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])field.addEventListener(event,e=>held.delete(e.pointerId));
  field.addEventListener('pointermove',e=>{
    const old=held.get(e.pointerId);if(!flying||!old||document.pointerLockElement)return;
    let dx=e.clientX-old[0],dy=e.clientY-old[1];
    if(screenSpace.turned)[dx,dy]=[dy,-dx];
    if(e.target!==canvas&&labelDrag!==e.target){
      if(Math.hypot(dx,dy)<=5)return;
      labelDrag=e.target;
    }
    if(held.size===1){
      if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<=5)return;
      if(dx||dy)look(dx,dy,e.pointerType==='touch'?.006:.004);
    }else{
      const other=[...held.values()].find(p=>p!==old);
      const span=(x,y)=>Math.hypot(x-other[0],y-other[1]);
      const amount=span(e.clientX,e.clientY)-span(...old);
      const v=camera.getWorldDirection(new T.Vector3()).multiplyScalar(amount*Math.max(6,camera.position.y)/320);
      const next=camera.position.clone().add(v);
      if($('#collision').checked&&!viewer.active)next.copy(collision.move(camera.position,next));
      controls.target.add(next.clone().sub(camera.position));camera.position.copy(next);
    }
    held.set(e.pointerId,[e.clientX,e.clientY]);
  },true);
  canvas.addEventListener('wheel',e=>{
    if(nav!=='fly')return;e.preventDefault();
    speedFactor=T.MathUtils.clamp(speedFactor-Math.sign(e.deltaY),1,10);showSpeed();
  },{passive:false});
  setMode('fly',true);

  $('#layer-city').onchange=e=>{if(viewer.active)isolateButton.click();if(selectedBuilding?.urban)$('#close-card').click();district.city.visible=e.target.checked;district.refreshGround();dirty=true;reflections=-1000;};
  for(const id of ['roads','trees','outline'])document.getElementById('layer-'+id).onchange=e=>{
    const on=e.target.checked;if(id==='outline')outline.visible=on;
    else {groups[id].visible=on;for(const o of legacyLayers[id])o.visible=on;if(id==='trees'){settings.vegetation=on;district.flora.visible=on;district.refreshGround();}
      if(id==='roads')district.roads.visible=on;}
    dirty=true;
  };
  const displayMenu=document.querySelector('.studio-controls details');
  document.addEventListener('pointerdown',event=>{
    if(!displayMenu.contains(event.target))displayMenu.open=false;
  });
  const ray=new T.Raycaster(),mouse=new T.Vector2();let start=null;
  const campusById=new Map(buildings.map(b=>[b.i,b]));
  function chooseBuilding(b){
    manualControl();selectBuilding(b);mark(b);
    card(b.name||'校园建筑 '+b.i,description(b));
  }
  function chooseSpot(v){
    manualControl();selectBuilding(null);chosenSpot=v;card(v.name,v.desc);
  }
  // Keep the campus search's React selection independent from canvas picks.
  const search=$('.search input'),citySearch=document.createElement('div');
  citySearch.className='results neighborhood-results';citySearch.hidden=true;
  document.querySelector('.app').appendChild(citySearch);
  const normalize=value=>value.toLowerCase().replace(/[\s·]/g,'');
  search.placeholder='搜索楼宇、校门、周边地标…';
  const findLocations=()=>{
    const q=normalize(search.value.trim());
    if(!q||buildings.some(b=>normalize(b.name||'').includes(q))){
      citySearch.hidden=true;return;
    }
    const matches=spots.filter(p=>(regionIds.has(p.id)||['gate','westgate','northgate','eastgate'].includes(p.id))&&(normalize(p.name).includes(q)||neighborhood.find(r=>r.id===p.id)?.aliases?.some(a=>normalize(a).includes(q))));
    citySearch.replaceChildren(...matches.slice(0,6).map(v=>{
      const btn=document.createElement('button');btn.className='resrow';btn.textContent=v.name;
      btn.onclick=()=>{
        if(regionIds.has(v.id)&&!district.city.visible)$('#layer-city').click();
        document.querySelector('.search .clear')?.click();citySearch.hidden=true;
        search.blur();go(v.id);
      };return btn;
    }));
    citySearch.hidden=!matches.length;
  };
  search.addEventListener('input',findLocations);
  search.addEventListener('focus',findLocations);
  search.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!citySearch.hidden){e.preventDefault();citySearch.firstElementChild?.click();}
    if(e.key==='Escape')citySearch.hidden=true;
  });
  document.addEventListener('pointerdown',e=>{
    if(!citySearch.contains(e.target)&&e.target!==search)citySearch.hidden=true;
  });

  const updatePins=cityLabels(camera,district.city,pl=>{
    const v=spots.find(s=>s.id===pl.id);
    if(pl.id==='station')chooseStation();
    else if(pl.index!=null){chooseBuilding(urbanBuilding(pl.index));card(pl.name,pl.desc);}
    else chooseSpot(v);
  });
  function chooseStation(){
    const p=district.stationPlan;
    chooseBuilding({i:'station',urban:true,c:[p.x,p.n],pts:p.p,modelHeight:32,floors:3,name:'无锡东站',heightBasis:'京沪高铁车站，翼形屋盖与站前高架按站房轮廓及实拍复原。'});
  }
  document.addEventListener('click',e=>{
    if(labelDrag&&e.target===labelDrag){labelDrag=null;e.stopPropagation();return;}
    const item=e.target.closest('.map-label[data-id]');if(!item)return;
    const b=campusById.get(Number(item.dataset.id));
    if(b){e.stopPropagation();chooseBuilding(b);}
  },true);
  canvas.addEventListener('pointerdown',e=>{start=e.isPrimary&&e.button===0?[e.clientX,e.clientY,e.pointerId]:null;});
  canvas.addEventListener('pointermove',e=>{
    if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)start=null;
  });
  canvas.addEventListener('pointercancel',()=>{start=null;});
  canvas.addEventListener('pointerup',e=>{
    if(viewer.active||e.button!==0||!start||e.pointerId!==start[2]||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;
    start=null;const rect=canvas.getBoundingClientRect(),locked=document.pointerLockElement===canvas;
    const [u,v]=canvasPoint(e,rect);
    mouse.set(locked?0:u*2-1,locked?0:1-v*2);
    ray.setFromCamera(mouse,camera);
    const candidates=meshes.filter(m=>m.visible);
    for(const parent of [extra,groups.detail,district.city]){
      if(parent?.visible)parent.traverseVisible(o=>{
        if(o.isMesh&&(o.userData.plaza||o.userData.parcels||o.userData.ownerId!=null||o.userData.buildingRanges||o.name.startsWith('无锡东站')||parent===extra))candidates.push(o);
      });
    }
    for(const hit of ray.intersectObjects(candidates,false)){
      let obj=hit.object,b=districtHit(hit);
      if(obj.userData.plaza){chooseBuilding(urbanBuilding(neighborhood.find(p=>p.id==='jiuli').index));return;}
      if(obj.name.startsWith('无锡东站')){chooseStation();return;}
      const ranges=obj.userData.buildingRanges;
      if(ranges&&!b){
        const index=obj.geometry.index?.getX(hit.faceIndex*3)??hit.faceIndex*3;
        const id=Object.keys(ranges).find(id=>ranges[id].some(([a,count])=>index>=a&&index<a+count));
        if(id)b=campusById.get(Number(id));
      }
      for(;obj&&!b;obj=obj.parent)b=campusById.get(obj.userData.ownerId??obj.userData.id);
      if(b){chooseBuilding(b);return;}
    }
    for(const v of spots.filter(s=>['gate','northgate','westgate','eastgate','lake','stadium'].includes(s.id))){
      if(ray.ray.distanceToPoint(V(...v.target))<(v.id==='lake'?34:v.id==='stadium'?52:14)){chooseSpot(v);return;}
    }
    if(lock.checked&&flying&&!locked&&e.pointerType==='mouse')canvas.requestPointerLock()?.catch(()=>{lock.checked=false;});
  });

  const loaderState={};
  
  // Capture the actual neighbouring buildings and tree line in the curtain walls.
  // One local probe per landmark and lighting preset, reused throughout navigation.

  function refreshGlass(){
    if(!probesReady||!detailed)return;
    for(const [name,p] of [['hall-v4',[75.9,12,242]],['library-gallery',[2,10,-47]]]){
      const landmark=extra.getObjectByName(name);if(!landmark)continue;
      const id=name+'-'+theme;
      if(!probes.has(id)){
        const rt=new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType});
        const probe=new T.CubeCamera(.75,3400,rt);probe.position.set(...p);probe.updateMatrixWorld();
        const mirror=glass.visible;glass.visible=false;landmark.visible=false;
        try{
          probe.update(renderer,scene);
          const generator=new T.PMREMGenerator(renderer);
          probes.set(id,generator.fromCubemap(rt.texture));generator.dispose();
        }finally{landmark.visible=true;glass.visible=mirror;rt.dispose();}
      }
      landmark.traverse(o=>{if(!o.isMesh)return;
        for(const m of [].concat(o.material))if(m.name.startsWith('Curtain')){
          m.envMap=probes.get(id).texture;m.envMapIntensity=theme==='night'?.65:1.22;
          m.metalness=.69;m.roughness=.17;m.needsUpdate=true;
        }
      });
    }
  }
  $('#render-quality').onchange=e=>{
    detailed=e.target.value==='detail';economy=false;
    renderer.setPixelRatio(detailed?Math.min(devicePixelRatio,1.65):smoothRatio);

    const w=detailed?1024:mirrorSize;glass.getRenderTarget().setSize(w,w);
    const shadowSize=detailed?2048:initialShadow;
    sun.shadow.mapSize.set(shadowSize,shadowSize);sun.shadow.map?.dispose();sun.shadow.map=null;
    dirty=true;reflections=-1000;refreshGlass();e.target.blur();
  };
  function tuneAccent(m){
    if(m.name.includes('穹顶')){m.emissive.set('#ffb25e');m.emissiveIntensity=theme==='night'?1.32:theme==='dusk'?.45:0;return;}
    const strip=m.name==='NightLine';
    m.emissive.set(strip?0xffd2a0:m.name==='Interior'?0xffbe77:0x7395aa);
    m.emissiveIntensity=theme==='day'?0:(theme==='dusk'?.38:1)*(strip?2.6:m.name==='Interior'?1.12:.14);
  }
  async function insert(id,center,size,match,base=.35,rotation=0){
    const model=await loadModel(id),bounds=new T.Box3().setFromObject(model),dimensions=bounds.getSize(new T.Vector3());
    model.scale.set(size[0]/dimensions.x,size[1]/dimensions.y,size[2]/dimensions.z);
    model.position.set(center[0]-(bounds.min.x+bounds.max.x)*.5*model.scale.x,base-bounds.min.y*model.scale.y,center[1]-(bounds.min.z+bounds.max.z)*.5*model.scale.z);
    const seen=new Set();
    model.traverse(o=>{
      if(!o.isMesh)return;
      for(const m of [].concat(o.material)){
        if(seen.has(m))continue;
        seen.add(m);
        const curtain=m.name.startsWith('Curtain')||m.name==='蓝灰玻璃'||m.name==='Interior'&&id==='library-gallery';
        if(m.name==='Copper'||m.name==='CopperSun'){
          m.color.set(m.name==='Copper'?'#c97548':'#da8a50');
          m.roughness=.57;m.metalness=.08;
        }
        if(m.name==='Roof'){m.color.set('#637583');m.metalness=.28;}
        if(curtain)finishSurface(m,'curtain',panorama,nightStrength);
        if(m.name==='Roof')finishSurface(m,'roof',panorama,nightStrength);
        if(m.name==='石灰色檐缘')finishSurface(m,'radial',panorama,nightStrength);
        if(m.name.startsWith('Copper')||m.name==='陶土圆鼓')finishSurface(m,'copper',panorama,nightStrength);
        if(m.name.includes('穹顶')||curtain||m.name==='Interior'||m.name==='NightLine'){
          accentMaterials.add(m);tuneAccent(m);
          if(curtain||m.name==='Interior')roomLights(m,nightStrength,'landmark',id==='hall-v4'?2:5);
        }
      }
    });
    // Build-time LOD indices use the same cropped geometry as the full model.
    nightFill(model,nightStrength);weather.coat(model);
    const tag=document.getElementById('lod-'+id);
    let indices=null,cursor=0;
    if(tag){
      const packed=Uint8Array.fromBase64?Uint8Array.fromBase64(tag.textContent):Uint8Array.from(atob(tag.textContent),c=>c.charCodeAt(0));
      indices=new Uint32Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }
    const distant=model.clone(true);
    distant.traverse(o=>{
      if(!o.isMesh||!indices)return;
      const geo=o.geometry,count=indices[cursor++];
      if(!count||cursor+count>indices.length)throw Error('Invalid LOD indices: '+id);
      const g=new T.BufferGeometry();
      for(const [name,attr] of Object.entries(geo.attributes))g.setAttribute(name,attr);
      g.setIndex(new T.BufferAttribute(indices.subarray(cursor,cursor+count),1));cursor+=count;o.geometry=g;
    });
    if(indices&&cursor!==indices.length)throw Error('Unmatched LOD geometry: '+id);
    const lod=new T.LOD();lod.position.set(center[0],base,center[1]);lod.rotation.y=rotation;
    model.position.sub(lod.position);distant.position.copy(model.position);lod.addLevel(model,0);lod.addLevel(distant,id==='stone'?85:210);
    lod.name=id;lod.userData.ownerId=(match||partOwners.get(id))?.i;extra.add(lod);if(match){const i=buildings.indexOf(match);meshes[i].visible=false;}
    dirty=true;loaderState[id]='ready';
  }
  const hall=buildings.find(b=>b.name==='滨江大礼堂');
  const jobs=[['hall-v4',[hall.c[0],-hall.c[1]],[50,21.23,59],hall],['pavilion',planPoint(387,312),[7,5.8,7],null,1.09]];

  const partOwners=new Map();
  const part=(id,name,offset,size,base,angle=0)=>{
    const b=buildings.find(b=>b.name===name);
    if(b)partOwners.set(id,b);
    if(b&&document.getElementById('model-'+id))jobs.push([id,[b.c[0]+offset[0],-b.c[1]+offset[1]],size,null,base,angle]);
  };
  partOwners.set('hall-monument',hall);
  const library=buildings.find(b=>b.name==='图书馆');
  jobs.push(['library-gallery',[library.c[0],-library.c[1]],[86,27.75,80],library,.25]);
  jobs.push(['hall-monument',[75.9,246.8],[7.4,2.55,1.75],null,.49]);
  jobs.push(['minghu-swan',planPoint(334,295),[4.3,2.7,2.1],null,.60,.42]);
  part('library-precision','图书馆',[0,0],[85.5,18.0,79.5],19.0);
  part('library-annex','图书馆',[50,-56],[24,9.12,24],.45);
  part('admin-entry','行政楼',[0,21],[19,7.8,9],.25);
  part('west-link','思贤楼',[28,0],[14.6,5.8,5],.22);
  part('east-entry','尚美楼',[0,25],[13.2,5.6,5.4],.25);
  part('north-screen','勤学楼',[3,22],[20,4.4,4.6],.28);
  part('activity-deck','大学生活动中心',[22,-5],[16,.98,9],.45);
  if(document.getElementById('model-arena-roof'))jobs.push(['arena-roof',planPoint(526,303),[12.4,7.6,64],null,.2]);
  part('science-entry','科创楼',[0,19],[16,9,7],.28);
  const sport=buildings.find(b=>b.name==='体育馆');
  if(sport&&$('#model-gym-precision'))jobs.push(['gym-precision',[sport.c[0],-sport.c[1]],[76,16.15,53],sport]);
  const ready=(async()=>{
    // Keep two decodes in flight without retaining all decompressed buffers at once.
    let nextJob=0;
    async function worker(){
      while(nextJob<jobs.length){
        const [id,...args]=jobs[nextJob++];
        try{await insert(id,...args);}
        catch(e){loaderState[id]=String(e);console.error('Model load:',id,e);}
      }
    }
    await Promise.all([worker(),worker(),district.ready]);
    probesReady=true;
    if(viewer.active)viewer.open(selectedBuilding.i);
    refreshGlass();
  })();
  window.campusInspection={weather,get frames(){return paintedFrames},buildings,district,render:()=>draw(theme,0,detailed),prepareExport(){exportTrees=true;closeIntro();lighting('day');go('all',true);controls.autoRotate=false;},navigation:{setMode,collision,get mode(){return nav;},get speed(){return speedFactor;}},ready,models:loaderState,views:spots,go(...args){closeIntro();go(...args);},lighting,renderer,camera,controls,scene};
  // Keep detail mode at its requested resolution. Use
  // sustained frame pressure, not a single shader compile, to change scale.
  const rayProbe=new T.Vector3();
  let paintedFrames=0;
  let first=true,lastFrame=0,sampleTime=0,sampleCount=0,late=0,stable=0,hold=0;
  const lastEye=new T.Vector3(Infinity,0,0),lastFacing=new T.Quaternion();
  let lastPaint=0,lastMotion=0,wasIdle=false;
  function shouldPaint(now){
    const changed=dirty||transition||keys.size||analog.x||analog.forward||analog.lift||exportTrees||renderer.shadowMap.needsUpdate||
      camera.position.distanceToSquared(lastEye)>1e-8||1-Math.abs(camera.quaternion.dot(lastFacing))>1e-10;
    if(changed)lastMotion=now;
    const idle=now-lastMotion>340;
    if(idle&&!wasIdle&&!detailed&&renderer.getPixelRatio()<smoothRatio){
      // Restore crisp static views while leaving the moving image adaptive.
      renderer.setPixelRatio(smoothRatio);
      hold=now+350;
    }
    wasIdle=idle;
    if(idle&&now-lastPaint<(weather.active?(handheld?32:22):(handheld?42:30)))return false;
    lastPaint=now;lastEye.copy(camera.position);lastFacing.copy(camera.quaternion);
    return true;
  }
  function adaptResolution(){
    const now=performance.now(),elapsed=now-lastFrame;lastFrame=now;
    if(!probesReady||detailed||document.hidden||wasIdle||elapsed>1600||elapsed<=0){
      sampleCount=sampleTime=late=stable=0;return;
    }
    if(now<hold)return;
    sampleTime+=Math.min(80,elapsed);sampleCount++;if(elapsed>31)late++;
    if(sampleTime<650)return;
    const average=sampleTime/sampleCount,ratio=renderer.getPixelRatio();
    if(average>36||late>sampleCount*.38)economy=true;
    else if(average<20&&late<=1&&stable>=3)economy=false;
    const floor=smoothRatio*(software?.72:economy?.65:handheld?.72:.76);
    let next=ratio;
    if(average>24||late>sampleCount*.16){
      stable=0;next=Math.max(floor,ratio*(average>30?.8:.9));
    }else if(average<17.4&&late<=1){
      if(++stable>=9){next=Math.min(smoothRatio,ratio*1.08);stable=0;}
    }else stable=0;
    if(Math.abs(next-ratio)>.01){renderer.setPixelRatio(next);hold=now+1800;}
    sampleCount=sampleTime=late=0;
  }
  return {render(){
    // Keep the title screen responsive to rotation without running the full
    // scene at the display refresh rate underneath the opening overlay.
    if(intro){
      const now=performance.now();
      if(!probesReady||(painted&&now-introPaintTime<90))return;
      introPaintTime=now;
    }
    if(!intro&&!shouldPaint(performance.now()))return;
    draw(theme,0,detailed);paintedFrames++;
    dirty=false;
    if(intro)painted=true;
  },inspectBuilding,reset(){closeIntro();go('all');},tick(dt){
    if(!intro)adaptResolution();
    if(first){first=false;playOpening();}
    if(intro){
      const loaded=painted?1:.93*Object.keys(loaderState).length/Math.max(1,jobs.length);
      if(intro.update(loaded)){
        closeIntro();controls.autoRotate=false;go('central',true);
      }
    }
    if(transition){
      // Resolve flights by elapsed time even after a slow shader or texture upload.
      const tick=performance.now();transition.started??=tick;
      transition.t=Math.min(1,Math.max(transition.t+dt/(transition.duration||.667),(tick-transition.started)/(1000*(transition.duration||.667))));const t=1-(1-transition.t)**3;
      controls.target.lerpVectors(transition.at,transition.target,t);camera.position.lerpVectors(transition.from,transition.pos,t);camera.lookAt(controls.target);if(transition.t===1)transition=null;}
    if(keys.size||analog.x||analog.forward||analog.lift){
      const front=camera.getWorldDirection(new T.Vector3()),delta=new T.Vector3();
      front.y=0;front.normalize();
      const right=front.clone().cross(V(0,1,0));
      delta.addScaledVector(front,analog.forward).addScaledVector(right,analog.x);
      if(keys.has('KeyW')||keys.has('ArrowUp'))delta.add(front);if(keys.has('KeyS')||keys.has('ArrowDown'))delta.sub(front);
      if(keys.has('KeyA')||keys.has('ArrowLeft'))delta.sub(right);if(keys.has('KeyD')||keys.has('ArrowRight'))delta.add(right);
      if(nav==='fly')delta.y+=analog.lift+Number(keys.has('Space')||keys.has('KeyE'))-Number(keys.has('KeyQ')||keys.has('KeyC')||keys.has('ShiftLeft')||keys.has('ShiftRight'));
      const speed=nav==='walk'?3.1:nav==='fly'?12*speedFactor:Math.max(7,Math.min(155,camera.position.y*.82));
      const fast=nav==='fly'?sprinting():analog.boost||keys.has('ShiftLeft')||keys.has('ShiftRight');
      delta.clampLength(0,1).multiplyScalar(dt*speed*(fast?3:1));
      const next=camera.position.clone().add(delta);if($('#collision').checked&&!viewer.active)next.copy(collision.move(camera.position,next));controls.target.add(next.clone().sub(camera.position));camera.position.copy(next);
    }
    if(!intro&&!flying){controls.update();if(!viewer.active&&camera.position.y<.9){camera.position.y=.9;camera.lookAt(controls.target);}}
    if(nav==='walk'){
      const step=Math.min(dt,.06);vertical-=9.81*step;jump=Math.max(0,jump+vertical*step);if(jump===0)vertical=0;
      const y=groundLevel(camera.position)+1.75+jump;controls.target.y+=y-camera.position.y;camera.position.y=y;
    }
    if(!intro&&$('#collision').checked&&!viewer.active){
      const corrected=camera.position.clone();
      if(!flying&&previousValid&&!transition&&previous.distanceToSquared(corrected)>.0001&&previous.distanceToSquared(corrected)<22500){
        corrected.copy(collision.move(previous,corrected));
        // Trace outwards from the orbit pivot. A selected building may contain the pivot.
        const ray=corrected.clone().sub(controls.target),length=ray.length();ray.normalize();
        let outside=false;
        for(let t=1.5;t<length;t+=1.5){
          const q=rayProbe.copy(controls.target).addScaledVector(ray,t);
          if(q.y>80&&ray.y>=0)break;
          if(collision.contact(q)){if(outside){corrected.copy(controls.target).addScaledVector(ray,Math.max(1,t-1.6));break;}}else outside=true;
        }
      }
      collision.resolve(corrected);if(flying)controls.target.add(corrected.clone().sub(camera.position));camera.position.copy(corrected);
    }
    previous.copy(camera.position);previousValid=!transition;
    const nextNear=Math.max(.15,Math.min(12,(camera.position.y-80)*.013));
    if(Math.abs(camera.near-nextNear)>.03){camera.near=nextNear;camera.updateProjectionMatrix();}
    groups.animateFlag(wave.value,camera.position);updatePins();district.update(camera,dt,detailed,exportTrees);
    groups.updateDetails(camera.position,detailed||exportTrees);
    const radius=exportTrees?Infinity:detailed?105:economy?15:handheld?22:36;
    for(const trees of avenueBatches)trees.update(camera.position,radius,detailed);
    if(theme==='night'){
      // Keep the entire campus legible when portrait screens require a longer lens distance.
      const altitude=Math.max(0,camera.position.y);
      scene.fog.density=.00061/Math.max(1,altitude/425);
      renderer.toneMappingExposure=1.06+.52*T.MathUtils.smoothstep(altitude,380,970);
    }
    if(theme!=='night'){
      scene.fog.density=(theme==='dusk'?.00063:.00061)/Math.max(1,camera.position.y/310);
    }
    weather.update(detailed,exportTrees||viewer.active);
    roomClock.value=wave.value;animateNight(theme,camera,wave.value);skydome.update(camera,'district');wave.value+=dt;shadow(camera,controls.target,'district',theme,dirty,settings,'pbr',theme!=='night');

  }};
}
