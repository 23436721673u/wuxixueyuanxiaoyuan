import {screenSpace} from './campus-touch.js';

// Distances use the same surveyed metre coordinates as the campus scene.
function constellation(canvas,boundary,lake,small,innerWidth,innerHeight,devicePixelRatio){
  const c=canvas.getContext('2d');
  const points=[],stars=[],lines=[boundary,lake,[[76,-432],[76,-217],[75,-87],[77,6]],[[47,-413],[47,-254],[105,-254],[105,-413]]];
  let seed=31,rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i< (small?84:168);i++)stars.push([rand(),rand(),rand()]);
  lines.forEach((line,j)=>{
    const segments=[];let length=0;
    for(let i=0;i<line.length-(j===2?1:0);i++){
      const [x,y]=line[i],[a,b]=line[(i+1)%line.length],d=Math.hypot(a-x,b-y);
      if(d)segments.push({x,y,dx:a-x,dy:b-y,d,end:length+=d});
    }
    const count=[388,274,70,80][j]/(small?2:1);
    for(let i=0;i<count;i++){
      const at=length*i/count,g=segments.find(v=>v.end>at),f=1-(g.end-at)/g.d;
      const x=g.x+g.dx*f,y=-(g.y+g.dy*f),a=rand()*6.283;
      points.push({x,y,ax:Math.cos(a),ay:Math.sin(a),r:.6+rand()*.95,delay:rand()*.34,j});
    }
  });
  const clip=x=>Math.min(1,Math.max(0,x));
  let w,h,k;
  function resize(){
    const ratio=Math.min(1.5,devicePixelRatio,1500/innerWidth);
    w=canvas.width=innerWidth*ratio;h=canvas.height=innerHeight*ratio;
    k=Math.min(w*.72,h*.58)/1050;
  }
  resize();
  function paint(t){
    c.clearRect(0,0,w,h);
    c.fillStyle='#e3f2ff';
    for(const [x,y,r] of stars){c.globalAlpha=clip(t*1.8-r*.39)*(.24+.65*r);c.fillRect(x*w,y*h,1+r,1+r)}
    if(t<.78||t>3.5)return;
    c.save();c.translate(w/2,h/2);
    const alpha=1-clip((t-2.02)/1.32)**.6;
    for(const p of points){
      const u=clip((t-.78-p.delay)/.88);
      if(!u)continue;
      const v=1-u,dist=Math.hypot(w,h)*.63;
      // Quadratic Bezier with a tangential control point.
      const d=v*v*dist,b=2*u*v*dist*.24;
      const x=p.x*k+d*p.ax-b*p.ay,y=p.y*k+d*p.ay+b*p.ax;
      c.fillStyle=p.j===1?'#9fe8ff':'#ffdb99';
      c.globalAlpha=alpha*(u>.94?.93:.69)*clip(u*4);
      c.fillRect(x,y,p.r+1,p.r+1);
      if(v>.03){
        c.globalAlpha*=.32;
        for(let n=1;n<=4;n++){c.fillRect(x+(p.ax*v-p.ay*.14)*n*5,y+(p.ay*v+p.ax*.14)*n*5,1.4,1.4);c.globalAlpha*=.67;}
      }else{c.globalAlpha*=.12;c.fillRect(x-1.5,y-1.5,5,5)}
    }
    if(t>1.8){
      const f=clip((t-1.8)/1.08);c.globalAlpha=(1-f)**2;c.strokeStyle='#b6f0ff';
      c.beginPath();c.arc(66*k,-45*k,k*(12+260*(1-(1-f)**3)),0,Math.PI*2);c.stroke();
    }
    c.restore();
  }
  return paint;
}

