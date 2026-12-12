const {chromium}=require("playwright"),path=require("path");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM,args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']});
 try{
 const p=await b.newPage({offline:true,viewport:{width:1920,height:1080}});
 p.on('pageerror',e=>console.error(e.message));
 await p.goto(require("url").pathToFileURL(path.resolve('dist/wuxi-university-sandbox.html')).href);
 await p.waitForFunction(()=>window.campusInspection);await p.evaluate(()=>campusInspection.ready);
    await p.keyboard.press('Escape');
    await p.waitForSelector('#overture',{state:'detached'});

 for(const mode of ['walk','orbit']){
 if(mode==='walk'){await p.locator('#walk-now').click();await p.keyboard.down('w')}
 if(mode==='orbit'){await p.keyboard.up('w');await p.keyboard.press('1');await p.evaluate(()=>{campusInspection.go('all',true);campusInspection.controls.autoRotate=true})}
 await p.waitForTimeout(850);
 console.log(mode,await p.evaluate(()=>new Promise(resolve=>{
 const r=campusInspection.renderer;r.info.autoReset=false;
 const d=[],calls=[],tri=[];let last;
 function run(t){
 if(last){d.push(t-last);calls.push(r.info.render.calls);tri.push(r.info.render.triangles)}
 r.info.reset();last=t;
 if(d.length<180)return requestAnimationFrame(run);
 const pct=(a,n)=>a.sort((x,y)=>x-y)[Math.floor(n*a.length)];
 resolve({width:r.domElement.width,fps:Math.round(180000/d.reduce((a,b)=>a+b)),p95:pct(d,.95),p99:pct(d,.99),slow:d.filter(x=>x>32).length,calls:pct(calls,.5),tri:pct(tri,.5),peak:pct(tri,.99)})}
 requestAnimationFrame(run)})));
 }
 }finally{await b.close()}
})();
