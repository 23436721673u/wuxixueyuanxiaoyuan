// Campus entry adapted from vendor/city-sandbox/scripts/build.cjs.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {execFileSync} = require('node:child_process');
const esbuild = require('esbuild');
const root=path.resolve(__dirname,'..');
const disabledAssets=new Set(require('../data/lux3d-assets.json').filter(asset=>!asset.used).map(asset=>asset.asset+'.glb'));
async function build(){
  const read=file=>fs.readFileSync(path.join(root,file),'utf8');
  const hasReferences=fs.existsSync(path.join(root,'wuxi_campus_ref')) &&
    fs.existsSync(path.join(root,'wuxi_campus_ref_v5/photos'));
  let shell;
  if(hasReferences && !process.env.CAMPUS_PREBUILT){
    execFileSync(process.env.PYTHON || 'python',[path.join(root,'build.py')],{cwd:root,stdio:'inherit'});
    execFileSync(process.env.PYTHON || 'python',[path.join(root,'scripts/finish_samples.py')],{cwd:root,stdio:'inherit'});
    shell=read('.build/shell.html');
  }else{
    shell=read('data/campus-template.html')
      .replace('/* CAMPUS_DETAIL */',()=>read('src/campus-detail.js'))
      .replace('<!-- CAMPUS_INTERFACE -->',()=>read('src/interface.html'));
  }
  const lodTool=path.join(root,'.build/prepare-lod.cjs');
  await esbuild.build({entryPoints:[path.join(root,'scripts/prepare-lod.mjs')],outfile:lodTool,platform:'node',bundle:true,format:'cjs',logLevel:'silent'});
  const {prepareLOD}=require(lodTool);
  const media=[];
  function embed(id,data){
    media.push('<script type="application/octet-stream" id="'+id+'">'+data+'</script>');
  }
  embed('species-atlas',fs.readFileSync(path.join(root,'assets/planting/species.webp')).toString('base64'));
  embed('aerial-survey',fs.readFileSync(path.join(root,'data/satellite-registered.jpg')).toString('base64'));
  media.push('<script id="hydro-v2" type="application/json">'+fs.readFileSync(path.join(root,'data/hydro-v2.json'),'utf8')+'</script>');
  for(const file of fs.readdirSync(path.join(root,'assets/web')).filter(f=>f.endsWith('.glb')&&!disabledAssets.has(f))){
    const glb=fs.readFileSync(path.join(root,'assets/web',file));
    if(glb.toString('ascii',0,4)!=='glTF'||glb.readUInt32LE(8)!==glb.length)throw Error('Invalid GLB '+file);
    const name=file.slice(0,-4);
    if(!['hall-v4','library-gallery','library-precision','gym-precision'].includes(name)){
      const lod=await prepareLOD(glb,name);
      embed('lod-'+name,zlib.gzipSync(lod).toString('base64'));
    }
    embed('model-'+file.slice(0,-4),zlib.gzipSync(glb,{level:7}).toString('base64'));
  }
  for(const file of fs.readdirSync(path.join(root,'assets/finishes')).filter(f=>f.endsWith('.jpg'))){
    embed('finish-'+file.slice(0,-4),fs.readFileSync(path.join(root,'assets/finishes',file)).toString('base64'));
  }
  const bundle=await esbuild.build({entryPoints:[path.join(root,'src/campus-studio.js')],bundle:true,write:false,
    minify:true,format:'iife',globalName:'campusStudio',charset:'utf8',legalComments:'inline',target:['chrome109','edge109']});
  const script=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
  const block=media.join('\n')+'\n<script>'+script+'</script>';

  if(!shell.includes('<!-- APP_SCRIPT -->'))throw Error('Missing shell insertion point');
  const dir=path.join(root,'dist');fs.mkdirSync(dir,{recursive:true});
  const out=path.join(dir,'wuxi-university-sandbox.html'),temp=out+'.new';
  fs.writeFileSync(temp,shell.replace('<!-- APP_SCRIPT -->',()=>block),'utf8');fs.renameSync(temp,out);
  console.log(out,fs.statSync(out).size);
}
build().catch(error=>{console.error(error);process.exitCode=1;});
