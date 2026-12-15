import {skyLookup} from './daylight.js';
import * as T from 'three';

// Model-space detail stays anchored while the camera orbits. The same function is
// used in both material variants so neighbouring paving patches share their scale.
const noise = `
float campusHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float campusNoise(vec2 p) {
  vec2 a=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(campusHash(a),campusHash(a+vec2(1,0)),f.x),
             mix(campusHash(a+vec2(0,1)),campusHash(a+vec2(1,1)),f.x),f.y);
}`;

export function surfaceDetail(material,kind){
  material.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 campusWorld;\n'+s.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvec4 cw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\ncw=instanceMatrix*cw;\n#endif\ncampusWorld=(modelMatrix*cw).xyz;');
    if(kind==='foliage'){
      s.vertexShader='attribute float foliar; varying float leafKind; varying vec2 leafUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nleafKind=foliar; leafUV=uv;');
      s.fragmentShader='varying float leafKind; varying vec2 leafUV;\n'+s.fragmentShader;
    }
    const treatment={
      glazing:`vec3 sight=normalize(cameraPosition-campusWorld);
        float reflection=.5+.5*sin(atan(sight.z,sight.x)*4.+campusWorld.x*.016);
        float treeLine=2.5+4.*campusNoise(campusWorld.xz*.19);
        float sky=smoothstep(treeLine,treeLine+7.,campusWorld.y+sight.y*7.);
        diffuseColor.rgb*=.60+.65*reflection;
        diffuseColor.rgb+=sky*vec3(.035,.072,.095)*(.6+.4*reflection);
        float blind=1.-smoothstep(.02,.10+fwidth(campusWorld.y),abs(fract(campusWorld.y/.32)-.5));
        diffuseColor.rgb+=vec3(.024,.026,.025)*blind*(1.-sky)*reflection;`,
      foliage:`if(leafKind>1.5){vec2 q=leafUV*2.-1.; if(dot(q,q)>.89+.11*sin(q.y*26.))discard;}
        float clusters=campusNoise(campusWorld.xz*2.3+campusWorld.y*1.7);
        float leaves=campusNoise(campusWorld.xy*8.9+campusWorld.z*4.);
        diffuseColor.rgb*=.66+.49*clusters+.23*leaves;
        diffuseColor.rgb+=vec3(.028,.035,.008)*smoothstep(.58,.82,leaves)*clusters;`,
      asphalt:`float grit=campusNoise(campusWorld.xz*8.);
        float wear=campusNoise(campusWorld.xz*.57);
        diffuseColor.rgb*=.85+.20*grit+.10*wear;`,
      paving:`vec2 cell=campusWorld.xz/vec2(1.4,.72);
        cell.x+=.5*mod(floor(cell.y),2.);
        vec2 edge=min(fract(cell),1.-fract(cell));
        vec2 joint=1.-smoothstep(vec2(.008),vec2(.008)+max(fwidth(cell),vec2(.005)),edge);
        float fade=1.-smoothstep(.16,.85,max(fwidth(cell).x,fwidth(cell).y));
        diffuseColor.rgb*=.84+.15*campusHash(floor(cell))-.27*max(joint.x,joint.y)*fade;`,
      lawn:`float crop=sin(campusWorld.z*.92)*.045;
        diffuseColor.rgb*=.89+crop+.16*campusNoise(campusWorld.xz*.7);
        diffuseColor.rgb+=vec3(.008,.016,.002)*campusNoise(campusWorld.xz*11.);`
    }[kind];
    s.fragmentShader='varying vec3 campusWorld;\n'+noise+'\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+treatment);
  };
  material.customProgramCacheKey=()=>'campus-v4-'+kind;
}

// Broad low-intensity pools make the source of illumination readable at night.
// All path lights share a single instanced draw, without a point-light array.
export function lightPools(scene,points){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,219,150,0.78)');g.addColorStop(.35,'rgba(255,192,104,0.34)');g.addColorStop(1,'rgba(255,170,85,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const geometry=new T.PlaneGeometry(1,1);geometry.rotateX(-Math.PI/2);
  const mesh=new T.InstancedMesh(geometry,mat,points.length),dummy=new T.Object3D();
  for(const [i,[x,z,r]] of points.entries()){
    dummy.position.set(x,.605,z);dummy.scale.set(r,1,r);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
  }
  mesh.name='夜景步道灯投影';mesh.userData.runtimeOnly=true;mesh.renderOrder=2;scene.add(mesh);
  return theme=>{mesh.visible=theme!=='day';mat.opacity=theme==='dusk'?.40:.84;};
}


export function campusSky(mesh,texture){
  const m=mesh.material;
  // The sky vertex shader already writes depth one. Draw only the uncovered pixels.
  mesh.renderOrder=10000;mesh.userData.sky=true;mesh.userData.runtimeOnly=true;
  m.depthTest=true;m.depthFunc=T.LessEqualDepth;
  m.uniforms.summerSky={value:texture};
  m.uniforms.cityHorizon={value:new T.Color()};
  m.fragmentShader='uniform vec3 cityHorizon;\n'+skyLookup+noise+'\n'+m.fragmentShader.replace('if(skyNight>.5){', `
    if(skyNight<.5){
      vec3 viewRay=normalize(vec3(dir.x,max(.0,dir.y)*1.32+.03,dir.z));
      vec3 photo=panorama(viewRay);
      vec3 air=vec3(.52,.68,.81);
      photo=mix(air,photo,smoothstep(.012,.134,dir.y));
      float clearBlue=clamp((photo.b-photo.r)*4.,0.,1.);
      photo*=mix(vec3(1.12,1.11,1.08),vec3(.31,.62,1.),clearBlue);
      photo=mix(photo,photo*photo*1.35,.28);
      photo=mix(vec3(.53,.68,.78),photo,smoothstep(-.02,.085,dir.y));
      col=mix(photo,col*.59+photo*vec3(.62,.33,.28),skyDusk);
      col+=vec3(2.8,2.16,1.55)*pow(towards,800.);
    }
    if(skyNight>.5){`).replace('col=mix(vec3(.006,.013,.038),horizonTint,haze);',`
      float cloud=campusNoise(dir.xz/(h+.22)*2.6)*.65+campusNoise(dir.xz/(h+.22)*6.9)*.35;
      horizonTint=mix(vec3(.010,.021,.055),vec3(.017,.028,.068),inland);
      col=mix(vec3(.0018,.0038,.013),horizonTint,haze);
      col+=vec3(.006,.010,.022)*smoothstep(.37,.81,cloud)*smoothstep(.01,.12,h);
    `).replace('#include <colorspace_fragment>',`
      #include <colorspace_fragment>
      if(skyNight<.5)gl_FragColor.rgb=mix(cityHorizon,gl_FragColor.rgb,smoothstep(-.045,.056,dir.y));
    `);
}
