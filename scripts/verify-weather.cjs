const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async function verifyWeather(page,out){
 const state=()=>page.evaluate(()=>({weather:campusInspection.weather.state,traffic:campusInspection.district.motor.state,
  train:campusInspection.district.train.userData.distance,theme:document.querySelector('#light-cycle').dataset.theme}));
 const results={cases:[],traffic:{},mobile:[]};
 const button=page.locator('#wx-button'),sound=page.locator('#wx-sound');
 const select=async mode=>{await button.click();await page.locator('[data-wx="'+mode+'"]').click();};
 const settled=()=>page.waitForFunction(()=>!campusInspection.weather.state.transition,undefined,{timeout:10000});
 const initial=await state();
 assert.equal(initial.weather.id,'clear');assert.equal(initial.weather.sound,false);
 assert.equal(initial.weather.particles,0);assert(initial.traffic.cars>0);
 await button.click();await sound.check();assert((await state()).weather.sound);await button.click();
 await page.setViewportSize({width:1500,height:900});
 const shot=async name=>{
   const img=await page.evaluate(()=>{const c=campusInspection,r=c.renderer,ratio=r.getPixelRatio();
     r.setPixelRatio(1);c.render();const v=r.domElement.toDataURL('image/jpeg',.965);r.setPixelRatio(ratio);return v.split(',')[1]});
   assert(img.length>30000);
   fs.writeFileSync(path.join(out,name+'.jpg'),Buffer.from(img,'base64'));
 };
 const cases=[
   ['drizzle','night','lake','天气01-夜景江南细雨',2500],
   ['drizzle','night','runxi','天气01b-路口雨夜',2500],
   ['storm','day','lake','天气02-日景雷阵雨',4500],
   ['mist','dusk','northwest','天气03-黄昏江南薄雾',0],
   ['snow','day','central','天气04-日景冬日飘雪',3000],
   ['petals','day','lake','天气05-日景春季落樱',1500],
   ['petals','day','axis','天气05b-中轴落樱',1500],
   ['snow','night','axis','天气06-夜间雪景',3000],
   ['clear','day','runxi','24-山河路与润锡中路',0]
 ];
 for(const [id,theme,view,file,particles] of cases){
   await page.evaluate(([view,theme])=>{const c=campusInspection;c.lighting(theme);c.go(view,true)},[view,theme]);
   const before=await state();
   if(before.weather.id!==id){
     await select(id);
     await page.waitForTimeout(330);assert((await state()).weather.transition,'weather did not interpolate');
   }
   await settled();await page.waitForTimeout(340);
   const after=await state();
   assert.equal(after.weather.id,id);assert.equal(after.weather.mode,theme);assert.equal(after.theme,theme);
   assert.equal(after.weather.particles,particles);
   if(id==='snow')assert.equal(after.weather.snow,1);
   if(id==='storm'||id==='drizzle')assert(after.weather.wet>.7);
   if(id==='clear')assert.equal(after.weather.wet,0);
   await shot(file);
   if(id==='storm'){
     assert(after.weather.next>0&&after.weather.next<=18);
     await page.waitForFunction(()=>campusInspection.weather.state.flashes>0,null,{timeout:22000});
     results.flash=await state();assert(results.flash.weather.next>7&&results.flash.weather.next<=18);
     await page.waitForTimeout(1700);
   }
   results.cases.push({id,theme,view,file,particles,draws:after.weather.draws});
   console.log('Weather check',id,theme,view,particles);
 }
 await button.click();await sound.uncheck();await button.click();
 const last=await state();assert.equal(last.weather.sound,false);
 assert(last.traffic.travel>initial.traffic.travel&&last.traffic.stopsSeen>0);
 assert.notEqual(initial.train,last.train);
 results.traffic=last.traffic;
 await page.setViewportSize({width:1180,height:740});
 await page.locator('.studio-controls summary').click();
 await page.locator('#render-quality').selectOption('detail');
 await page.locator('.studio-controls summary').click();
 await select('drizzle');await settled();assert.equal((await state()).weather.particles,5000);
 await page.locator('.studio-controls summary').click();
 await page.locator('#render-quality').selectOption('smooth');
 await page.locator('.studio-controls summary').click();
 await select('clear');await settled();
 await page.evaluate(()=>{campusInspection.go('central',true);campusInspection.lighting('day')});
 const input=await page.context().newCDPSession(page);
 await input.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 for(const [width,height] of [[390,844],[844,390]]){
   await page.setViewportSize({width,height});
   await button.click();
   const box=await page.locator('#wx-menu').boundingBox();assert(box&&box.x>=0&&box.y+box.height<=height+1);
   await page.screenshot({path:path.join(out,'天气菜单-'+width+'.jpg'),quality:90});
   await page.locator('[data-wx="snow"]').click();await settled();assert.equal((await state()).weather.id,'snow');
   await select('clear');await settled();
   results.mobile.push([width,height]);
 }
 await page.setViewportSize({width:1180,height:740});
 await input.send('Emulation.setTouchEmulationEnabled',{enabled:false});await input.detach();
 fs.writeFileSync(path.join(out,'weather-check.json'),JSON.stringify(results,null,2));
 return results;
};