// A short-lived worker keeps the particles moving while WebGL compiles.
function particles(canvas,boundary,lake){
  const args=[boundary,lake,screenSpace.mobile||innerWidth<=700,screenSpace.width,screenSpace.height,devicePixelRatio];
  if(canvas.transferControlToOffscreen && window.Worker){
    const url=URL.createObjectURL(new Blob(['const draw='+constellation.toString()+
      ';onmessage=({data:[canvas,start,args]})=>{const paint=draw(canvas,...args);function frame(){const t=(performance.timeOrigin+performance.now()-start)/1000;paint(t);if(t<3.6)requestAnimationFrame(frame);}frame()}'],{type:'text/javascript'}));
    const worker=new Worker(url),off=canvas.transferControlToOffscreen();
    worker.postMessage([off,performance.timeOrigin+performance.now(),args],[off]);
    return {paint(){},dispose(){worker.terminate();URL.revokeObjectURL(url)}};
  }
  return {paint:constellation(canvas,...args),dispose(){}};
}

export function opening(boundary,lake){
  const layer=document.createElement('div');layer.id='overture';
  layer.innerHTML=`<div class="o-sky"><canvas></canvas><i></i><i></i></div>
  <div class="o-copy"><div class="o-title" aria-label="无锡学院"><b>无</b><b>锡</b><b>学</b><b>院</b></div>
  <div class="o-sub">WUXI UNIVERSITY · 31°35′N 120°28′E</div>
  <div class="o-meter"><i style="transform:scaleX(0)"></i><output>0%</output></div><button id="o-enter" hidden>进入校园</button></div>
  <button id="o-skip">跳过　›</button>`;
  document.body.append(layer);
  const get=s=>layer.querySelector(s),dust=particles(get('canvas'),boundary,lake);
  const enter=get('#o-enter'),meter=get('.o-meter'),sky=get('.o-sky');
  const easing='cubic-bezier(.16,1,.3,1)';
  const animate=(el,frames,delay,duration)=>el.animate(frames,{delay,duration,easing,fill:'both'});
  const rise=[{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}];
  let start,ready=false,requested=false,exitAt=-1,done=false,cleared=false;
  function begin(){
    start=performance.now();
    animate(sky,[{opacity:0},{opacity:1}],0,800);
    layer.querySelectorAll('.o-sky i').forEach((line,i)=>{
      const dir=i?1:-1;
      line.animate([{transform:'scaleX(0)',easing},{transform:'scaleX(1)',offset:.23,easing},
        {transform:'translateY('+dir*32+'vmin)',offset:.55},{transform:'translateY('+dir*32+'vmin)',offset:.86,opacity:1,easing},
        {transform:'translateY('+dir*53+'vh) scaleX(1.7)',opacity:0}],{duration:3640,fill:'both'});
    });
    layer.querySelectorAll('b').forEach((el,i)=>{
      animate(el,rise,2000+i*120,750);
      el.animate([{backgroundPosition:'100% 0'},{backgroundPosition:'0% 0'}],{delay:2570+i*110,duration:520,fill:'both',easing:'ease-in-out'});
    });
    animate(get('.o-sub'),rise,2450,800);
  }
  function skip(){requested=true;}
  function key(e){
    if(e.code==='Escape'||e.code==='Space'||e.code==='Enter')skip();
    if(!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopImmediatePropagation();}
  }
  addEventListener('keydown',key,true);layer.onclick=skip;
  begin();
  animate(meter,[{opacity:0},{opacity:1}],3000,350);
  function update(progress){

    const now=performance.now(),t=(now-start)/1000;
    if(!cleared){
      dust.paint(t);
      if(t>3.52){dust.dispose();cleared=true;}
    }
    if(progress<1){
      const percent=Math.floor(progress*100);
      get('output').textContent=percent+'%';
      get('.o-meter i').style.transform='scaleX('+progress+')';
    }else if(!ready&&(t>=3.2||requested)){
      ready=true;meter.hidden=true;layer.style.background='transparent';
      animate(sky,[{opacity:1},{opacity:0}],0,requested?370:1300);
      enter.hidden=false;animate(enter,rise,0,650);
    }
    if(ready&&requested&&exitAt<0){
      exitAt=now+320;
      animate(layer,[{opacity:1},{opacity:0}],0,320);
    }
    return exitAt>=0&&now>=exitAt;
  }
  function dispose(){
    if(done)return;done=true;dust.dispose();removeEventListener('keydown',key,true);layer.remove();
  }
  return {update,dispose};
}
