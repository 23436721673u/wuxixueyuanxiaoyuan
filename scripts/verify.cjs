// Use a local Playwright installation and a WebGL-capable Chromium executable.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const disabledAssets=new Set(require('../data/lux3d-assets.json').filter(asset=>!asset.used).map(asset=>asset.asset+'.glb'));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM||undefined,args:process.env.CAMPUS_GPU==='hardware'?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const root=path.resolve(__dirname,'..'),out=path.join(root,'review');fs.mkdirSync(out,{recursive:true});
  try{
    const page=await browser.newPage({viewport:{width:1180,height:740},offline:true});
    const errors=[],external=[];page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message);});page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,900));}});
    page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
    await page.goto(pathToFileURL(path.join(root,'dist/wuxi-university-sandbox.html')).href);
    await page.waitForFunction(()=>window.campusInspection,{timeout:30000});await page.evaluate(()=>campusInspection.ready);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#overture',{state:'detached'});
    if(await page.locator('#light-cycle').getAttribute('data-theme')!=='night')throw Error('Night startup missing');
    await page.locator('#walk-now').click();
    if(await page.locator('#nav-mode').inputValue()!=='walk')throw Error('Ground walking takeover failed');
    const startWalk=await page.evaluate(()=>campusInspection.camera.position.toArray());
    await page.keyboard.down('w');await page.waitForTimeout(550);await page.keyboard.up('w');
    const endWalk=await page.evaluate(()=>campusInspection.camera.position.toArray());
    if(Math.hypot(endWalk[0]-startWalk[0],endWalk[2]-startWalk[2])<.45)throw Error('Free walking did not advance');
    await page.keyboard.press('1');
    await page.evaluate(()=>campusInspection.lighting('day'));
    const models=await page.evaluate(()=>campusInspection.models);console.log('models',models);
    if(Object.values(models).some(v=>v!=='ready')||Object.keys(models).length!==fs.readdirSync(path.join(root,'assets/web')).filter(x=>x.endsWith('.glb')&&!disabledAssets.has(x)).length)throw Error('Missing model');
    if(await page.locator('#labels-switch').getAttribute('aria-pressed')==='true')await page.locator('#labels-switch').click();
    for(const [id,title] of [['all','校园鸟瞰'],['axis','中轴线'],['gate','南门'],['hall','礼堂正面'],['library','图书馆环廊'],['west','思源楼庭院']]){
      await page.evaluate(id=>campusInspection.go(id,true),id);await page.waitForTimeout(300);
      await page.screenshot({path:path.join(out,title+'.jpg'),quality:88});
    }
    // Capture presentation frames from the live canvas alongside the interaction screenshots.
    async function renderShot(id,theme,name,offset=0){
      const data=await page.evaluate(async({id,theme,offset})=>{
        const c=campusInspection;c.lighting(theme);c.go(id,true,offset);
        await new Promise(r=>setTimeout(r,950));
        c.render();return c.renderer.domElement.toDataURL('image/jpeg',.96).split(',')[1];
      },{id,theme,offset});
      fs.writeFileSync(path.join(out,name+'.jpg'),Buffer.from(data,'base64'));
    }
    await renderShot('library','day','图书馆与明湖日景');
    await renderShot('library','night','图书馆与明湖夜景');
    await renderShot('stadium','day','体育馆与主体育场');
    await renderShot('lake','night','明湖夜景原画');
    await renderShot('hall','dusk','礼堂黄昏',.24);
    await renderShot('axis','dusk','中轴黄昏');
    await renderShot('all','day','鸟瞰原画');
    const gallery=path.join(out,'landmarks');fs.mkdirSync(gallery,{recursive:true});
    const ids=await page.evaluate(()=>campusInspection.views.filter(x=>!['all','central','axis'].includes(x.id)).map(x=>x.id));
    for(const id of ids){
      const shot=await page.evaluate(async id=>{
        const {renderer,scene,camera,go}=campusInspection, sheet=document.createElement('canvas');
        sheet.width=960;sheet.height=205;const ctx=sheet.getContext('2d');
        for(let i=0;i<3;i++){
          go(id,true,i*2*Math.PI/3);renderer.render(scene,camera);
          ctx.drawImage(renderer.domElement,0,0,renderer.domElement.width,renderer.domElement.height,320*i,0,320,205);
        }
        return sheet.toDataURL('image/jpeg',.88).split(',')[1];
      },id);
      fs.writeFileSync(path.join(gallery,id+'.jpg'),Buffer.from(shot,'base64'));
    }
    await page.locator('#labels-switch').click();const destinations=await page.locator('.lab-teach').allTextContents();
    for(const name of destinations){
      await page.locator('.search input').fill(name);await page.locator('.resrow').first().click();
      if(await page.locator('.sheet h2').innerText()!==name)throw Error('Focus failed '+name);
      await page.locator('.sheet button').click();
    }
    await page.locator('#landmark-view').selectOption('lake');await page.locator('#light-cycle').click();
    if(await page.locator('#light-cycle').getAttribute('data-theme')!=='dusk')throw Error('Dusk missing');
    await page.locator('#light-cycle').click();await page.locator('#labels-switch').click();await page.evaluate(()=>campusInspection.go('lake',true));await page.waitForTimeout(950);await page.screenshot({path:path.join(out,'明湖夜景.jpg'),quality:88});
    await page.locator('#light-cycle').click();
    await page.locator('.studio-controls summary').click();for(const id of ['roads','trees','outline','aerial']){const el=page.locator('#layer-'+id);await el.click();await el.click();}
    await page.locator('.studio-controls summary').click();await page.locator('#nav-mode').selectOption('fly');
    const position=()=>page.evaluate(()=>campusInspection.camera.position.toArray());
    const before=await position();await page.keyboard.down('KeyW');await page.waitForTimeout(650);await page.keyboard.up('KeyW');
    if(JSON.stringify(before)===JSON.stringify(await position()))throw Error('Free flight did not move');await page.locator('#nav-mode').selectOption('orbit');
    await page.evaluate(()=>campusInspection.go('all',true));
    if(await page.locator('#tour,#record-tour,#show-plan,#plan,#resume-tour').count())throw Error('Obsolete controls found');
    await page.setViewportSize({width:390,height:844});
    const dev=await page.context().newCDPSession(page);
    await dev.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    const touch=(type,points)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    const initial=await position();
    await touch('touchStart',[{x:165,y:420}]);await touch('touchMove',[{x:220,y:447}]);await touch('touchEnd',[]);
    await page.waitForTimeout(160);
    if(JSON.stringify(initial)===JSON.stringify(await position()))throw Error('Touch orbit failed');
    const distance=()=>page.evaluate(()=>campusInspection.camera.position.distanceTo(campusInspection.controls.target));
    const r0=await distance();await touch('touchStart',[{x:120,y:450,id:1},{x:210,y:450,id:2}]);
    await touch('touchMove',[{x:88,y:450,id:1},{x:239,y:450,id:2}]);await touch('touchEnd',[]);await page.waitForTimeout(180);
    if(Math.abs(await distance()-r0)<1)throw Error('Pinch zoom failed');
    await dev.send('Emulation.setTouchEmulationEnabled',{enabled:false});await dev.detach();
    await page.setViewportSize({width:1180,height:740});
    const rows=JSON.parse(fs.readFileSync(path.join(root,'data/buildings.json'),'utf8'));
    if(await page.locator('#landmark-view optgroup option').count()!==rows.length)throw Error('Building list incomplete');
    const chosen=rows.find(b=>b.name==='思齐楼'),id='building-'+chosen.i;
    const inspectionCounts=await page.evaluate(()=>{
      const picker=document.querySelector('#landmark-view'),button=document.querySelector('#isolate-place'),out={};
      for(const opt of picker.querySelectorAll('optgroup option')){
        picker.value=opt.value;picker.dispatchEvent(new Event('change'));button.click();
        const stage=campusInspection.scene.getObjectByName('独立建筑观察');
        if(!stage?.children.length)throw Error('Empty building: '+opt.text);
        out[opt.text]=stage.children.length;button.click();
      }
      return out;
    });
    await page.locator('#landmark-view').selectOption(id);await page.waitForTimeout(950);
    const pivot=()=>page.evaluate(()=>campusInspection.controls.target.toArray());
    const pivot0=await pivot();
    if(Math.hypot(pivot0[0]-chosen.c[0],pivot0[2]+chosen.c[1])>.5)throw Error('Wrong orbit centre');
    await page.locator('#isolate-place').click();
    const isolatedMeshes=await page.evaluate(()=>campusInspection.scene.getObjectByName('独立建筑观察')?.children.length);
    if(!(isolatedMeshes>3))throw Error('Isolated facade pieces missing');
    await page.screenshot({path:path.join(out,'单栋观察.jpg'),quality:88});
    await page.keyboard.press('Escape');
    if(await page.locator('html').evaluate(el=>el.classList.contains('isolating')))throw Error('Campus was not restored');
    const prior=await position();await page.mouse.move(550,360);await page.mouse.down();await page.mouse.move(710,375,{steps:10});await page.mouse.up();await page.waitForTimeout(400);
    if(JSON.stringify(prior)===JSON.stringify(await position())||Math.hypot(...(await pivot()).map((v,i)=>v-pivot0[i]))>.2)throw Error('Building orbit failed');
    for(let i=0;i<16;i++)await page.mouse.wheel(0,-280);
    await page.waitForTimeout(400);const closeDistance=await distance();
    if(closeDistance>=22)throw Error('Close inspection is restricted '+closeDistance);
    await page.locator('#nav-mode').selectOption('fly');const at=await position();await page.mouse.move(480,310);await page.mouse.down();await page.mouse.move(610,470,{steps:8});await page.mouse.up();
    await page.waitForTimeout(220);
    if(Math.hypot(...(await position()).map((v,i)=>v-at[i]))>.1)throw Error('Free look displaced the camera');
    await page.mouse.wheel(0,-180);await page.waitForTimeout(200);
    if(await page.locator('#fly-speed').textContent()!=='2×'||Math.hypot(...(await position()).map((v,i)=>v-at[i]))>.1)throw Error('Flight wheel speed failed');
    await page.locator('#nav-mode').selectOption('orbit');
    await page.locator('.studio-controls summary').click();
    for(const mode of ['detail','smooth'])await page.locator('#render-quality').selectOption(mode);
    await page.locator('.studio-controls summary').click();
    await page.evaluate(()=>{campusInspection.go('hall',true);campusInspection.controls.autoRotate=true;});
    const frame=await page.evaluate(async()=>{const gl=campusInspection.renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');const stamps=[];for(let i=0;i<80;i++)stamps.push(await new Promise(requestAnimationFrame));const ms=(stamps.at(-1)-stamps[5])/(stamps.length-6);return {gpu:gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,meanMs:ms,fps:1000/ms};});
    const gates=JSON.parse(fs.readFileSync(path.join(root,'data/campus-roads.json'),'utf8')).gates;
    for(const [id,title] of [['westgate','西门视角'],['northgate','北门视角']])await renderShot(id,'day',title);
    async function cameraShot(name,eye,target){
      await page.evaluate(async({eye,target})=>{const c=campusInspection;c.controls.autoRotate=false;c.camera.position.fromArray(eye);c.controls.target.fromArray(target);c.camera.lookAt(c.controls.target);c.controls.update();await new Promise(requestAnimationFrame);},{eye,target});
      await page.waitForTimeout(200);await page.screenshot({path:path.join(out,name+'.jpg'),quality:90});
    }
    await renderShot('all','day','建筑分区色彩全景');
    await cameraShot('主干道与支路俯瞰',[85,980,160],[85,0,20]);
    await page.evaluate(()=>campusInspection.go('axis',true));
    await page.keyboard.press('3');if(await page.locator('#nav-mode').inputValue()!=='fly')throw Error('Fly shortcut failed');
    if(await page.locator('#place-card').isVisible())throw Error('Flight controls covered by card');
    const shot=await page.evaluate(()=>{
      const trees=[];campusInspection.scene.traverse(o=>{if(!o.isInstancedMesh||!['樱花','香樟','垂柳','银杏','红枫','灌木'].includes(o.name))return;
        const a=o.instanceMatrix.array;for(let i=0;i<o.count;i++)trees.push({x:a[i*16+12],z:a[i*16+14],kind:o.name});});
      let best=-Infinity,view;
      for(const tree of trees.filter(t=>t.kind==='樱花'))for(let k=0;k<12;k++){
        const a=k*Math.PI/6,x=tree.x+Math.sin(a)*16,z=tree.z+Math.cos(a)*16;
        let clearance=18;for(const t of trees){if(t===tree)continue;
          for(const f of [1,.65,.35])clearance=Math.min(clearance,Math.hypot(t.x-(tree.x*(1-f)+x*f),t.z-(tree.z*(1-f)+z*f))+(1-f)*4);}
        if(clearance>best&&!campusInspection.navigation.collision.contact({x,y:6,z})){best=clearance;view=[[x,5.5,z],[tree.x,4.3,tree.z]];}
      }return view;
    });await cameraShot('近景精细树种',...shot);
    const [gx,gz]=gates.westgate,a=-1.39,x=gx-6*Math.cos(a),z=gz+6*Math.sin(a);
    const setApproach=async()=>{await page.evaluate(({x,z,a})=>{const c=campusInspection;c.camera.position.set(x+6*Math.sin(a),2.27,z+6*Math.cos(a));c.controls.target.set(x,2.27,z);c.camera.lookAt(c.controls.target);}, {x,z,a});};
    await setApproach();await page.keyboard.press('2');
    if(await page.locator('#nav-mode').inputValue()!=='walk')throw Error('Walk shortcut failed');
    await page.keyboard.down('Shift');await page.keyboard.down('w');await page.waitForTimeout(1050);await page.keyboard.up('w');await page.keyboard.up('Shift');
    const blocked=await position(),clearance=(blocked[0]-x)*Math.sin(a)+(blocked[2]-z)*Math.cos(a);
    if(clearance<2.35||clearance>3.2)throw Error('Gate collision failed: '+clearance);
    await page.keyboard.press('Space');await page.waitForTimeout(110);
    if((await position())[1]<2.4)throw Error('Jump failed');
    await page.waitForTimeout(900);await page.locator('.studio-controls summary').click();await page.locator('#collision').uncheck();await page.locator('.studio-controls summary').click();
    await page.keyboard.down('w');await page.waitForTimeout(700);await page.keyboard.up('w');
    const through=await position();if((through[0]-x)*Math.sin(a)+(through[2]-z)*Math.cos(a)>1.2)throw Error('Collision toggle failed');
    await setApproach();await page.locator('.studio-controls summary').click();await page.locator('#collision').check();await page.locator('.studio-controls summary').click();
    await cameraShot('地面步行漫游',[76,2.27,394],[76,3,245]);
    await page.keyboard.press('1');if(await page.locator('#nav-mode').inputValue()!=='orbit')throw Error('Orbit shortcut failed');
    await page.evaluate(()=>{campusInspection.lighting('night');campusInspection.go('axis',true);campusInspection.controls.autoRotate=false;});
    await page.keyboard.press('2');
    await page.evaluate(()=>{const c=campusInspection;c.camera.position.set(56,2.27,376);c.controls.target.set(56,2.27,310);c.camera.lookAt(c.controls.target);});
    await page.keyboard.down('w');
    const nightWalk=await page.evaluate(async()=>{
      const c=campusInspection,from=c.camera.position.clone(),stamps=[];
      for(let i=0;i<100;i++)stamps.push(await new Promise(requestAnimationFrame));
      const intervals=stamps.slice(11).map((v,i)=>v-stamps[i+10]).sort((a,b)=>a-b),mean=intervals.reduce((a,b)=>a+b)/intervals.length;
      return {fps:1000/mean,p95Ms:intervals[Math.floor(intervals.length*.95)],travelMetres:from.distanceTo(c.camera.position),eyeY:c.camera.position.y,renderWidth:c.renderer.domElement.width,renderHeight:c.renderer.domElement.height};
    });
    await page.keyboard.up('w');
    if(nightWalk.travelMetres<1||nightWalk.eyeY<1.7)throw Error('Night walking failed');
    await page.screenshot({path:path.join(out,'夜间地面自由漫游.jpg'),quality:92});
    await page.keyboard.press('1');
    const result={overviewOnEntry:true,nightWalk,defaultLighting:'night',gateClearanceMetres:clearance,walkJump:true,collisionToggle:true,modes:['orbit','walk','fly'],flightWheelMultiplier:2,models,views:ids,destinations,errors,external,inspectionCounts,isolatedMeshes,buildingOptions:rows.length,closeOrbitMetres:closeDistance,freeLookStationary:true,qualityModes:true,touchOrbit:true,pinchZoom:true,layerSwitches:['roads','trees','outline','aerial'],orbitFrame:frame};fs.writeFileSync(path.join(out,'browser-check.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
    if(errors.length||external.length)process.exitCode=1;
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
