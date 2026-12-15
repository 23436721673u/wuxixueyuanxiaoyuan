const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.join(__dirname,'..'),out=path.join(root,'review');
fs.mkdirSync(out,{recursive:true});
const url=pathToFileURL(path.join(root,'dist/wuxi-university-sandbox.html')).href;
const errors=[],requests=[];
async function measure(page,view){
  return page.evaluate(async view=>{
    const c=campusInspection,r=c.renderer,ctrl=c.controls;
    c.navigation.setMode('orbit');c.go(view,true);
    const frame=()=>new Promise(requestAnimationFrame);
    ctrl.autoRotateSpeed=1.4;ctrl.autoRotate=true;
    for(let i=0;i<32;i++)await frame();
    const t=[],start=c.camera.position.clone(),drawn=c.frames;
    r.info.autoReset=false;
    let tris=0,calls=0;
    do{
      r.info.reset();t.push(await frame());tris+=r.info.render.triangles;calls+=r.info.render.calls;
    }while(t.length<90 || t.at(-1)-t[0]<1900);
    r.info.autoReset=true;
    ctrl.autoRotate=false;
    const dt=t.slice(1).map((n,i)=>n-t[i]).sort((a,b)=>a-b);
    if(start.distanceTo(c.camera.position)<.1)throw Error('View did not move');
    const gl=r.getContext();
    return {view,paintFPS:+((c.frames-drawn)*1000/(t.at(-1)-t[0])).toFixed(1),fps:+(1000*dt.length/(t.at(-1)-t[0])).toFixed(1),p95ms:+dt[Math.floor(dt.length*.95)].toFixed(1),buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],calls:Math.round(calls/t.length),triangles:Math.round(tris/t.length)};
  },view);
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM||undefined,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-webgl']});
  const results=[];
  try{
    for(const [mobile,width,height,dpr,name] of [[false,1366,768,1,'电脑晴昼'],[true,390,844,2,'手机晴昼'],[true,844,390,2,'手机横屏']]){
      const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:dpr,offline:true});
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,290))});
      p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
      await p.goto(url);
      await p.waitForFunction(()=>window.campusInspection,null,{timeout:45000});
      await p.evaluate(()=>campusInspection.ready);
      await p.keyboard.press('Escape');
      await p.waitForSelector('#overture',{state:'detached'});
      const init=await p.evaluate(async()=>{
        for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
        const gl=campusInspection.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
        return {startupWithSkipMs:Math.round(performance.now()),gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)};
      });
      const result={mobile,width,height,dpr,...init,orbit:[]};
      console.log(name,init.startupWithSkipMs);
      await p.screenshot({path:path.join(out,name+'.jpg'),quality:93});
      if(!mobile){
        const jpeg=await p.evaluate(()=>{const c=campusInspection;c.render();return c.renderer.domElement.toDataURL('image/jpeg',.96).split(',')[1];});
        fs.writeFileSync(path.join(out,'晴昼明湖.jpg'),Buffer.from(jpeg,'base64'));
      }
      if(mobile){
        if(await p.locator('#labels-switch').getAttribute('aria-pressed')!=='true')throw Error('Mobile labels missing');
        await p.locator('#wx-button').tap();
        await p.screenshot({path:path.join(out,'天气菜单-'+width+'.jpg'),quality:92});
        await p.locator('[data-wx="petals"]').tap();
        await p.waitForFunction(()=>campusInspection.weather.state.petals>.99);
        await p.locator('#wx-button').tap();await p.locator('[data-wx="clear"]').tap();
        await p.waitForFunction(()=>campusInspection.weather.state.petals===0);
        if(await p.locator('#nav-mode').inputValue()!=='fly')throw Error('Mobile startup');
        const touch=await p.context().newCDPSession(p);
        const before=await p.evaluate(()=>campusInspection.camera.position.y);
        const ascent=await p.locator('#flight-pad [data-key=Space]').boundingBox();
        if(!ascent)throw Error('Mobile ascend button hidden');
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:ascent.x+20,y:ascent.y+20,id:1}]});
        await p.waitForTimeout(325);
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await touch.detach();
        result.touchRise=(await p.evaluate(()=>campusInspection.camera.position.y))-before;
        if(!(result.touchRise>.3))throw Error('Mobile ascent failed');
        await p.locator('.studio-controls summary').tap();
        await p.locator('#layer-city').tap();
        if(await p.evaluate(()=>campusInspection.district.city.visible))throw Error('Mobile city toggle failed');
        await p.locator('#layer-city').tap();
        await p.locator('.studio-controls summary').tap();
        await p.locator('#landmark-view').selectOption('xidong');
        await p.waitForTimeout(1050);
        await p.screenshot({path:path.join(out,name+'-锡东.jpg'),quality:90});
      }
      for(const view of ['central','rail','station','westcity','xidong']){
        const m=await measure(p,view);console.log(JSON.stringify(m));result.orbit.push(m);
      }
      if(process.env.CAMPUS_WEATHER_BENCH==='1'){
        result.weather=[];
        for(const [weather,theme,view] of [['drizzle','night','lake'],['storm','day','runxi'],['mist','dusk','northwest'],['snow','day','central'],['petals','day','lake']]){
          await p.evaluate(([weather,theme])=>{const c=campusInspection;c.lighting(theme);c.weather.choose(weather)},[weather,theme]);
          await p.waitForFunction(()=>!campusInspection.weather.state.transition);
          const motion=await measure(p,view);
          result.weather.push({weather,theme,...motion});
          console.log(weather,theme,view,motion.paintFPS);
        }
      }
      results.push(result);await p.close();
    }
    fs.writeFileSync(path.join(out,'daylight-check.json'),JSON.stringify({scenario:'Offline Chromium on desktop GPU. Emulated mobile viewport, DPR and touch. Moving orbit in smooth mode.',results,errors,requests},null,2));
    if(errors.length+requests.length)throw Error(JSON.stringify([errors,requests]).slice(0,450));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
