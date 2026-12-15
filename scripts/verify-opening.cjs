const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('assert');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM,args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']});
 try{
 const p=await b.newPage({offline:true,viewport:{width:1280,height:720}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const session=await p.context().newCDPSession(p),frames=[];
 session.on('Page.screencastFrame',e=>{
  session.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{});
  frames.push([e.metadata.timestamp,e.data]);
 });
 await session.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1280,maxHeight:720,everyNthFrame:1});
 await p.goto(require('url').pathToFileURL(path.resolve('dist/wuxi-university-sandbox.html')).href);
 await p.waitForSelector('#o-enter',{state:'visible',timeout:25000});
 await p.waitForTimeout(2100);
 assert(await p.evaluate(()=>!document.querySelector('#tour')));
 console.log('standby',frames.length);
 await p.locator('#o-enter').click();
 await p.waitForSelector('#overture',{state:'detached'});
 const pose=()=>p.evaluate(()=>[...campusInspection.camera.position.toArray(),...campusInspection.camera.quaternion.toArray()]);
 const start=await pose();
 assert(await p.evaluate(()=>document.querySelector('#labels-switch').getAttribute('aria-pressed')==='true'&&!document.documentElement.classList.contains('hide-labels')&&campusInspection.camera.position.distanceTo(campusInspection.controls.target)<950));
 console.log('labels',await p.locator('.map-label').count());
 await p.waitForTimeout(2000);
 assert.deepStrictEqual(await pose(),start);
 await p.screenshot({path:'review/进入校园全景.jpg',quality:94});
 assert(await p.evaluate(()=>document.querySelector('#landmark-view').value==='central'));
 await session.send('Page.stopScreencast');
 fs.mkdirSync('.build/frames',{recursive:true});
 frames.forEach(([t,data],i)=>fs.writeFileSync('.build/frames/'+i+'.jpg',Buffer.from(data,'base64')));
 fs.writeFileSync('.build/frames/index.json',JSON.stringify(frames.map(f=>f[0])));
 console.log('frames',frames.length);
 await p.locator('#replay-opening').click();
 await p.waitForSelector('#overture');
 await p.keyboard.press('Escape');await p.waitForSelector('#overture',{state:'detached'});
 assert(await p.evaluate(()=>!document.querySelector('#record-tour')));
 await p.locator('#nav-mode').selectOption('walk');
 await p.locator('#replay-opening').click();
 await p.locator('#o-skip').click();await p.waitForSelector('#overture',{state:'detached'});
 assert(await p.evaluate(()=>campusInspection.navigation.mode==='fly'));
 assert.deepEqual(errors,[]);
 console.log('Replay, skip, Esc verified');
 }finally{await b.close()}
})();
