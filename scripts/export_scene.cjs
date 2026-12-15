// Capture the assembled offline scene as editable geometry for Blender.
const {chromium}=require('playwright');
const esbuild=require('esbuild'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const browser=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM||undefined,args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  try{
    const p=await browser.newPage({offline:true,viewport:{width:680,height:440}});
    await p.goto(pathToFileURL(path.join(root,'dist/wuxi-university-sandbox.html')).href);
    await p.waitForFunction(()=>window.campusInspection);await p.evaluate(()=>campusInspection.ready);await p.evaluate(async()=>{campusInspection.prepareExport();await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const code=await esbuild.build({stdin:{contents:`
      import * as T from 'three';import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
      import {addCityHouses} from './scripts/export_xidong.mjs';
      export async function save(){
        const src=window.campusInspection.scene,out=new T.Scene();src.updateMatrixWorld(true);out.name='无锡学院 · 明湖中轴';
        const aliases=new Map(), mWorld=new T.Matrix4(),mInstance=new T.Matrix4();
        function surface(mat){
          if(aliases.has(mat))return aliases.get(mat);
          const prepared=new T.MeshStandardMaterial({name:mat.name||'校园表面',color:mat.color?mat.color.getHex():0x81a5a4,
            roughness:mat.roughness??.7,metalness:mat.metalness??0,vertexColors:!!mat.vertexColors,side:T.DoubleSide});
          for(const k of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap'])if(mat[k]?.image)prepared[k]=mat[k];
          if(mat.emissive)prepared.emissive.copy(mat.emissive).multiplyScalar(mat.emissiveIntensity??1);
          if(mat.uniforms?.wave&&mat.uniforms?.tDiffuse){
            prepared.name='明湖 · 水面';prepared.color.setHex(0x20607a);
            prepared.metalness=.32;prepared.roughness=.16;
          }
          prepared.alphaTest=mat.alphaTest||0;prepared.transparent=!!mat.transparent;prepared.opacity=mat.opacity??1;aliases.set(mat,prepared);return prepared;
        }
        function visit(obj,parent){
          if(obj.userData.runtimeOnly||obj.name.startsWith('城市楼群 ')||obj.name.startsWith('阳台 '))return;
          if(obj.isLOD){visit(obj.levels[0].object,parent);return;}
          if(obj.isMesh){
            if(!obj.visible||!obj.material||obj.material.visible===false||obj.renderOrder===-10000)return;
            const mat=Array.isArray(obj.material)?obj.material.map(surface):surface(obj.material);
            const n=obj.isInstancedMesh?obj.count:1;
            for(let i=0;i<n;i++){const mesh=new T.Mesh(obj.geometry,mat);mesh.name=(obj.isReflector?'明湖 · 水面':obj.name)||obj.userData.finish||obj.userData.layer||'校园构件';
              if(obj.userData.id)mesh.name='建筑 '+obj.userData.id;
              mWorld.copy(obj.matrixWorld);if(obj.isInstancedMesh){obj.getMatrixAt(i,mInstance);mWorld.multiply(mInstance);}
              mWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);parent.add(mesh);}
          }else if(obj.isGroup){const group=new T.Group();group.name=obj.name||'场景分组';parent.add(group);parent=group;}
          for(const child of obj.children)visit(child,parent);
        }
        visit(src,out);addCityHouses(out);
        const bytes=await new GLTFExporter().parseAsync(out,{binary:true,onlyVisible:false,maxTextureSize:2048});
        window.sceneBlob=new Uint8Array(bytes);return bytes.byteLength;
      }`,resolveDir:root},bundle:true,write:false,format:'iife',globalName:'campusExchange'});
    await p.addScriptTag({content:code.outputFiles[0].text});
    const size=await p.evaluate(()=>campusExchange.save());
    fs.mkdirSync(path.join(root,'.build'),{recursive:true});
    const file=path.join(root,'.build/campus-assembly.glb'),fd=fs.openSync(file,'w');
    try{for(let i=0;i<size;i+=393216){
      const chunk=await p.evaluate(i=>{let raw='';const a=window.sceneBlob.subarray(i,i+393216);for(let n=0;n<a.length;n+=16384)raw+=String.fromCharCode(...a.subarray(n,n+16384));return btoa(raw);},i);
      fs.writeSync(fd,Buffer.from(chunk,'base64'));}}finally{fs.closeSync(fd);}
    console.log('Assembly exported',size);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
