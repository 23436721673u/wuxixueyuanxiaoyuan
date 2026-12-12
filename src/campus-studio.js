import {opening} from './overture.js';
import roadNetwork from '../data/campus-roads.json';
import {nightPipeline,nightScenery,roomLights,nightFill,roomClock} from './campus-night.js';
import {collisionWorld} from './campus-collision.js';
import {gates} from './campus-streets.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {installSunShadows} from '../vendor/city-sandbox/src/sun-shadows.js';
import {createSky} from '../vendor/city-sandbox/src/sky.js';
import {plantCampus} from './campus-planting.js';
import {facadeFiltering} from '../vendor/city-sandbox/src/architectural-surface.js';
import {addLandscape,planPoint} from './campus-landscape.js';
import {surfaceDetail,lightPools,campusSky} from './campus-atmosphere.js';
import {buildingViewer} from './building-viewer.js';
import {clipModel} from './model-geometry.js';

const views=[
  ...Object.entries(gates).map(([id,[x,z]])=>[id,{westgate:'西门',northgate:'北门',eastgate:'东入口'}[id],[x,3.0,z],id==='westgate'?48:40,id==='westgate'?-1.36:id==='northgate'?-2.4:1.32,1.44,id==='westgate'?'浅米石材三跨门楼、九宫格开孔与金色校名参照西门实拍。':'入口位置按卫星影像推定，岗亭和构造为示意复原。']),
  ['central','明湖与教学区',[34,0,88],900,-.16,.72,'从明湖看向两侧教学楼。'],
  ['all','校园鸟瞰',[32,0,135],1470,-.19,.74,'沿南北中轴俯瞰教学、生活与体育片区。'],
  ['axis','南门中轴',[75,8,216],285,.002,1.43,'穿过中央草坪，滨江大礼堂、明湖与北岸教学楼依次展开。'],
  ['gate','南大门',[76,3,410],74,.20,1.42,'花岗岩校名墙、门卫室与门前铺装标记校园南入口。'],
  ['hall','滨江大礼堂',[76,8,211],90,.19,1.34,'四坡主屋面南端伸出玻璃山墙，两侧为橙色遮阳板。门前石牌依 38 号历史照片重建，题字反映当时景象。'],
  ['lake','明湖全景',[64,7,-45],134,1.40,1.40,'湖畔木廊与亲水平台环绕明湖，生态岛上设天鹅小屋。'],
  ['library','图书馆',null,181,1.22,1.43,'明湖西岸的圆形图书馆，48 号资料记载总面积约 2.73 万平方米。卫星影像确定了环形屋面与中央穹顶，径向肋和压条由 Blender 独立建模。'],
  ['admin','行政楼',null,119,.32,1.15,'对称入口、石材台阶和柱廊组织南侧行政空间。'],
  ['west','西教学楼群',null,174,.59,1.05,'思源、思泉、思贤、思齐四楼围合庭院，窗带沿各栋真实轮廓展开。'],
  ['east','东教学楼群',null,170,-.55,1.05,'尚美、尚诚、尚真、尚善楼沿中轴东侧分布。'],
  ['north','湖北教学楼群',null,191,.45,1.06,'勤学、笃学与敏学楼在湖北岸形成连续的教学组团。'],
  ['activity','学生活动中心',null,105,.55,1.13,'弧形体量面向明湖西南岸，连接活动场地与步行路线。'],
  ['stadium','主体育场',[408,3,11],270,.73,1.06,'环形分道线、足球场、看台罩棚与北侧球场构成东部运动区。'],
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
export function boot(boundary,lake){preload=opening(boundary,lake);}
export function install({boundary,scene,camera,controls,renderer,sun,fill,buildings,meshes,lake,ground,pick,fit,cancel}){
  const legacyLayers={roads:[],trees:[]};
  scene.children.forEach(o=>{if(o.userData.layer)legacyLayers[o.userData.layer]?.push(o);});
  const groups=addLandscape(scene,buildings,lake);
  const nightStrength={value:0},draw=nightPipeline(renderer,scene,camera),animateNight=nightScenery(scene);
  let exportTrees=false;
  const collision=collisionWorld(buildings,scene.userData.campusSolids||[]);
  const decks=scene.userData.walkSurfaces||[];
  function groundLevel(p){
    let y=.52;
    for(const s of decks){
      const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],t=((p.x-s.a[0])*dx+(p.z-s.a[1])*dz)/(dx*dx+dz*dz||1);
      if(t>=0&&t<=1&&Math.hypot(p.x-s.a[0]-t*dx,p.z-s.a[1]-t*dz)<=s.width/2)y=Math.max(y,s.height+(s.arch||0)*Math.sin(t*Math.PI));
    }return y;
  }

  const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info');
  const software=dbg && /swiftshader|llvmpipe|software/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
  let detailed=false;
  const smoothLimit=()=>Math.min(software?.65:1,devicePixelRatio,Math.sqrt((software?530000:1220000)/Math.max(1,innerWidth*innerHeight)));
  let smoothRatio=smoothLimit();
  window.addEventListener('resize',()=>{
    smoothRatio=smoothLimit();
    if(!detailed)renderer.setPixelRatio(smoothRatio);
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
  campusSky(scene.children.find(o=>o.renderOrder===-10000));
  const avenueBatches=plantCampus(groups.trees,scene.userData.campusPlantings||[]);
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
      handled.add(m);roomLights(m,nightStrength,kind==='glass'||kind==='amber'?'dorm':'rooms',seedIndex++%7);
    }else if(m.map&&o.name.includes('窗墙分格')){
      handled.add(m);roomLights(m,nightStrength,'mapped',seedIndex++%7);
    }
  });
  nightFill(scene,nightStrength);
  const pools=lightPools(scene,scene.userData.walkLights||[]);
  const extra=new T.Group();extra.name='独立地标模型';scene.add(extra);
  const outline=makeOverlay(buildings);outline.visible=false;outline.renderOrder=9;scene.add(outline);
  const planGround=ground.material.map,photo=new Image(),photoGround=new T.Texture(photo);
  photoGround.colorSpace=T.SRGBColorSpace;photo.onload=()=>photoGround.needsUpdate=true;
  photo.src='data:image/jpeg;base64,'+$('#aerial-survey').textContent;
  $('#layer-aerial').onchange=e=>{ground.material.map=e.target.checked?photoGround:planGround;ground.material.needsUpdate=true;};
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
  scene.environment=pmrem.fromScene(room,.05).texture;room.dispose();pmrem.dispose();
  scene.environmentIntensity=.32;
  const sky=scene.children.find(o=>o.isHemisphereLight);
  const shadow=installSunShadows(T,renderer,scene,sun,{layers:{terrain:groups.terrain,roads:groups.roads,buildings:meshes[0].parent,landmarks:extra,trees:groups.trees}});
  sun.shadow.mapSize.set(software?512:1024,software?512:1024);
  const shape=new T.Shape(lake.map(([x,n])=>new T.Vector2(x,n)));
  const glass=new Reflector(new T.ShapeGeometry(shape),{textureWidth:software?256:512,textureHeight:software?256:512,color:0x8ab5ab,multisample:0,clipBias:.002});
  glass.rotation.x=-Math.PI/2;glass.position.y=.59;scene.add(glass);
  const wave={value:0};glass.material.uniforms.wave=wave;glass.material.uniforms.nightStrength=nightStrength;
  glass.material.fragmentShader='uniform float wave,nightStrength;\n'+glass.material.fragmentShader.replace('texture2DProj( tDiffuse, vUv )',
    'texture2D(tDiffuse,vUv.xy/vUv.w+vec2(sin(vUv.y/vUv.w*220.+wave*1.3+sin(vUv.x/vUv.w*37.))*.0013,cos(vUv.y/vUv.w*155.-wave*.8)*.0011))').replace('blendOverlay( base.rgb, color )','mix(color*.52,base.rgb,.70)+nightStrength*.105*(max(texture2D(tDiffuse,vUv.xy/vUv.w+vec2(.0004,.004)).rgb-.48,0.)+max(texture2D(tDiffuse,vUv.xy/vUv.w+vec2(-.0003,.010)).rgb-.64,0.)+max(texture2D(tDiffuse,vUv.xy/vUv.w+vec2(.0005,.019)).rgb-.85,0.))');
  let reflections=-1000;
  const reflect=glass.onBeforeRender.bind(glass);
  const reflectedCamera=new T.Matrix4();let lastTheme='';
  glass.onBeforeRender=(...args)=>{const now=performance.now();if(now-reflections>(detailed?130:software?650:300)&&(!reflectedCamera.equals(camera.matrixWorld)||lastTheme!==theme||dirty||(theme==='night'&&now-reflections>2300))){
    reflections=now;lastTheme=theme;reflectedCamera.copy(camera.matrixWorld);
    // Road surfaces are below the reflection plane. Omit their entire pass.
    const roads=groups.roads.visible;
    groups.roads.visible=false;
    try{reflect(...args);}finally{groups.roads.visible=roads;}}};
  let dirty=true,theme='day',flying=false,transition=null,selected='all';
  const settings={buildings:true,vegetation:true};const keys=new Set();
  const spots=views.map(([id,name,target,radius,theta,phi,desc])=>{
    const b=buildings.find(b=>b.name===anchors[id]);return {id,name,target:target||[b?.c[0]||0,7,-(b?.c[1]||0)],radius,theta,phi,desc};
  });
  const picker=$('#landmark-view');picker.replaceChildren(...spots.map(s=>new Option(s.name,s.id)));
  const buildingOptions=document.createElement('optgroup');buildingOptions.label='逐栋查看';
  for(const b of buildings)buildingOptions.append(new Option(b.name||('校园建筑 '+b.i),'building-'+b.i));
  picker.append(buildingOptions);
  function card(name,desc){$('#place-title').textContent=name;$('#place-description').textContent=desc;$('#place-card').hidden=false;}
  const viewer=buildingViewer(scene),isolateButton=$('#isolate-place');
  let selectedBuilding=null;
  function selectBuilding(building){
    viewer.close();selectedBuilding=building;isolateButton.hidden=!building;
    isolateButton.textContent='只看此楼';isolateButton.setAttribute('aria-pressed','false');dirty=true;
  }
  isolateButton.onclick=()=>{
    if(!selectedBuilding)return;
    if(viewer.active)viewer.close();else viewer.open(selectedBuilding.i);
    isolateButton.textContent=viewer.active?'返回校园':'只看此楼';
    isolateButton.setAttribute('aria-pressed',String(viewer.active));dirty=true;
  };
  addEventListener('keydown',e=>{if(e.key==='Escape'&&viewer.active)isolateButton.click();});
  function inspectBuilding(id){
    const b=buildings.find(row=>row.i===Number(id));if(!b)return;
    selectBuilding(b);closeIntro();cancel();setFly(false);controls.autoRotate=false;
    $('#orbit-place').setAttribute('aria-pressed','false');
    const target=V(b.c[0],Math.max(3,b.floors*1.65),-b.c[1]);
    const radius=Math.max(...b.pts.map(([x,y])=>Math.hypot(x-b.c[0],y-b.c[1])),b.floors*1.7);
    const halfFov=camera.fov*Math.PI/360;
    const distance=radius*1.12/Math.sin(Math.min(halfFov,Math.atan(Math.tan(halfFov)*camera.aspect)));
    const angle=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const pos=target.clone().add(V(0,0,0).setFromSphericalCoords(distance,1.22,angle.theta));
    transition={t:0,from:camera.position.clone(),at:controls.target.clone(),pos,target};
    selected=finishFor(b);picker.value='building-'+b.i;
    const notes={'体育馆':'资料记载总面积约 2.40 万平方米。大跨屋盖、顶部采光带及入口挑檐按图重建。',
      '大学生活动中心':'明湖南岸低层公共建筑。三层、约 13.5 米为估算，微曲屋面与玻璃门厅依据 51 号参考。',
      '梅园餐厅':'三层，资料记载总面积约 4979 平方米。红字招牌和浅色墙面对照 47 号照片。',
      '桃园餐厅':'桃园四号楼对面的三层餐厅。入口和窗带参照 52 号示意。',
      '李园餐厅':'李园五号楼附近的三层餐厅。入口和窗带参照 52 号示意。',
      '教师公寓（李园二号）':'北部李园教师公寓。白墙、外挑阳台与底层色带参照 52 号。',
      '图书馆':'明湖西岸环形图书馆。48 号资料记载总面积约 27294 平方米、阅览座位 2564 个。'};
    card(b.name||('校园建筑 '+b.i),notes[b.name]||b.heightBasis||'建筑高度为参考估算。');
  }
  function go(id,instant=false,offset=0){
    const v=spots.find(s=>s.id===id);if(!v)return;
    const anchor=anchors[id]||({hall:"滨江大礼堂",library:"图书馆"})[id];
    selectBuilding(buildings.find(b=>b.name===anchor));
    selected=id;picker.value=id;cancel();setFly(false);document.querySelector('.sheet.show button')?.click();
    const radius=id==='all'?v.radius*Math.max(1,1.15/camera.aspect):id==='central'?v.radius*Math.max(1,.73/camera.aspect):v.radius*Math.max(1,.78/camera.aspect);
    if(id==='all'||id==='central'){
      controls.maxDistance=Math.max(controls.maxDistance,radius*1.12);
      if(camera.far<radius+1300){camera.far=radius+1300;camera.updateProjectionMatrix();}
    }
    const phi=offset&&id==='gate'?1.02:v.phi;
    const target=new T.Vector3(...v.target),pos=target.clone().add(new T.Vector3().setFromSphericalCoords(radius,phi,v.theta+offset));
    previousValid=false;
    if(instant){reflections=-1000;dirty=true;camera.position.copy(pos);controls.target.copy(target);controls.update();transition=null;}
    else transition={t:0,from:camera.position.clone(),at:controls.target.clone(),pos,target};
    if(id==='all'||id==='central')$('#place-card').hidden=true;else card(v.name,v.desc);
  }
  picker.addEventListener('change',()=>{
    closeIntro();
    if(picker.value.startsWith('building-')){document.querySelector('.sheet.show button')?.click();inspectBuilding(picker.value.slice(9));}
    else go(picker.value);
    picker.blur();
  });
  const root=document.documentElement;
  let intro=null,painted=false;
  function closeIntro(){
    intro?.dispose();intro=null;root.classList.remove('opening');
  }
  function playOpening(){
    if(viewer.active)isolateButton.click();
    closeIntro();keys.clear();controls.autoRotate=false;
    const compact=matchMedia('(max-width:760px), (max-height:510px) and (pointer:coarse)').matches;
    root.classList.toggle('hide-labels',compact);
    $('#labels-switch').setAttribute('aria-pressed',String(!compact));
    lighting('night');go('central',true);root.classList.add('opening');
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
      for(const road of roadNetwork.streets){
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
  $('#walk-now').onclick=()=>beginWalk();
  $('#close-card').onclick=()=>{selectBuilding(null);$('#place-card').hidden=true;};
  $('#orbit-place').onclick=event=>{controls.autoRotate=!controls.autoRotate;controls.autoRotateSpeed=.72;event.currentTarget.setAttribute('aria-pressed',String(controls.autoRotate));};
    function manualControl(){
    transition=null;cancel();closeIntro();controls.autoRotate=false;
    $('#orbit-place').setAttribute('aria-pressed','false');
  }
  controls.addEventListener('start',manualControl);
  const probes=new Map();let probesReady=false;
  const accentMaterials=new Set();
  function lighting(next){
    theme=next;const night=theme==='night',dusk=theme==='dusk';
    const apply=window.campusLighting;apply?.(night);
    if(dusk){
      scene.background.set('#dab69a');sky.color.set('#ffd8b4');sky.groundColor.set('#9690a0');sky.intensity=1.18;
      sun.color.set('#ffa876');sun.intensity=1.76;fill.intensity=.45;renderer.toneMappingExposure=1.05;
    }else{sky.color.set(night?'#b7cced':'#f3f8ff');sky.groundColor.set(night?'#50627b':'#a4afa4');
      if(!night){sky.intensity=.79;sun.intensity=2.05;fill.intensity=.32;renderer.toneMappingExposure=.87;}}
    accentMaterials.forEach(tuneAccent);pools(theme);
    scene.environmentIntensity=night?.29:dusk?.26:.48;nightStrength.value=night?1:dusk?.30:0;
    if(night){sun.intensity=.29;sun.color.set('#9bb6ea');fill.intensity=.10;sky.intensity=.30;sky.color.set('#a2bbdf');sky.groundColor.set('#25344b');renderer.toneMappingExposure=1.06;}
    const asphalt=groups.roads.getObjectByName('road')?.material;
    if(asphalt){asphalt.color.set(night?'#727e92':'#ffffff');asphalt.roughness=night?.60:.91;}
    groups.materials.white.emissive.set(night?'#9aa9bc':'#000000');groups.materials.white.emissiveIntensity=night?.045:0;
    groups.materials.shoreLight.emissive.set('#ffba69');groups.materials.shoreLight.emissiveIntensity=night?2.8:dusk?1:.0;
    groups.materials.grass.color.set(night?'#334b3c':'#789750');

    skydome.setTheme(theme);groups.materials.light.emissive.set(night||dusk?0xffc483:0);groups.materials.light.emissiveIntensity=night?3.4:1;glass.material.uniforms.color.value.set(night?'#263d52':dusk?'#b89e88':'#759e9a');
    scene.fog=new T.FogExp2(night?0x0b1226:dusk?0xcba58c:0xdde7e0,night?.00061:.00018);
    const mode=$('#light-cycle');mode.textContent={day:'日景 ▾',dusk:'黄昏 ▾',night:'夜景 ▾'}[theme];mode.dataset.theme=theme;
    document.documentElement.dataset.theme=theme;dirty=true;refreshGlass();
  }
  $('#light-cycle').onclick=()=>lighting(theme==='day'?'dusk':theme==='dusk'?'night':'day');lighting('night');
  let nav='orbit',speedFactor=1,jump=0,vertical=0;
  const previous=camera.position.clone();let previousValid=false;
  function setFly(on){setMode(on?'fly':'orbit');}
  function setMode(mode){
    const on=mode!=='orbit';nav=mode;jump=0;vertical=0;
    if(mode==='walk'){
      const dir=camera.getWorldDirection(new T.Vector3());dir.y=0;dir.normalize();
      camera.position.y=groundLevel(camera.position)+1.75;if($('#collision').checked)collision.resolve(camera.position);
      controls.target.copy(camera.position).add(dir);camera.lookAt(controls.target);
    }
    previousValid=false;

    if(on!==flying){
      const front=camera.getWorldDirection(new T.Vector3());
      controls.target.copy(camera.position).addScaledVector(front,on?1:Math.max(5,Math.min(80,camera.position.y*1.2)));
      keys.clear();
    }
    flying=on;controls.enabled=!on;
    if(on)manualControl();
    $('#walk-now').setAttribute('aria-pressed',String(mode==='walk'));$('#nav-mode').value=mode;$('#flight-pad').hidden=!on;$('#fly-speed').hidden=mode!=='fly';
    for(const button of document.querySelectorAll('[data-key="KeyE"],[data-key="KeyQ"]'))button.hidden=mode!=='fly';
    if(on)$('#place-card').hidden=true;
    $('#move-help').textContent=mode==='fly'?'拖动环视 · WASD 移动 · Q/E 升降 · 滚轮调速':mode==='walk'?'拖动环视 · WASD 行走 · Shift 跑步 · 空格跳跃':'拖动环绕 · 滚轮缩放 · 右键平移';
    renderer.domElement.style.touchAction='none';
  }
  $('#nav-mode').onchange=e=>{if(e.target.value==='walk')beginWalk();else{closeIntro();setMode(e.target.value);}e.target.blur();};
  addEventListener('keydown',e=>{
    if(e.target.matches('input,textarea,select,[contenteditable=true]')||document.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey)return;
    const mode={Digit1:'orbit',Digit2:'walk',Digit3:'fly'}[e.code];
    if(mode){if(mode==='walk')beginWalk();else{closeIntro();setMode(mode);}e.preventDefault();}
    if(e.code==='Space'&&nav==='walk'){if(jump<=0&&!e.repeat)vertical=4.15;e.preventDefault();}
  });
  renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
  const directions=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight']);
  addEventListener('keydown',e=>{
    if(!directions.has(e.code)||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,select,textarea,[contenteditable=true]')||document.querySelector('dialog[open]'))return;
    if(!e.repeat)manualControl();keys.add(e.code);e.preventDefault();
  });
  addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
  for(const el of document.querySelectorAll('#flight-pad button')){
    el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);keys.add(el.dataset.key);};el.onlostpointercapture=()=>keys.delete(el.dataset.key);
  }
  let last=null;
  renderer.domElement.addEventListener('pointerdown',e=>{if(flying){last=[e.clientX,e.clientY];renderer.domElement.setPointerCapture(e.pointerId);}});
  renderer.domElement.addEventListener('pointerup',()=>last=null);renderer.domElement.addEventListener('pointercancel',()=>last=null);
  renderer.domElement.addEventListener('pointermove',e=>{if(flying&&last){
    const angle=new T.Spherical().setFromVector3(camera.getWorldDirection(new T.Vector3()));
    angle.theta-=(e.clientX-last[0])*.004;
    angle.phi=T.MathUtils.clamp(angle.phi+(e.clientY-last[1])*.004,.035,Math.PI-.035);
    controls.target.copy(camera.position).add(new T.Vector3().setFromSpherical(angle));
    camera.lookAt(controls.target);last=[e.clientX,e.clientY];
  }});
  renderer.domElement.addEventListener('wheel',e=>{
    if(nav!=='fly')return;e.preventDefault();
    speedFactor=T.MathUtils.clamp(speedFactor-Math.sign(e.deltaY),1,10);$('#fly-speed').textContent=speedFactor+'×';
  },{passive:false});
  for(const id of ['roads','trees','outline'])document.getElementById('layer-'+id).onchange=e=>{
    const on=e.target.checked;if(id==='outline')outline.visible=on;
    else {groups[id].visible=on;for(const o of legacyLayers[id])o.visible=on;if(id==='trees')settings.vegetation=on;}
    dirty=true;
  };
  const displayMenu=document.querySelector('.studio-controls details');
  document.addEventListener('pointerdown',event=>{
    if(!displayMenu.contains(event.target))displayMenu.open=false;
  });
  const canvas=renderer.domElement,ray=new T.Raycaster(),mouse=new T.Vector2();let start=null;
  const proxies=[];
  for(const v of spots.filter(v=>!['all','central','axis'].includes(v.id))){
    const proxy=new T.Mesh(new T.SphereGeometry(v.id==='lake'?22:9,8,6),new T.MeshBasicMaterial({visible:false}));
    proxy.position.set(...v.target);proxy.userData.spot=v;scene.add(proxy);proxies.push(proxy);
  }
  canvas.addEventListener('pointerdown',e=>{start=e.isPrimary&&e.button===0?[e.clientX,e.clientY,e.pointerId]:null;});
  canvas.addEventListener('pointermove',e=>{
    if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)start=null;
  });
  canvas.addEventListener('pointercancel',()=>{start=null;});
  canvas.addEventListener('pointerup',e=>{
    if(viewer.active||flying||e.button!==0||!start||e.pointerId!==start[2]||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;
    start=null;const rect=canvas.getBoundingClientRect();mouse.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(mouse,camera);const hit=ray.intersectObjects([...proxies,...meshes],false)[0];if(!hit)return;
    const spot=hit.object.userData.spot;
    if(spot){closeIntro();go(spot.id);return;}
    const id=hit.object.userData.id;
    pick(id);inspectBuilding(id);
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
    detailed=e.target.value==='detail';
    renderer.setPixelRatio(detailed?Math.min(devicePixelRatio,1.65):smoothRatio);
    for(const {batch} of avenueBatches)batch.castShadow=detailed;
    const w=detailed?1024:software?256:512;glass.getRenderTarget().setSize(w,w);
    const shadowSize=detailed?2048:software?512:1024;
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
    model.traverse(o=>{if(!o.isMesh)return; for(const m of [].concat(o.material)){if(m.name.includes('穹顶')||['Interior','Curtain','CurtainBlue','NightLine'].includes(m.name)){if(m.name.startsWith('Curtain'))surfaceDetail(m,'glazing');accentMaterials.add(m);tuneAccent(m);if(m.name.startsWith('Curtain')||m.name==='Interior')roomLights(m,nightStrength,'landmark',id==='hall-v4'?2:5);}}});
    // Build-time LOD indices use the same cropped geometry as the full model.
    nightFill(model,nightStrength);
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
  const jobs=[['hall-v4',[hall.c[0],-hall.c[1]],[50,21.5,59],hall],['pavilion',planPoint(387,312),[7,5.8,7]]];

  const partOwners=new Map();
  const part=(id,name,offset,size,base,angle=0)=>{
    const b=buildings.find(b=>b.name===name);
    if(b)partOwners.set(id,b);
    if(b&&document.getElementById('model-'+id))jobs.push([id,[b.c[0]+offset[0],-b.c[1]+offset[1]],size,null,base,angle]);
  };
  partOwners.set('hall-monument',hall);
  const library=buildings.find(b=>b.name==='图书馆');
  jobs.push(['library-gallery',[library.c[0],-library.c[1]],[86,30,80],library,.25]);
  jobs.push(['hall-monument',[75.9,246.8],[7.4,2.55,1.75],null,.49]);
  jobs.push(['minghu-swan',planPoint(334,295),[4.3,2.7,2.1],null,.60,.42]);
  part('library-precision','图书馆',[0,0],[85.5,20.3,79.5],20.6);
  part('library-annex','图书馆',[50,-56],[24,9.3,24],.45);
  part('admin-entry','行政楼',[0,21],[19,7.8,9],.25);
  part('west-link','思贤楼',[28,0],[14.6,5.8,5],.22);
  part('east-entry','尚美楼',[0,25],[13.2,5.6,5.4],.25);
  part('north-screen','勤学楼',[3,22],[20,4.4,4.6],.28);
  part('activity-deck','大学生活动中心',[22,-5],[16,.98,9],.45);
  if(document.getElementById('model-arena-roof'))jobs.push(['arena-roof',planPoint(526,303),[12.4,7.6,64],null,.2]);
  part('science-entry','科创楼',[0,19],[16,9,7],.28);
  const sport=buildings.find(b=>b.name==='体育馆');
  if(sport&&$('#model-gym-precision'))jobs.push(['gym-precision',[sport.c[0],-sport.c[1]],[72,16,48],sport]);
  const ready=(async()=>{for(const [id,...args] of jobs){await new Promise(resolve=>requestAnimationFrame(resolve));try{await insert(id,...args);}catch(e){loaderState[id]=String(e);console.error('Model load:',id,e);}}probesReady=true;if(viewer.active)viewer.open(selectedBuilding.i);refreshGlass();})();
  window.campusInspection={render:()=>draw(theme,0,detailed),prepareExport(){exportTrees=true;closeIntro();lighting('day');go('all',true);controls.autoRotate=false;},navigation:{setMode,collision,get mode(){return nav;},get speed(){return speedFactor;}},ready,models:loaderState,views:spots,go(...args){closeIntro();go(...args);},lighting,renderer,camera,controls,scene};
  // Keep detail mode at its requested resolution. Use
  // sustained frame pressure, not a single shader compile, to change scale.
  const rayProbe=new T.Vector3();
  let first=true,lastFrame=0,sampleTime=0,sampleCount=0,late=0,stable=0,hold=0;
  function adaptResolution(){
    const now=performance.now(),elapsed=now-lastFrame;lastFrame=now;
    if(!probesReady||detailed||document.hidden||elapsed>250||elapsed<=0){
      sampleCount=sampleTime=late=stable=0;return;
    }
    if(now<hold)return;
    sampleTime+=Math.min(80,elapsed);sampleCount++;if(elapsed>31)late++;
    if(sampleTime<900)return;
    const average=sampleTime/sampleCount,ratio=renderer.getPixelRatio();
    const floor=smoothRatio*(software?.72:.74);
    let next=ratio;
    if(average>21.5||late>sampleCount*.12){
      stable=0;next=Math.max(floor,ratio*(average>30?.8:.9));
    }else if(average<17.4&&late<=1){
      if(++stable>=9){next=Math.min(smoothRatio,ratio*1.08);stable=0;}
    }else stable=0;
    if(Math.abs(next-ratio)>.01){renderer.setPixelRatio(next);hold=now+1800;}
    sampleCount=sampleTime=late=0;
  }
  return {render(){draw(theme,0,detailed);if(intro){painted=probesReady;}},inspectBuilding,reset(){closeIntro();go('all');},tick(dt){
    if(!intro)adaptResolution();
    if(first){first=false;playOpening();}
    if(intro){
      const loaded=painted?1:.93*Object.keys(loaderState).length/Math.max(1,jobs.length);
      if(intro.update(loaded)){
        closeIntro();controls.autoRotate=false;go('central',true);
      }
    }
    if(transition){transition.t=Math.min(1,transition.t+dt/(transition.duration||.667));const t=1-(1-transition.t)**3;
      controls.target.lerpVectors(transition.at,transition.target,t);camera.position.lerpVectors(transition.from,transition.pos,t);camera.lookAt(controls.target);if(transition.t===1)transition=null;}
    if(keys.size){
      const front=camera.getWorldDirection(new T.Vector3()),right=front.clone().cross(V(0,1,0)).normalize(),delta=new T.Vector3();
      if(nav!=='fly'){front.y=0;front.normalize();}
      if(keys.has('KeyW')||keys.has('ArrowUp'))delta.add(front);if(keys.has('KeyS')||keys.has('ArrowDown'))delta.sub(front);
      if(keys.has('KeyA')||keys.has('ArrowLeft'))delta.sub(right);if(keys.has('KeyD')||keys.has('ArrowRight'))delta.add(right);
      if(nav==='fly')delta.y+=Number(keys.has('KeyE'))-Number(keys.has('KeyQ'));const speed=nav==='walk'?3.1:nav==='fly'?12*speedFactor:Math.max(7,Math.min(155,camera.position.y*.82));
      delta.normalize().multiplyScalar(dt*speed*(keys.has('ShiftLeft')||keys.has('ShiftRight')?3:1));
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
    const overhead=!exportTrees&&!detailed&&camera.position.y>120;
    for(const batch of avenueBatches){
      batch.overview.visible=overhead;
      batch.batch.visible=!overhead;
      if(overhead)continue;
      const near=exportTrees||batch.batch.boundingSphere.center.distanceTo(camera.position)<(detailed?165:100);
      batch.batch.geometry=near?(detailed?batch.fine:batch.medium):batch.far;
      batch.batch.material=near?batch.solid:batch.photo;batch.batch.castShadow=detailed&&near;
    }
    if(theme==='night'){
      // Keep the entire campus legible when portrait screens require a longer lens distance.
      const altitude=Math.max(0,camera.position.y);
      scene.fog.density=.00061/Math.max(1,altitude/425);
      renderer.toneMappingExposure=1.06+.52*T.MathUtils.smoothstep(altitude,380,970);
    }
    roomClock.value=wave.value;animateNight(theme,camera,wave.value);skydome.update(camera,'district');wave.value+=dt;shadow(camera,controls.target,'district',theme,dirty,settings,'pbr',theme!=='night');
    
    dirty=false;
  }};
}
