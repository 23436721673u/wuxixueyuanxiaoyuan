// Exercise the production offline build with independent fingers, not mouse drags.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs');
const root=path.join(__dirname,'..'),out=path.join(root,'review');

async function verify(browser){
  fs.mkdirSync(out,{recursive:true});
  const page=await browser.newPage({offline:true,hasTouch:true,isMobile:true,deviceScaleFactor:2,
    viewport:{width:390,height:844}});
  const report={gestures:[],sizes:[],errors:[],external:[]};
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,250));});
  page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url());});
  const dev=await page.context().newCDPSession(page);
  const touch=(type,...touchPoints)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints});
  const pose=()=>page.evaluate(()=>{
    const {camera}=campusInspection;
    return {p:camera.position.toArray(),q:camera.quaternion.toArray(),dir:camera.getWorldDirection(camera.position.clone()).toArray()};
  });
  const center=async (selector,id=1)=>{
    const box=await page.locator(selector).boundingBox();
    assert(box,selector);return {x:box.x+box.width/2,y:box.y+box.height/2,id};
  };
  const wait=ms=>page.waitForTimeout(ms);
  const snap=name=>page.screenshot({path:path.join(out,name+'.jpg'),quality:94});
  const gap=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
  const enter=()=>page.evaluate(()=>campusInspection.go('central',true));
  try{
    await page.goto(pathToFileURL(path.join(root,'dist/wuxi-university-sandbox.html')).href);
    await page.waitForSelector('#o-enter',{timeout:65000});
    assert(await page.evaluate(()=>document.querySelector('#overture').clientWidth===844));
    await page.locator('#o-enter').tap();
    await page.waitForSelector('#overture',{state:'detached'});
    assert.equal(await page.locator('#nav-mode').inputValue(),'fly');
    if(await page.evaluate(()=>!!document.fullscreenElement))await page.evaluate(()=>document.exitFullscreen());
    for(const [width,height] of [[390,844],[844,390],[568,320],[667,375],[430,932],[932,430]]){
      await page.setViewportSize({width,height});await wait(230);
      const turned=height>width,W=Math.max(width,height),H=Math.min(width,height);
      const result=await page.evaluate(()=>{
        const nodes=['#joystick','#pad-boost','[data-lift="1"]','[data-lift="-1"]','#nav-mode','#landmark-view',
          '.studio-controls summary','#replay-opening','.search','.map-tools','.topbar .iconbtn:last-child'];
        const boxes=nodes.map(s=>document.querySelector(s).getBoundingClientRect());
        for(const [i,r] of boxes.entries()){
          if(!r.width||r.x<-.1||r.y<-.1||r.right>innerWidth+.1||r.bottom>innerHeight+.1)throw Error('Off screen '+nodes[i]);
          for(let j=0;j<i;j++){
            const b=boxes[j];
            if(Math.min(r.right,b.right)-Math.max(r.left,b.left)>1&&Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>1)throw Error('Overlap '+nodes[i]+' / '+nodes[j]);
          }
        }
        return {w:document.body.clientWidth,h:document.body.clientHeight,aspect:campusInspection.camera.aspect};
      });
      assert.equal(result.w,W);assert.equal(result.h,H);assert(Math.abs(result.aspect-W/H)<.01);
      report.sizes.push({width,height,...result});
      if(W!==844)continue;
      await enter();await wait(270);
      await snap(turned?'手机锁屏横向适配':'手机横屏摇杆');
      const screen=(x,y,id)=>turned?{x:H-y,y:x,id}:{x,y,id};
      const point=await page.evaluate(()=>{
        const c=campusInspection.camera,pt=c.position.clone().set(.79,17,-44.07).project(c);
        return [(pt.x+1)*document.body.clientWidth/2,(1-pt.y)*document.body.clientHeight/2];
      });
      const pick=screen(...point,1);
      await page.locator('#labels-switch').tap();
      const initial=await pose();
      await page.touchscreen.tap(pick.x,pick.y);await wait(160);
      assert.equal(await page.locator('#place-title').textContent(),'图书馆');
      assert(gap(initial.p,(await pose()).p)<1e-5);
      const liftBox=await page.locator('[data-lift="1"]').boundingBox();
      const cardBox=await page.locator('#place-card').boundingBox();
      assert(turned?cardBox.x>liftBox.x+liftBox.width:cardBox.y+cardBox.height<liftBox.y);
      await page.locator('#close-card').tap();
      await page.locator('#labels-switch').tap();
      const stick=await center('#joystick'),forward={...stick,x:stick.x+(turned?44:0),y:stick.y-(turned?0:44)};
      await touch('touchStart',stick);await touch('touchMove',forward);
      await wait(360);
      const moved=await pose(),dy=moved.p[1]-initial.p[1],travel=gap(moved.p,initial.p);
      assert(Math.abs(dy)<.001&&travel>.4,'Horizontal stick movement');
      assert(moved.p.reduce((a,x,i)=>a+(x-initial.p[i])*initial.dir[i],0)>0,'Stick direction');
      await touch('touchStart',forward,screen(540,223,2));
      await touch('touchMove',forward,screen(607,223,2));await wait(220);
      const looking=await pose();
      assert(gap(looking.q,moved.q)>.03&&gap(moved.p,looking.p)>.2,'Simultaneous move/look');
      assert(Math.abs(looking.dir[1]-moved.dir[1])<.001,'Horizontal swipe must yaw');
      const up=await center('[data-lift="1"]',3);
      await touch('touchStart',forward,screen(607,223,2),up);await wait(350);
      const lifted=await pose();assert(lifted.p[1]>looking.p[1]+.35,'Three-finger ascent');
      await touch('touchEnd');
      const released=await pose();await wait(300);
      assert(gap(released.p,(await pose()).p)<1e-5,'Movement after release');
      await touch('touchStart',await center('[data-lift="-1"]'));await wait(320);
      await touch('touchEnd');const down=await pose();
      assert(down.p[1]<released.p[1]-.3,'Descent');
      await page.locator('#pad-boost').tap();assert.equal(await page.locator('#pad-boost').getAttribute('aria-pressed'),'true');
      await touch('touchStart',stick);await touch('touchMove',forward);await wait(240);
      await touch('touchCancel');await wait(100);
      const stopped=await pose();await wait(270);
      assert(gap(stopped.p,(await pose()).p)<1e-5,'Movement after cancellation');
      if(turned){
        await page.locator('#nav-mode').tap();
        await page.locator('#landscape-picker button').filter({hasText:'地面步行'}).tap();
        assert.equal(await page.locator('#nav-mode').inputValue(),'walk');
      }else await page.locator('#nav-mode').selectOption('walk');
      await wait(240);
      assert.equal(await page.locator('#pad-boost').getAttribute('aria-pressed'),'false');
      const beforeJump=await pose();await page.locator('#pad-jump').tap();await wait(300);
      assert((await pose()).p[1]>beforeJump.p[1]+.12,'Jump');
      if(!turned)await snap('手机横屏步行');
      await page.locator('#nav-mode').selectOption('orbit');
      assert(await page.locator('#flight-pad').isHidden());await enter();await wait(240);
      const orbitBefore=await pose();
      await touch('touchStart',screen(410,262,1));await touch('touchMove',screen(460,262,1));await touch('touchEnd');await wait(250);
      const orbitAfter=await pose();
      assert(gap(orbitBefore.p,orbitAfter.p)>1&&Math.abs(orbitAfter.p[1]-orbitBefore.p[1])<.1,'Orbit direction');
      await page.locator('#nav-mode').selectOption('fly');await enter();
      report.gestures.push({width,height,dy,travel,yaw:gap(looking.q,moved.q),rise:lifted.p[1]-looking.p[1],fall:down.p[1]-released.p[1]});
      console.log('Touch OK',width,height);
    }
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
    fs.writeFileSync(path.join(out,'touch-check.json'),JSON.stringify(report,null,2));
    return report;
  }catch(error){
    console.error(report);await snap('触控检查暂停');throw error;
  }finally{await page.close();}
}
module.exports=verify;
if(require.main===module)(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CAMPUS_CHROMIUM||undefined,
    args:process.env.CAMPUS_GPU==='hardware'?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist','--force-high-performance-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{console.log(await verify(browser));}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
