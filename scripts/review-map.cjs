// No SDK or basemap required. Draw the same metre data as the released WebGL mesh.
const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'..'),out=path.join(base,'review');
fs.mkdirSync(out,{recursive:true});
const d=require('../data/xidong.json'),camp=require('../data/buildings.json');
const embedded=JSON.stringify({buildings:d.buildings.map(r=>[r.p,r.h,r.group]),camp:camp.map(b=>b.pts),
  roads:d.roads.map(r=>[r.name,r.p,r.w,r.k]),places:d.places,rivers:d.rivers,rail:d.main,
  metro:d.rails.find(r=>r.metro).p,land:require('../data/plan-traces.json')}).replace(/</g,'\\u003c');
const page=`<!doctype html><html lang="zh"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>锡东新城 · 落位核对</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f4ee;color:#163a34;font:15px system-ui,"Microsoft YaHei",sans-serif}
main{display:grid;grid-template-columns:minmax(330px,1fr) 355px;max-width:1550px;margin:auto;height:100dvh}
section{padding:18px 20px;display:flex;flex-direction:column;min-width:0}aside{background:white;padding:22px;display:flex;flex-direction:column;min-height:0}
header,footer,.ctrl{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}canvas{width:100%;height:100%;display:block;cursor:crosshair}
#frame{flex:1;min-height:0}h1{font-size:22px;letter-spacing:1px;margin:0}h2{font-size:19px;margin:14px 0 6px}small,footer{font-size:12px;color:#56736b}
button,input{color:inherit;font:inherit;background:white;border:1px solid #becfc4;border-radius:7px;padding:8px 11px;cursor:pointer}
button:hover,button.sel{color:#fff;background:#12584c}input{width:100%;cursor:text}#list{overflow:auto;flex:1;margin-top:12px}
#list button{width:100%;border:0;display:flex;justify-content:space-between;text-align:left;gap:8px;padding:10px;font-size:14px}
#list b{font-variant-numeric:tabular-nums;white-space:nowrap;font-size:12px;font-weight:500;opacity:.82}
#note{padding:14px;background:#eef5ef;border-radius:9px;margin:10px 0;font-size:14px;line-height:1.65}
#dist{color:#885124;margin:8px 0;font-size:14px}#legend{margin:8px 0 0;font-size:13px}a{color:inherit}
@media(max-width:820px){main{display:block;height:auto}section{height:62dvh;padding:10px}aside{padding:14px}#list{max-height:360px}h1{font-size:18px}header button{font-size:12px}}
</style>
<main><section><header><div><h1>锡东新城 · 落位核对</h1><small>无锡学院　/　东为 +E　北为 +N　单位为米</small></div>
<div class="ctrl"><button id="fit">全域</button><button id="west">西侧</button><button id="nw">西北</button><button id="zoom">看所选</button></div></header>
<div id="frame"><canvas id="map"></canvas></div>
<footer><span>● 地标控制点　<span style="color:#ae5522">■ 所选楼群</span>　■ 楼体色深表示总高</span><span>© OpenStreetMap contributors · ODbL</span></footer>
</section><aside><small>28 组 · 41 个指定坐标 · 7 个补充点</small><h2 id="title"></h2><div id="note"></div>
<div id="dist"></div><small>点选圆点或列表。先后选两处，可比较中心直线距离。组团定位点与逐栋轮廓分开记录，图中楼位含估绘。</small>
<p id="legend">按名称、别名或组号查找</p><input id="query" placeholder="例如 山河九里" aria-label="查找地标">
<div id="list"></div></aside></main>
<script>
const d=${embedded},$=id=>document.getElementById(id),c=$('map'),g=c.getContext('2d');
let focus=d.places[0],earlier=null,view=[-110,75,4190,3900],pts=[];
function draw(){
 const w=c.clientWidth,h=c.clientHeight,r=Math.min(devicePixelRatio,2);c.width=w*r;c.height=h*r;
 const [ex,no,sx,sy]=view,k=Math.min(w/sx,h/sy),X=x=>w/2+(x-ex)*k,Y=n=>h/2-(n-no)*k;
 g.setTransform(r,0,0,r,0,0);g.lineJoin='round';g.lineCap='round';
 function line(p,color,sw,fill=false){g.beginPath();for(const [x,y] of p)g.lineTo(X(x),Y(y));if(fill){g.closePath();g.fillStyle=color;g.fill()}else{g.lineWidth=sw;g.strokeStyle=color;g.stroke()}}
 const poly=(p,a)=>line(p,a,0,true);
 for(let t=-2200;t<=2200;t+=200){line([[t,-2500],[t,2500]],'#dde4da',.5);line([[-2800,t],[2800,t]],'#dde4da',.5)}
 for(const a of d.rivers)line(a.p,'#78b2c0',a.w*k);
 poly(d.land.boundary,'#d6e8d7');poly(d.land.lake,'#78b2c0');
 for(const a of d.camp)poly(a,'#699381');
 for(const [p,h,id] of d.buildings)poly(p,id===focus.id?'#d5702b':'hsl(194 16% '+(72-38*Math.sqrt(h/180))+'%)');
 for(const [name,p,width,type]of d.roads)line(p,type==='trunk'?'#4b5f71':'#99a5a2',Math.max(width*k,.7));
 line(d.rail,'#73565e',2.1);g.setLineDash([3,3]);line(d.metro,'#bf5d5d',1.6);g.setLineDash([]);
 g.font='12px system-ui';g.textAlign='center';
 function text(txt,x,y){g.lineWidth=3;g.strokeStyle='#f6f7f2';g.strokeText(txt,x,y);g.fillStyle='#17443f';g.fillText(txt,x,y)}
 for(const [name,p,width] of d.roads){
  if(width<(sx>2500?22:14))continue;
  const j=Math.floor(p.length*.52),a=p[j],b=p[j-1];
  let a0=-Math.atan2(a[1]-b[1],a[0]-b[0]);if(Math.abs(a0)>1.57)a0+=Math.PI;
  g.save();g.translate(X(a[0]),Y(a[1]));g.rotate(a0);text(name,0,-5);g.restore();
 }
 text('无锡学院  0,0',X(0),Y(0));
 const last=earlier||{x:0,n:0};
 line([[last.x,last.n],[focus.x,focus.n]],'#dd6a2a',2);
 pts=[];for(const p of [...d.places.filter(p=>p!==focus),focus]){
   const x=X(p.x),y=Y(p.n),active=p===focus;
   pts.push([x,y,p]);g.beginPath();g.arc(x,y,active?10:6.5,0,2*Math.PI);g.fillStyle=active?'#cc5722':'#164e45';g.fill();
   g.strokeStyle='white';g.lineWidth=1;g.stroke();
   g.fillStyle='white';g.font='bold 9px system-ui';g.fillText(p.group||'+',x,y+3);
   if(active||sx<1400&&p.group){g.font='bold 12px system-ui';text(p.name,x,y-14)}
 }
 const metres=sx<1500?100:500;g.fillStyle='#17443f';g.fillRect(12,h-16,k*metres,3);
 text(metres+' m',12+k*metres/2,h-21);text('↑ N',w-30,25)
}
function choose(p){
 if(p!==focus)earlier=focus;focus=p;
 $('title').textContent=p.name;$('note').textContent='E '+p.x+' m　N '+p.n+' m　Z '+(-p.n)+' m　'+p.desc;
 $('dist').textContent=earlier?'与'+earlier.name+'中心相距 '+Math.hypot(p.x-earlier.x,p.n-earlier.n).toFixed(1)+' 米':'';
 if(!p||Math.abs(p.x-view[0])>view[2]*.48||Math.abs(p.n-view[1])>view[3]*.48)view=[p.x,p.n,1390,1360];
 list();draw();
}
function list(){
 const clean=s=>s.toLowerCase().replace(/[ ·]/g,''),q=clean($('query').value);
 $('list').replaceChildren();for(const p of d.places){
  if(q&&!clean(p.name+p.aliases.join('')).includes(q)&&String(p.group)!==q)continue;
  const el=document.createElement('button');el.className=p===focus?'sel':'';
  el.textContent=(p.group||'+')+'　'+p.name;
  const t=document.createElement('b');t.textContent=p.x+' / '+p.n;el.append(t);
  el.onclick=()=>choose(p);$('list').append(el);
 }
}
$('query').oninput=list;
for(const [id,a] of Object.entries({fit:[-110,75,4190,3900],west:[-706,64,2200,1510],nw:[-925,1110,1800,1630]}))$(id).onclick=()=>{view=a;draw()};
$('zoom').onclick=()=>{view=[focus.x,focus.n,1120,1100];draw()};
c.onclick=e=>{const a=pts.map(([x,y,p])=>[Math.hypot(x-e.offsetX,y-e.offsetY),p]).sort((a,b)=>a[0]-b[0])[0];if(a&&a[0]<20)choose(a[1])};
choose(focus);addEventListener('resize',draw);
</script></html>`;
fs.writeFileSync(path.join(out,'周边核验.html'),page);

