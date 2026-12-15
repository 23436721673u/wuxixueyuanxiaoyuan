// The scene always has landscape coordinates on phones, even when the browser
// keeps its viewport portrait. A single transform covers the canvas and its UI.
export const screenSpace={mobile:false,turned:false,width:0,height:0};

export function setupScreen(){
  const root=document.documentElement;
  const coarse=matchMedia('(pointer:coarse)');
  function size(){
    const w=innerWidth,h=innerHeight;
    const phone=coarse.matches||navigator.maxTouchPoints>0&&Math.min(w,h)<=540;
    const turned=phone&&h>w;
    Object.assign(screenSpace,{mobile:phone,turned,width:turned?h:w,height:turned?w:h});
    root.classList.toggle('touch-campus',phone);
    root.classList.toggle('turned',turned);
    root.style.setProperty('--play-w',screenSpace.width+'px');
    root.style.setProperty('--play-h',screenSpace.height+'px');
  }
  size();
  setupTurnedPicker();
  addEventListener('resize',size);
  coarse.addEventListener('change',size);
  addEventListener('pageshow',size);

  const toggle=document.querySelector('#touch-fullscreen');
  const supported=document.fullscreenEnabled&&root.requestFullscreen;
  toggle.hidden=!supported;
  async function fullscreen(){
    if(!supported||!screenSpace.mobile)return;
    try{
      if(!document.fullscreenElement)await root.requestFullscreen({navigationUI:'hide'});
      if(document.fullscreenElement)await screen.orientation?.lock?.('landscape');
    }catch{
      // The rotated layout is already usable in WebViews without orientation lock.
    }
  }
  document.addEventListener('fullscreenchange',()=>{
    toggle.textContent=document.fullscreenElement?'退出全屏':'全屏显示';
    size();
  });
  toggle.onclick=()=>{
    toggle.closest('details').open=false;
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    else fullscreen();
  };
  // Request fullscreen in the same activation as entering the scene, never on
  // a joystick press or while the user is interacting with another control.
  document.addEventListener('click',function enter(event){
    if(!event.target.closest('#overture'))return;
    document.removeEventListener('click',enter,true);
    if(screenSpace.mobile&&screen.orientation?.lock)fullscreen();
  },true);
}

// A native select popup belongs to the OS and would still appear sideways in
// a locked WebView. Keep the existing selects as the source of truth.
function setupTurnedPicker(){
  const sheet=document.createElement('div'),list=document.createElement('div');
  sheet.id='landscape-picker';sheet.hidden=true;
  list.setAttribute('role','group');
  sheet.append(list);document.body.append(sheet);
  function dismiss(){sheet.hidden=true;list.replaceChildren();}
  addEventListener('resize',dismiss);
  addEventListener('keydown',e=>{if(e.key==='Escape')dismiss();});
  sheet.onclick=e=>{if(e.target===sheet)dismiss();};
  function open(e){
    const select=e.target;
    if(!screenSpace.turned||!select.matches('select')||select.disabled)return;
    e.preventDefault();
    const fragment=document.createDocumentFragment();
    list.setAttribute('aria-label',select.getAttribute('aria-label')||'画质');
    for(const opt of select.options){
      const button=document.createElement('button');
      button.textContent=opt.text;
      button.setAttribute('aria-pressed',String(opt.selected));
      button.onclick=()=>{
        dismiss();select.value=opt.value;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      };
      fragment.append(button);
    }
    list.replaceChildren(fragment);sheet.hidden=false;
    const current=list.children[select.selectedIndex];
    if(current)list.scrollTop=current.offsetTop-list.clientHeight*.4;
  }
  for(const select of document.querySelectorAll('#landmark-view,#nav-mode,#render-quality')){
    select.addEventListener('touchstart',open,{passive:false});
    select.addEventListener('mousedown',open);
  }
}

export function canvasPoint(event,rect){
  const u=(event.clientX-rect.left)/rect.width,v=(event.clientY-rect.top)/rect.height;
  return screenSpace.turned?[v,1-u]:[u,v];
}

export function setupPad({canvas,manualControl,jump,refresh}){
  const pad=document.querySelector('#flight-pad'),stick=pad.querySelector('#joystick');
  const knob=stick.querySelector('.stick-knob'),boost=pad.querySelector('#pad-boost');
  const input={x:0,forward:0,lift:0,boost:false};
  let active=null,centreX=0,centreY=0,radius=1;
  const pressed=new Map();
  function neutral(){
    active=null;
    input.x=input.forward=0;
    knob.style.transform='';
    stick.classList.remove('pressed');
  }
  function move(e){
    if(e.pointerId!==active)return;
    let dx=e.clientX-centreX,dy=e.clientY-centreY;
    if(screenSpace.turned)[dx,dy]=[dy,-dx];
    const len=Math.hypot(dx,dy),scale=Math.min(1,radius/(len||1));
    const amount=Math.max(0,(Math.min(1,len/radius)-.12)/.88);
    input.x=amount*dx/(len||1);
    input.forward=-amount*dy/(len||1);
    knob.style.transform='translate3d('+dx*scale+'px,'+dy*scale+'px,0)';
  }
  stick.addEventListener('pointerdown',e=>{
    if(active!==null||e.button!==0)return;
    e.preventDefault();
    manualControl();
    active=e.pointerId;
    stick.setPointerCapture(active);
    const r=stick.getBoundingClientRect();
    centreX=r.left+r.width/2;centreY=r.top+r.height/2;radius=r.width*.315;
    stick.classList.add('pressed');
    move(e);
  });
  stick.addEventListener('pointermove',move);
  function syncLift(){
    let lift=0;
    for(const el of pressed.values())lift+=Number(el.dataset.lift||0);
    input.lift=Math.sign(lift);
  }
  for(const button of pad.querySelectorAll('[data-lift],#pad-jump')){
    button.addEventListener('pointerdown',e=>{
      if(e.button!==0||button.classList.contains('pressed'))return;
      e.preventDefault();manualControl();
      button.setPointerCapture(e.pointerId);
      pressed.set(e.pointerId,button);button.classList.add('pressed');
      if(button.id==='pad-jump')jump();
      syncLift();
    });
  }
  function release(e){
    if(active===e.pointerId)neutral();
    if(pressed.has(e.pointerId)){
      pressed.get(e.pointerId).classList.remove('pressed');
      pressed.delete(e.pointerId);syncLift();
    }
  }
  for(const type of ['pointercancel','pointerup','lostpointercapture'])pad.addEventListener(type,release);
  pad.addEventListener('contextmenu',e=>e.preventDefault());
  function setBoost(on){
    input.boost=on;boost.setAttribute('aria-pressed',String(on));
    boost.querySelector('span').textContent=on?'3×':'1×';
  }
  boost.onclick=()=>{setBoost(!input.boost);refresh();};
  function clear(){
    neutral();
    for(const el of pressed.values())el.classList.remove('pressed');
    pressed.clear();syncLift();setBoost(false);
  }
  // Three's bundled OrbitControls tracks touch positions in page coordinates.
  // Adapt only its page-space fields, leaving client coordinates for picking.
  function orbitPoint(e){
    if(!screenSpace.turned||e.pointerType!=='touch'||!pad.hidden)return;
    Object.defineProperties(e,{pageX:{value:e.clientY},pageY:{value:screenSpace.height-e.clientX}});
  }
  for(const name of ['pointerdown','pointermove'])canvas.addEventListener(name,orbitPoint,true);
  return {input,clear,mode(mode){pad.dataset.mode=mode;pad.hidden=mode==='orbit';}};
}
