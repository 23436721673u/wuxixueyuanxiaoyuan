// Use a local Playwright installation and a WebGL-capable Chromium executable.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const disabledAssets=new Set(require('../data/lux3d-assets.json').filter(asset=>!asset.used).map(asset=>asset.asset+'.glb'));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM||undefined,args:process.env.CAMPUS_GPU==='hardware'?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist','--force-high-performance-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const root=path.resolve(__dirname,'..'),out=path.join(root,'review');fs.mkdirSync(out,{recursive:true});
  try{
    const page=await browser.newPage({viewport:{width:1180,height:740},offline:true});
    const errors=[],external=[];page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message);});page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,900));}});
    page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
    await page.goto(pathToFileURL(path.join(root,'dist/wuxi-university-sandbox.html')).href);
    await page.waitForFunction(()=>window.campusInspection,{timeout:30000});await page.evaluate(()=>campusInspection.ready);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#overture',{state:'detached'});
    if(await page.locator('#light-cycle').getAttribute('data-theme')!=='day')throw Error('Daylight startup missing');
    const pose=()=>page.evaluate(()=>({p:campusInspection.camera.position.toArray(),q:campusInspection.camera.quaternion.toArray(),mode:campusInspection.navigation.mode}));
    if(await page.locator('#labels-switch').getAttribute('aria-pressed')!=='true'||await page.evaluate(()=>document.documentElement.classList.contains('hide-labels')))throw Error('Labels missing at startup');
    await page.screenshot({path:path.join(out,'默认楼名.jpg'),quality:92});
    await page.locator('#labels-switch').click();
    const initialPose=await pose();
    if(initialPose.mode!=='fly'||await page.locator('#nav-mode').inputValue()!=='fly'||await page.locator('#walk-now').count())throw Error('Default flight mode missing');
    const flight={default:initialPose.mode,pitches:[],vertical:{},clicks:[]};
    // The template caps each physics tick at 50 ms. A wall-clock delay on a
    // slow GPU can end a key press before the camera even reaches the gate.
    const simulate=ms=>page.evaluate(async ms=>{
      let last=await new Promise(requestAnimationFrame);
      const start=last;
      while(ms>0){
        const now=await new Promise(requestAnimationFrame);
        if(now-start>30000)throw Error('Simulation stalled');
        ms-=Math.min(50,now-last);last=now;
      }
    },ms);
    const press=async(key,ms=370)=>{
      await page.keyboard.down(key);
      try{await simulate(ms);}finally{await page.keyboard.up(key);}
    };
    const gap=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
    for(const pitch of [-1.29,1.29]){
      await page.evaluate(pitch=>{
        const c=campusInspection;
        c.camera.position.set(69,180,-36);
        c.controls.target.set(69,180+Math.sin(pitch),-36-Math.cos(pitch));
        c.camera.lookAt(c.controls.target);
      },pitch);
      const before=await pose();await press('w');const after=await pose();
      const deltaY=after.p[1]-before.p[1],travel=gap(after.p,before.p);
      if(Math.abs(deltaY)>1e-5||travel<.35)throw Error('Horizontal flight failed '+JSON.stringify([pitch,deltaY,travel]));
      flight.pitches.push({pitch,deltaY,travel});
    }
    for(const key of ['Space','ShiftLeft','c','q']){
      const before=await pose();await press(key,240);const after=await pose();
      const dy=after.p[1]-before.p[1];flight.vertical[key]=dy;
      if((key==='Space'?dy:-dy)<.35)throw Error('Vertical key failed '+key+' '+dy);
    }
    for(const key of ['ControlLeft','AltLeft']){
      await page.keyboard.down(key);await page.keyboard.down('w');
      if(!(await page.locator('#fly-speed').textContent()).includes('3×'))throw Error('Sprint failed '+key);
      await page.keyboard.up('w');await page.keyboard.up(key);
    }
    await page.keyboard.press('w');await page.keyboard.down('w');
    if(!(await page.locator('#fly-speed').textContent()).includes('3×'))throw Error('Double W failed');
    await page.keyboard.up('w');
    await page.locator('#landmark-view').selectOption('hall');await page.waitForTimeout(1120);
    const afterMenu=await pose();if(afterMenu.mode!=='fly'||gap(initialPose.p,afterMenu.p)<10)throw Error('Preset failed');
    await page.locator('#close-card').click();
    for(const [id,expected] of [['central','图书馆'],['jiuli','九里东韵生活广场']]){
      await page.evaluate(id=>campusInspection.go(id,true),id);
      if(await page.locator('#close-card').isVisible())await page.locator('#close-card').click();
      await page.waitForTimeout(250);
      const before=await pose();
      const xy=await page.evaluate(id=>{
        const c=campusInspection,point=c.camera.position.clone();
        if(id==='central')point.set(.79,17,-44.07);else point.set(-499,6,259);
        point.project(c.camera);return [(point.x+1)*innerWidth/2,(1-point.y)*innerHeight/2];
      },id);
      await page.mouse.click(...xy);await page.waitForTimeout(750);
      const after=await pose(),name=await page.locator('#place-title').textContent();
      const delta=gap(before.p,after.p),angle=gap(before.q,after.q);
      const marked=await page.evaluate(()=>!!campusInspection.scene.getObjectByName('选中轮廓'));
      if(name!==expected||delta>1e-5||angle>1e-5||after.mode!=='fly'||!marked||!await page.locator('#place-card').isVisible())throw Error('Click changed pose or incorrect building '+JSON.stringify({name,delta,angle,marked,xy}));
      flight.clicks.push({name,delta,angle,mode:after.mode,marked});
      await page.screenshot({path:path.join(out,'点选-'+name+'.jpg'),quality:94});
      await page.locator('#isolate-place').click();
      if(!await page.evaluate(()=>campusInspection.scene.getObjectByName('独立建筑观察')?.children.length))throw Error('Selected building not isolated');
      await page.keyboard.press('Escape');
      await page.locator('#goto-place').click();await page.waitForTimeout(1100);
      if(gap(before.p,(await pose()).p)<1||(await pose()).mode!=='fly')throw Error('Go action failed');
      await page.locator('#orbit-place').click();await page.waitForTimeout(110);
      if((await pose()).mode!=='orbit'||!await page.evaluate(()=>campusInspection.controls.autoRotate))throw Error('Orbit action failed');
      await page.keyboard.press('1');
    }
    await page.locator('.search input').fill('九里东韵');
    await page.locator('.neighborhood-results button').first().click();
    if(await page.locator('#place-title').innerText()!=='九里东韵生活广场')throw Error('District search failed');
    await page.evaluate(()=>campusInspection.go('central',true));
    await page.locator('.studio-controls summary').click();await page.locator('#lock-look').check();
    await page.locator('.studio-controls summary').click();
    await page.mouse.click(590,97);
    await page.waitForFunction(()=>!!document.pointerLockElement,null,{timeout:4000});
    const lockPose=await pose();await page.mouse.move(625,173,{steps:4});await page.waitForTimeout(150);
    const turned=await pose();
    if(gap(lockPose.p,turned.p)>.001||gap(lockPose.q,turned.q)<.001)throw Error('Locked look failed');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!document.pointerLockElement,null,{timeout:4000});
    await page.evaluate(()=>{document.querySelector('#lock-look').checked=false;});
    // Wait for Chromium to restore the pointer after leaving relative motion mode.
    await page.waitForTimeout(240);
    await page.mouse.move(520,515);await page.mouse.down({button:'right'});await page.mouse.move(630,484,{steps:5});await page.mouse.up({button:'right'});
    await page.waitForTimeout(110);const rightLook=await pose();
    if(gap(rightLook.p,turned.p)>.001||gap(rightLook.q,turned.q)<.001)throw Error('Right drag failed');
    flight.pointerLock=true;flight.escapeRelease=true;flight.rightDrag=true;flight.districtSearch=true;
    console.log('Flight checks',JSON.stringify(flight));
    await page.evaluate(()=>campusInspection.go('central',true));
    const treesAtGates=await page.evaluate(()=>{
      const bad=[];
      const entries=[[75.9,410.7,0,42],[-317.56,82.5,-1.39,23],[32.68,-443.04,-2.4,17]];
      campusInspection.scene.traverse(o=>{
        if(!o.visible||!o.isInstancedMesh||!(/香樟|银杏|樱花|灌木|垂柳|红枫|滨河/.test(o.name)))return;
        const m=o.instanceMatrix.array;
        for(let i=0;i<o.count;i++)for(const [x,z,a,w] of entries){
          const dx=m[i*16+12]-x,dz=m[i*16+14]-z;
          const u=dx*Math.cos(a)-dz*Math.sin(a),v=dx*Math.sin(a)+dz*Math.cos(a);
          if(Math.abs(u)<w+15&&v>-15&&v<15)bad.push([x,z,u,v]);
        }
      });return bad;
    });
    if(treesAtGates.length)throw Error('Entrance tree obstruction '+JSON.stringify(treesAtGates.slice(0,4)));

    // Inspect the actual indexed render buffers, including parapets and secondary roof structures.
    const districtData=require('../data/xidong.json'), controlsTable=require('../data/xidong-controls.json');
    const geometryAudit=await page.evaluate(({expected,anchors})=>{
      const c=campusInspection, peaks=Array(expected.length).fill(-Infinity);
      let stationHeight=0;
      c.district.city.traverse(o=>{
        if(!o.isMesh)return;
        const p=o.geometry.attributes.position;
        if(o.name.startsWith('无锡东站 · 主站房'))for(let j=0;j<p.count;j++)stationHeight=Math.max(stationHeight,p.getY(j));
        if(!o.userData.parcels)return;
        let first=0;
        for(const [end,id] of o.userData.parcels){
          for(let j=first;j<3*end;j++)peaks[id]=Math.max(peaks[id],p.getY(o.geometry.index.getX(j)));
          first=end*3;
        }
      });
      const maxError=Math.max(...peaks.map((v,i)=>Math.abs(v-expected[i].h)));
      if(!(maxError<.002&&Math.abs(stationHeight-32)<.002))throw Error('Roof cap mismatch '+maxError+' station '+stationHeight);
      const targets=anchors.filter(r=>r[0]).map(([group,id,name,x,n])=>{
        const spot=c.views.find(v=>v.id===id);
        if(!spot||Math.hypot(spot.target[0]-x,spot.target[2]+n)>.001)throw Error('Preset E/N mismatch '+name);
        return id;
      });
      const controls=c.buildings.filter(b=>b.specIndex!=null);
      for(const b of controls){
        if(b.mesh&&Math.abs(b.mesh.userData.h-b.wallM)>.002)throw Error('Stale campus shell '+b.name);
      }
      return {controls:targets.length,campusControlled:controls.length,maxRoofErrorM:maxError,stationHeight,measuredMeshes:peaks.length};
    },{expected:districtData.buildings.map(b=>({h:b.h})),anchors:controlsTable.anchors});
    console.log('geometry',geometryAudit);
    const audit=JSON.parse(fs.readFileSync(path.join(root,'data/xidong-audit.json'),'utf8'));
    const site=await page.evaluate(()=>campusInspection.district.counts);
    if(audit.campusConflicts||site.buildings!==audit.osmBuildings+audit.traced||
       site.stationParts!==3||site.tracks!==32||site.buildings<900)throw Error('City source mismatch');
    if(!await page.locator('#layer-city').isChecked())throw Error('District disabled by default');
    const weather=await require('./verify-weather.cjs')(page,out);
    const regionShots=[
      ['rail','03-京沪高铁与九里河'],['station','02-无锡东站与商务区天际线'],
      ['westlink','04-校园西侧住宅衔接'],['xidong','01-锡东全景鸟瞰3.2km'],
      ['gate','05-南大门近景'],['westgate','06-西门'],['northgate','07-北门'],
      ['jiuli','08-九里东韵生活广场'],['axis','09-礼堂旗杆与中轴'],['stadium','10-体育馆与主体育场'],
      ['terrace','15-看台钢结构'],['island','11-明湖天鹅小屋'],['innovation','12-科教与实训组团'],
      ['dongwang','13-红豆东望'],['shanhe','14-华润山河九里'],
      ['wealth','16-红豆财富广场'],['training','17-产教融合实训基地'],['northwest','18-西北街区与高架'],
      ['westmap','19-西侧校准俯视'],['yunjing','20-美的云璟'],['northrim','21-北侧住宅与学校']
    ];
    const checks=[];
    await page.setViewportSize({width:1728,height:1032});
    for(const [id,name] of regionShots){
      if(await page.locator('#landmark-view option[value="'+id+'"]').count()!==1)throw Error('Missing camera '+id);
      const capture=await page.evaluate(async id=>{
        const c=campusInspection,r=c.renderer,d=c.district;
        c.go(id,true);c.lighting('day');
        const start=d.train.userData.distance;
        await new Promise(resolve=>setTimeout(resolve,500));
        const end=d.train.userData.distance;
        if(Math.abs(end-start)<.01||!Number.isFinite(end)||d.train.children.length!==8)throw Error('Train stalled');
        let shadowDistance=0,casters=0;
        d.city.traverseVisible(o=>{
          if(o.isMesh&&o.castShadow){
            const bounds=o.geometry.boundingSphere;
            shadowDistance=Math.max(shadowDistance,c.camera.position.distanceTo(bounds.center)+bounds.radius);
            casters++;
          }
        });
        if(shadowDistance>600.001)throw Error('Distant city shadow caster');
        const previous=r.getPixelRatio();
        r.setPixelRatio(1);c.render();
        const img=r.domElement.toDataURL('image/jpeg',.966).split(',')[1];
        r.setPixelRatio(previous);
        return {img,id,casters,shadowDistance,trainDistance:end,advanced:Math.abs(end-start)};
      },id);
      const {img,...check}=capture;
      if(img.length<30000)throw Error('Empty district frame '+id);
      fs.writeFileSync(path.join(out,name+'.jpg'),Buffer.from(img,'base64'));checks.push(check);
    }
    await page.setViewportSize({width:1180,height:740});
    await page.evaluate(()=>campusInspection.go('central',true));
    await page.evaluate(async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
    await page.locator('#nav-mode').selectOption('walk');
    if(await page.locator('#nav-mode').inputValue()!=='walk')throw Error('Ground walking takeover failed');
    // Wait for the first ground-level frame, including the near tree shader.
    await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
    const startWalk=await page.evaluate(()=>campusInspection.camera.position.toArray());
    await page.keyboard.down('w');
    await page.waitForFunction(([x,y,z])=>{const p=campusInspection.camera.position;return Math.hypot(p.x-x,p.z-z)>.65;},startWalk,{timeout:4500}).catch(()=>{});
    await page.keyboard.up('w');
    const endWalk=await page.evaluate(()=>campusInspection.camera.position.toArray());
    if(Math.hypot(endWalk[0]-startWalk[0],endWalk[2]-startWalk[2])<.45)throw Error('Free walking did not advance '+JSON.stringify([startWalk,endWalk,await pose()]));
    await page.keyboard.press('3');
    await page.evaluate(()=>campusInspection.lighting('day'));
    await page.evaluate(()=>campusInspection.go('xidong',true));await page.locator('#labels-switch').click();
    await page.waitForTimeout(300);
    flight.visiblePins=await page.locator('.city-pin:visible').allTextContents();
    if(flight.visiblePins.length<11)throw Error('Insufficient labels '+flight.visiblePins.join(','));
    await page.screenshot({path:path.join(out,'周边地标核对.jpg'),quality:95});
    await page.locator('#labels-switch').click();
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
    await renderShot('wealth','night','22-财富广场夜景');
    await renderShot('northwest','dusk','23-西北天际线黄昏');
    await renderShot('gate','night','南门夜景');
    await renderShot('hall','day','礼堂日景');
    await renderShot('library','day','图书馆与明湖日景');
    await renderShot('library','night','图书馆与明湖夜景');
    await renderShot('stadium','day','体育馆与主体育场');
    await renderShot('lake','night','明湖夜景原画');
    await renderShot('hall','dusk','礼堂黄昏',.24);
    await renderShot('axis','dusk','中轴黄昏');
    await renderShot('station','night','锡东商务区夜景');
    await renderShot('all','day','鸟瞰原画');
    const gallery=path.join(out,'landmarks');fs.mkdirSync(gallery,{recursive:true});
    const ids=await page.evaluate(()=>campusInspection.views.filter(x=>!['all','central','axis'].includes(x.id)).map(x=>x.id));
    for(const id of ids){
      const shot=await page.evaluate(async id=>{
        const {renderer,scene,camera,go}=campusInspection, sheet=document.createElement('canvas');
        sheet.width=960;sheet.height=205;const ctx=sheet.getContext('2d');
        for(let i=0;i<3;i++){
          go(id,true,i*2*Math.PI/3);await new Promise(requestAnimationFrame);renderer.render(scene,camera);
          ctx.drawImage(renderer.domElement,0,0,renderer.domElement.width,renderer.domElement.height,320*i,0,320,205);
        }
        return sheet.toDataURL('image/jpeg',.88).split(',')[1];
      },id);
      fs.writeFileSync(path.join(gallery,id+'.jpg'),Buffer.from(shot,'base64'));
    }
    await page.locator('#labels-switch').click();const destinations=await page.locator('.lab-teach').allTextContents();
    for(const name of destinations){
      await page.locator('.search input').fill(name);await page.locator('.resrow').first().click({timeout:4500});
      await page.waitForFunction(name=>document.querySelector('#place-title').textContent===name,name,{timeout:3000});
      await page.locator('#close-card').click();
    }
    await page.locator('#landmark-view').selectOption('lake');await page.locator('#light-cycle').click();
    if(await page.locator('#light-cycle').getAttribute('data-theme')!=='dusk')throw Error('Dusk missing');
    await page.locator('#light-cycle').click();await page.locator('#labels-switch').click();await page.evaluate(()=>campusInspection.go('lake',true));await page.waitForTimeout(950);await page.screenshot({path:path.join(out,'明湖夜景.jpg'),quality:88});
    await page.locator('#light-cycle').click();
    await page.locator('.studio-controls summary').click();
    await page.locator('#layer-city').uncheck();
    if(await page.evaluate(()=>campusInspection.district.city.visible||!campusInspection.district.tracks.visible))throw Error('City hide failed');
    await page.locator('#layer-city').check();
    if(!await page.evaluate(()=>campusInspection.district.city.visible))throw Error('City restore failed');
    for(const id of ['roads','trees','outline','aerial']){const el=page.locator('#layer-'+id);await el.click();await el.click();}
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
    await page.waitForFunction(([e,n])=>{const p=campusInspection.controls.target;return Math.hypot(p.x-e,p.z+n)<.01},chosen.c,{timeout:5500});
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
    if(await page.locator('#fly-speed').textContent()!=='飞行 2×'||Math.hypot(...(await position()).map((v,i)=>v-at[i]))>.1)throw Error('Flight wheel speed failed');
    await page.locator('#nav-mode').selectOption('orbit');
    await page.locator('.studio-controls summary').click();
    for(const mode of ['detail','smooth'])await page.locator('#render-quality').selectOption(mode);
    await page.locator('.studio-controls summary').click();
    await page.evaluate(()=>{campusInspection.go('hall',true);campusInspection.controls.autoRotate=true;});
    await page.evaluate(async()=>{for(let i=0;i<25;i++)await new Promise(requestAnimationFrame);});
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
    await page.keyboard.press('1');if(await page.locator('#nav-mode').inputValue()!=='fly')throw Error('Fly shortcut failed');
    if(await page.locator('#place-card').isVisible())throw Error('Flight controls covered by card');
    const shot=await page.evaluate(()=>{
      const trees=[];campusInspection.scene.traverse(o=>{if(!o.isInstancedMesh||!['樱花','香樟','垂柳','银杏','红枫','灌木'].includes(o.name.split(' · ')[0]))return;
        const a=o.instanceMatrix.array;for(let i=0;i<o.count;i++)trees.push({x:a[i*16+12],z:a[i*16+14],kind:o.name.split(' · ')[0]});});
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
    await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
    if(await page.locator('#nav-mode').inputValue()!=='walk')throw Error('Walk shortcut failed');
    await page.keyboard.down('Shift');await press('w',1050);await page.keyboard.up('Shift');
    const blocked=await position(),clearance=(blocked[0]-x)*Math.sin(a)+(blocked[2]-z)*Math.cos(a);
    if(clearance<2.35||clearance>3.2)throw Error('Gate collision failed: '+clearance);
    await page.keyboard.press('Space');await page.waitForFunction(()=>campusInspection.camera.position.y>2.42,null,{timeout:2500});
    if((await position())[1]<2.4)throw Error('Jump failed');
    await simulate(900);await page.locator('.studio-controls summary').click();await page.locator('#collision').uncheck();await page.locator('.studio-controls summary').click();
    await press('w',700);
    const through=await position();if((through[0]-x)*Math.sin(a)+(through[2]-z)*Math.cos(a)>1.2)throw Error('Collision toggle failed');
    await setApproach();await page.locator('.studio-controls summary').click();await page.locator('#collision').check();await page.locator('.studio-controls summary').click();
    await cameraShot('地面步行漫游',[76,2.27,394],[76,3,245]);
    await page.keyboard.press('3');if(await page.locator('#nav-mode').inputValue()!=='orbit')throw Error('Orbit shortcut failed');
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
    // Simulate an entire round trip on the live train. Project every car onto
    // the original polyline independently of the train's interpolation routine.
    const main=JSON.parse(fs.readFileSync(path.join(root,'data/xidong.json'),'utf8')).main;
    const trainCycle=await page.evaluate(points=>{
      const c=campusInspection,d=c.district,train=d.train;
      let total=0;
      const segments=points.slice(1).map(([x,y],i)=>{
        const [x0,y0]=points[i],dx=x-x0,dy=y-y0,len=Math.hypot(dx,dy),offset=total;
        total+=len;
        return {x0,y0,dx,dy,len,offset};
      });
      const dt=.5,step=dt*23,steps=Math.ceil(2*total/step);
      let previous=train.userData.distance,turns=0,dir=0,error=0;
      for(let j=0;j<steps;j++){
        d.update(c.camera,dt,false,false);
        const s=train.userData.distance,change=s-previous;
        if(!Number.isFinite(s)||Math.abs(change)>step+.0001)throw Error('Unexpected EMU speed');
        if(dir&&change*dir<0)turns++;
        if(change)dir=Math.sign(change);
        previous=s;
        train.children.forEach((car,k)=>{
          const x=car.position.x,y=-car.position.z;
          let best=Infinity,arc=0;
          for(const seg of segments){
            const {x0,y0,dx,dy,len,offset}=seg;
            const t=Math.min(1,Math.max(0,((x-x0)*dx+(y-y0)*dy)/(len*len)));
            const dist=Math.hypot(x-x0-t*dx,y-y0-t*dy);
            if(dist<best){best=dist;arc=offset+t*len;}
          }
          error=Math.max(error,best,Math.abs(arc-(s+87.5-k*25)),Math.abs(car.position.y-(12+.01)));
        });
      }
      if(!(error<.001)||turns<2)throw Error('EMU alignment or reversal failed');
      return {trackMetres:+total.toFixed(1),cars:train.children.length,samples:steps,turns,maxErrorMetres:+error.toFixed(7)};
    },main);
    const result={weather,geometryAudit,flight,treesAtGates,site,checks,trainCycle,overviewOnEntry:true,nightWalk,defaultLighting:'day',gateClearanceMetres:clearance,walkJump:true,collisionToggle:true,modes:['orbit','walk','fly'],flightWheelMultiplier:2,models,views:ids,destinations,errors,external,inspectionCounts,isolatedMeshes,buildingOptions:rows.length,closeOrbitMetres:closeDistance,freeLookStationary:true,qualityModes:true,touchOrbit:true,pinchZoom:true,layerSwitches:['city','roads','trees','outline','aerial'],orbitFrame:frame};fs.writeFileSync(path.join(out,'browser-check.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
    if(errors.length||external.length)process.exitCode=1;
    else{
      await page.close();
      const touchReport=await require('./verify-touch.cjs')(browser);
      console.log('Landscape viewports verified:',touchReport.sizes.length);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
