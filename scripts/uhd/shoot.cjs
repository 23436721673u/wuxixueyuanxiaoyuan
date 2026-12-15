const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const dst=path.resolve('.build/uhd');
const flags=process.argv.slice(2);
const proof=flags.includes('proof'),portrait=flags.includes('portrait'),fps=60,width=portrait?1080:1920,height=portrait?1920:1080,size=proof?.45:2;
const job=path.join(dst,(portrait?'v':'h')+(proof?'test':'main')); fs.mkdirSync(job,{recursive:true});
(async()=>{
// Keep the render frames local. Stream to a loopback-only, random endpoint to avoid a base64 copy.
const http=require('node:http'),token=require('node:crypto').randomBytes(16).toString('hex');
const html=fs.readFileSync(path.resolve('dist/wuxi-university-sandbox.html'));
const server=http.createServer((req,res)=>{
  if(req.method==='GET'&&req.url==='/'+token+'/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"connect-src 'self' blob: data:"});res.end(html);return
  }
  if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return}
  const m=req.url.match(new RegExp('^/'+token+'/([a-z]+)/([0-9]{4})$'));
  if(!m||req.method!=='POST'){res.writeHead(404);res.end();return}
  const chunks=[];req.on('data',x=>chunks.push(x));req.on('end',()=>{
    const src=Buffer.concat(chunks);
    if(src.length<4500||src[0]!==255||src[1]!==216){res.writeHead(422);res.end();return}
    fs.writeFile(path.join(job,m[1],m[2]+'.jpg'),src,e=>{res.writeHead(e?500:204);res.end()});
  })
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));server.unref();
const b=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM,args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist','--force_high_performance_gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
try{
const page=await b.newPage({viewport:{width,height},isMobile:false,deviceScaleFactor:1,offline:false});
page.on('pageerror',e=>console.log('Page error',e.message));page.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,125))});
await page.goto('http://127.0.0.1:'+server.address().port+'/'+token+'/');
await page.waitForFunction(()=>window.campusInspection,null,{timeout:60000});await page.evaluate(()=>campusInspection.ready);
await page.keyboard.press('Escape');await page.waitForSelector('#overture',{state:'detached'});await page.waitForTimeout(350);
const info=await page.evaluate(async (size)=>{
 const c=window.campusInspection,cam=c.camera,r=c.renderer; c.go('lake',true);
 if(document.querySelector('#labels-switch').getAttribute('aria-pressed')==='true')document.querySelector('#labels-switch').click();
 document.querySelector('#close-card').click();
 const q=document.querySelector('#render-quality');q.value='detail';q.dispatchEvent(new Event('change'));r.setPixelRatio(size);r.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 // Isolate the scene's own animation loop and step it once per recorded frame.
 const realRAF=window.requestAnimationFrame.bind(window),realNow=performance.now.bind(performance);
 let next,clock;window.requestAnimationFrame=f=>{if(f.toString().includes('studio.tick(')){next=f;return -1}return realRAF(f)};
 await new Promise(resolve=>realRAF(()=>realRAF(resolve)));
 if(!next)throw Error('WebGL loop not found');
 clock=realNow();Object.defineProperty(performance,'now',{value:()=>clock,configurable:true});
 window.advance=(ms=1000/60)=>{clock+=ms;const drawn=c.frames;next(clock);if(drawn===c.frames)c.render()};
 window.pilot=(eye,look,fov,tilt=0)=>{
    if(eye)cam.position.fromArray(eye);if(look)c.controls.target.fromArray(look);
    if(fov)cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(c.controls.target);if(tilt)cam.rotateZ(tilt*Math.PI/180);
 };
 const pending=[];
 window.drain=async()=>{await Promise.all(pending.splice(0))};
 window.grab=async(name,frame)=>{
   const canvas=r.domElement;
   if(canvas.width!==innerWidth*size||canvas.height!==innerHeight*size)throw Error('Unexpected capture resolution: '+canvas.width+'x'+canvas.height);
   pending.push(new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.967)).then(blob=>fetch(name+'/'+String(frame).padStart(4,'0'),{method:'POST',body:blob})).then(res=>{if(!res.ok)throw Error('Capture failed '+res.status)}));
   if(pending.length>=3)await pending.shift()
 };
 window.showWeather=(theme,wx)=>{c.lighting(theme);c.weather.choose(wx);document.querySelector('#close-card').click()};
 const gl=r.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
 showWeather('day','clear');
 const lights=[];c.scene.traverse(o=>{if(o.isLight)lights.push(o)});
 // Select the six weather states through the site's own controls.
 window.cue=(time,first,step)=>{
    const list=[[0,'clear'],[5.56,'petals'],[12.02,'drizzle'],[15.45,'storm'],[20.62,'mist'],[24.15,'snow'],[27.80,'clear']];
    const weather=list.filter(([a])=>time>=a).at(-1)[1];
    if(first && time>=12 && time<30 && c.weather.state.id!==weather){
      const w=time===12?'petals':weather;
      c.weather.choose(w);advance(1600);
    }
    if(time===19.5 && c.weather.state.id==='storm'){
      // Advance the project clock across the edit until 0.46 seconds before its own next cloud flash.
      const delay=c.weather.state.next-.46;
      if(delay>0)advance(delay*1000);
    }
    c.weather.choose(weather);
    return step
 };
 // Some tree instances in the campus scene are on the grass of the athletics field.
 // Mask those alone in the capture session, in both distance levels.
 const planting=[];c.scene.traverse(o=>{if(o.isInstancedMesh&&/香樟|银杏|樱花|垂柳|灌木|红枫|滨河、田埂/.test(o.name))planting.push(o)});
 // Split the large two-triangle orthophoto into short, coplanar spans.
 // The camera can be nearly tangent to the ground on the close passes.
 c.scene.traverse(o=>{
  if(o.name!=='锡东 · Esri 正射底板')return;
  const g=o.geometry, P=g.constructor, uv=g.attributes.uv;
  const xs=uv.getX(0), xe=uv.getX(1), ys=uv.getY(2), ye=uv.getY(0);
  const next=new P(22000,22000,336,336).rotateX(-Math.PI/2);
  const u=next.attributes.uv;
  for(let i=0;i<u.count;i++)u.setXY(i,xs+(xe-xs)*u.getX(i),ys+(ye-ys)*u.getY(i));
  o.geometry=next;
 });
 const oldDraw=r.render.bind(r);
 r.render=function(sc,eye){
   if(sc===c.scene&&eye===cam){
     cam.near=Math.max(.33,Math.min(12,cam.position.y*.034));
     cam.updateProjectionMatrix()
   }
   return oldDraw(sc,eye)
 };
 const oldRender=c.scene.onBeforeRender;
 c.scene.onBeforeRender=function(...args){
   oldRender?.apply(this,args);
   for(const obj of planting){
    const buf=obj.instanceMatrix.array;
    let dirty=false;
    for(let i=0;i<obj.count*16;i+=16){
     if(buf[i+13]<-50)continue;
     const dx=buf[i+12]-472.8,dz=Math.max(0,Math.abs(buf[i+14]-7.5)-46);
     if(dx*dx+dz*dz<48*48){buf[i+13]=-110;dirty=true}
    }
    if(dirty)obj.instanceMatrix.needsUpdate=true;
   }
 };
 window.advance();return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):0,canvas:[r.domElement.width,r.domElement.height],wx:c.weather.state}
},size);console.log(JSON.stringify(info));
const out=(file,base64)=>fs.writeFileSync(path.join(dst,file),Buffer.from(base64,'base64'));
// Seconds, eye (X,Y,Z), focus (X,Y,Z), vertical FoV, roll. 1 unit = 1 m.
const tracks=[
['axis',0,19.5,[76,2.5,411],[
 [0,212,310,895,55,2,91,51,-4.2],
 [1.20,164,218,753,64,3,192,49,-3.1],
 [2.38,116,108,631,70,4,332,46,-1.8],
 [3.44,92,39,524,75,3,391,43,-.75],
 [4.70,79,10.2,465,76,3,408,40,0],
 [5.9,76,6.7,445,76,4,404,43,0],
 [6.55,76,7,411,76,7,285,54,0],
 [7.35,78,5.8,368,77,9,210,56,-2],
 [8.3,87,8.4,315,75,12,215,49,-4],
 [9.3,103,19,277,73,12,210,44,-6],
 [10.3,136,50,239,71,12,209,47,-9],
 [11.15,158,77,178,45,6,106,54,-7],
 [12,164,47,108,10,6,-35,52,1.8],
 [12.72,175,15,58,3,4,-45,47,.2],
 [13.14,176,6.4,25,2,3,-49,44,-1.4],
 [14.64,153,3.7,-12,-6,4.2,-46,41,1],
 [16.15,126,5.1,-48,-7,8,-44,40,3],
 [17.6,99,10,-83,0,11,-41,39,4],
 [18.57,62,17,-119,5,15,-43,40,4.7],
 [19.5,14,29,-152,2,16,-47,43,5.1]]],
['seasons',19.5,23.5,[0,15,-44],[
 [19.5,190,6,-68,0,13,-39,48,1],
 [20.77,166,5,-45,2,12,-46,43,0],
 [21.7,143,11,-22,4,13,-46,40,-1.7],
 [22.56,130,40,7,6,16,-44,44,-4.5],
 [23.5,101,98,71,4,10,-77,51,-6.4]]],
['court',23.5,27.5,[-69,17,151],[
 [23.5,74,115,281,-46,4,145,54,-4],
 [24.64,32,83,264,-61,11,163,48,-3],
 [25.95,-25,65,266,-65,13,155,47,2],
 [26.8,-101,69,259,-63,16,153,49,3.5],
 [27.5,-161,105,227,-48,15,115,52,6]]],
['arena',27.5,30,[472.8,1,7.5],[
 [27.5,356,114,189,452,4,-9,54,-6],
 [28.33,445,126,173,446,3,-5,53,-3],
 [29.15,549,142,85,452,0,-6,53,4],
 [30,607,166,-67,431,2,16,54,8]]],
['school',30,34,[76,21,213],[
 [30,619,357,505,83,2,20,52,6],
 [31.3,338,717,740,56,3,89,54,1],
 [32.8,105,1003,700,52,4,100,51,0],
 [34,14,1145,505,37,7,98,51,0]]],
['train',34,37,[1,1,1],[
 [34,106,37,30,-10,0,0,45,6],
 [35.2,72,13,25,-10,1,0,37,2],
 [36.25,32,10,35,-10,2,0,39,-3],
 [37,10,19,43,-13,0,0,45,-5]]],
['station',37,41,[-1093,26.8,-1433],[
 [37,-960,96,-1220,-1048,14,-1487,48,-7],
 [38.2,-1111,61,-1277,-1053,14,-1474,40,-2],
 [39.45,-1168,38,-1345,-1056,16,-1472,40,0],
 [40.4,-1225,84,-1394,-1056,17,-1472,39,3],
 [41,-1258,149,-1437,-1030,10,-1467,48,7]]],
['city',41,54,[1,10,-44],[
 [41,-632,493,492,64,0,-64,52,5],
 [42.48,-209,847,674,66,2,45,51,1.7],
 [43.90,-60,963,624,65,2,49,51,.1],
 [45.85,12,1030,591,60,1,54,51,0],
 [46.38,37,1130,625,55,0,60,52,0],
 [47.76,62,2230,1200,21,0,212,56,0],
 [49.05,66,3140,1505,4,0,319,59,0],
 [50.36,49,3370,1570,0,0,337,60,0],
 [54,6,3410,1540,-4,0,346,60,0]]]
];
function sample(points,t) {
 let i=0;while(i<points.length-2&&t>points[i+1][0])i++;
 const a=points[i],b=points[i+1],n=points.length,d=b[0]-a[0],f=(t-a[0])/d;
 function deriv(j,k){
   if(j===0)return (points[1][k]-points[0][k])/(points[1][0]-points[0][0]);
   if(j===n-1)return (points[j][k]-points[j-1][k])/(points[j][0]-points[j-1][0]);
   const left=points[j-1],right=points[j+1],u=points[j];
   const l=(u[k]-left[k])/(u[0]-left[0]),r=(right[k]-u[k])/(right[0]-u[0]);
   return l*r<=0?0:2*l*r/(l+r);
 }
 const res=a.map((v,k)=>v+(b[k]-v)*(3-2*f)*f*f+d*f*(1-f)*((1-f)*deriv(i,k)-f*deriv(i+1,k)));
 return [res.slice(1,4),res.slice(4,7),res[7],res[8]];
}
const digits=n=>String(n).padStart(4,'0');
const specific=tracks.map(q=>q[0]).filter(q=>flags.includes(q));
for(const [name,start,stop,point,keys] of [...tracks].sort((a,b)=>(b[0]==='train')-(a[0]==='train'))){
 if(specific.length&&!specific.includes(name))continue;
 const meta=[],init=Date.now();
 const target=path.join(job,name);fs.mkdirSync(target,{recursive:true});
 let prior=start-1/fps;
 const length=Math.round((stop-start)*fps);
 for(let frame=0;frame<length;frame++){
   if(proof&&frame%30!==0&&frame!==length-1)continue;
   const t=start+frame/fps;
   let p=sample(keys,t),anchor=point;
   if(name==='axis'&&t>6.5)anchor=t<12?[76,18,228]:t<14.95?[69,0,-23]:[0,15,-44];
   if(name==='water'&&t<14.95)anchor=[69,0,-23];
   const step=(t-prior)*1000;prior=t;
   const res=await page.evaluate(async ({p,name,anchor,portrait,t,frame,step})=>{
    const c=campusInspection,cam=c.camera;
    const V=arr=>cam.position.clone().fromArray(arr);
    if(name==='train'){
      const head=c.district.train.children[0].position.clone(),vec=head.clone().sub(c.district.train.children[1].position).normalize();
      for(let j=0;j<2;j++){const [x,y,z]=p[j];p[j]=[head.x+x*vec.x-z*vec.z,head.y+1.2+y,head.z+x*vec.z+z*vec.x]}
      anchor=head.toArray();anchor[1]+=2;
    }
    if(portrait){
     p[2]=p[2]*1.32+6;
     const ease=(x)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
     const range={axis:1+.10*ease((t-11.23)/1.55),school:1.4,city:1.34+.17*ease((t-46)/3.4),arena:1.31,station:1.44,portal:1.36,water:1.1,seasons:1.09,home:1.18,court:1.11,train:1.18}[name]||1;
     if(range!==1)p[0]=V(p[0]).sub(V(p[1])).multiplyScalar(range).add(V(p[1])).toArray();
    }
    if(['axis','court','seasons','water','portal','school','city','arena','avenue'].includes(name))c.go('central',true);
    const ms=cue(t,frame===0,step);
    pilot(...p);advance(ms);
    if(c.weather.state.mode!=='day')throw Error('Time of day changed');
    cam.updateMatrixWorld();
    const u=V(anchor).project(cam),v=cam.position.clone();
    await grab(name,frame);return {wx:c.weather.state,pos:v.toArray(),delta:v.distanceTo(V(p[0])),uv:[(1+u.x)*.5,(1-u.y)*.5,u.z],lens:p[2],roll:p[3],view:cam.matrixWorldInverse.elements.slice(),proj:cam.projectionMatrix.elements.slice()};
   },{p,name,anchor,portrait,t,frame,step});
   meta.push({t,frame,...res});
   if(!proof&&(frame+1)%180===0)console.log(name,frame+1,((Date.now()-init)/1000).toFixed(2));
 }
 await page.evaluate(()=>drain());
 fs.writeFileSync(path.join(target,'camera.json'),JSON.stringify(meta));
 console.log(name,(Date.now()-init)/1000,'s',meta.length,'frames',Math.max(...meta.map(x=>x.delta)).toFixed(2),'m offset');
}
}finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
