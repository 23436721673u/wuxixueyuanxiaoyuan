import network from '../data/campus-roads.json';

function contains(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[j],[c,d]=polygon[i];
    if((b>-z)!==(d>-z)&&x<(c-a)*(-z-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}

function seeded(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// Metre grid for clearance from the mapped streets, courts and building edges.
export function infillGardens(points,boundary,buildings,lake){
  const random=seeded(58951);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1200;
  const ctx=canvas.getContext('2d');
  ctx.translate(550,600);
  ctx.lineJoin='round';ctx.lineCap='round';
  function exclude(polygon,margin){
    ctx.beginPath();for(const [x,n] of polygon)ctx.lineTo(x,-n);
    ctx.closePath();ctx.fill();ctx.lineWidth=margin*2;ctx.stroke();
  }
  exclude(lake,6);
  for(const b of buildings)exclude(b.pts,6.5);
  for(const road of network.streets){
    ctx.beginPath();
    for(const [x,z] of road.points)ctx.lineTo(x,z);
    ctx.lineWidth=road.width+7;ctx.stroke();
  }
  for(const rect of [[46,171,60,265],[0,-108,78,90],[-51,-91,99,92],[358,-94,126,225],
    [277,-202,119,100],[-235,250,125,192],[-306,322,66,91],[30,377,96,82]]){
    ctx.fillRect(...rect);
  }
  const mask=ctx.getImageData(0,0,1200,1200).data;
  const free=(x,z)=>contains(x,z,boundary)&&!mask[4*((Math.round(z)+600)*1200+Math.round(x)+550)+3];
  const cells=new Set();
  const slot=(x,z)=>Math.floor(x/6)+Math.floor(z/6)*320;
  for(const p of points)cells.add(slot(p.x,p.z));
  for(let i=0;i<460;i++){
    const cx=random()*980-415,cz=random()*960-480;
    if(!free(cx,cz))continue;
    const radius=9+random()*12;
    for(let j=0;j<12;j++){
      const a=j*2.39996,r=radius*Math.sqrt(random());
      const x=cx+r*Math.cos(a),z=cz+r*Math.sin(a);
      if(!free(x,z)||cells.has(slot(x,z)))continue;
      cells.add(slot(x,z));
      const type=j%5===0?4:random()<.035?1:0;
      points.push({x,z,size:.65+random()*.82,type});
    }
  }
}
