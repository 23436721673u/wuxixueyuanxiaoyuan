// Called after the source map has created its buildings and OrbitControls.
function detailCampus({scene, buildings, gardens, renderer, sun, fill, water, ground, terrain, roads, boundary, lake, tracks, planTrees, surface}) {
  const groups = new Map();
  const materials = {};
  const facadeRanges = {};
  function triangle(material, a, b, c) {
    if (!groups.has(material)) groups.set(material, []);
    groups.get(material).push(...a, ...b, ...c);
  }
  function quad(material, a, b, c, d) {
    triangle(material,a,b,c);
    triangle(material,a,c,d);
  }
  const palette = {
    westGlass:'#286274',eastGlass:'#426a7a',northGlass:'#567782',glass:'#34677b', amber:'#9e805a', trim:'#f3eee2', westFin:'#d37644',eastFin:'#b2533a',northFin:'#df9b59',eastTrim:'#e1dfd9',northTrim:'#f1e2c7',fin:'#be643d',
    leaf:'#71916f', pine:'#497565', crown:'#92a46d', trunk:'#806e54',
    pavement:'#c6beaa', lawn:'#73964e', asphalt:'#464e51', curb:'#b5b3a8',walk:'#b5aea1',lane:'#e7e1cb', roof:'#667782', lamp:'#fbdb9d',
    metal:'#b0b8b6', shadow:'#48585c', flashing:'#b3aba0', skylight:'#7a9caa', stone:'#d5b9a7', ceramic:'#a55b3e', turfStripe:'#589057', pier:'#e4dece', reveal:'#373e40'
  };
  const groundImage=new Image();
  const groundMap=new pr(groundImage);
  groundMap.colorSpace=Bn;
  groundImage.onload=()=>{groundMap.needsUpdate=true;};
  groundImage.src='data:image/jpeg;base64,'+surface;
  const pos=ground.geometry.attributes.position, texcoords=[];
  for(let i=0;i<pos.count;i++){
    texcoords.push(((pos.getX(i)-75.9)/1.62+310)/650,1-((pos.getZ(i)-210.7)/1.60+432)/650);
  }
  ground.geometry.setAttribute('uv',new Ui(new Float32Array(texcoords),2));
  ground.material.map=groundMap;ground.material.needsUpdate=true;
  const nightWater={value:0};
  water.onBeforeCompile=shader=>{
    shader.uniforms.nightWater=nightWater;
    shader.vertexShader='varying vec2 shorePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nshorePosition=(modelMatrix*vec4(position,1.)).xz;');
    shader.fragmentShader='uniform float nightWater; varying vec2 shorePosition;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 q=shorePosition;
      float wave=sin(q.y*1.7+sin(q.x*.17)*2.4+sin(q.y*.21))+0.42*sin(q.y*3.2+q.x*.15);
      float glint=smoothstep(.84,1.38,wave)*clamp(1.-fwidth(q.y)*.34,0.,1.);
      diffuseColor.rgb*=.89+.1*sin(q.x*.042+q.y*.023);
      diffuseColor.rgb+=vec3(.08,.13,.12)*glint;
      float stripe=pow(max(0.,cos(q.x*.22+sin(q.y*.09)*.45)),12.);
      diffuseColor.rgb+=vec3(.8,.46,.16)*stripe*glint*nightWater*.65;
    `);
  };
  function box(mat,x,y,z,w,h,d){
    const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],e=[x-w/2,y,z+d/2];
    const top=p=>[p[0],y+h,p[2]];
    quad(mat,top(a),top(e),top(c),top(b));
    for(const [p,q] of [[a,b],[b,c],[c,e],[e,a]])quad(mat,p,top(p),top(q),q);
  }
  const walls = {teach:'#eae2cf',dorm:'#d8c9ad',public:'#dfd7c5',sport:'#cec8b5',admin:'#e5dbcb',dining:'#e3c8af',misc:'#d9d5c8'};
  for (const [i,building] of buildings.entries()) {
    const mesh = building.mesh;
    mesh.userData.color = building.name.startsWith('李园')?'#ecdbc6':building.name.startsWith('桃园')?'#f1d5b5':building.name.startsWith('梅园')?'#e3e6e4':walls[building.cat] || walls.misc;
    if(['图书馆','滨江大礼堂','教师公寓','体育馆'].includes(building.name))continue;
    if(building.cat==='dining'||building.name.includes('教师公寓')||['大学生活动中心','科创楼','梅园贰号','梅园叁号'].includes(building.name)||building.i>=710&&building.i<=713)continue;
    const starts=new Map([...groups].map(([key,points])=>[key,points.length/3]));
    const pts=building.pts, height=building.mesh.userData.h;
    const floors=Math.max(1,building.floors);
    for(let edge=0;edge<pts.length;edge++) {
      const [ax,ay]=pts[edge], [bx,by]=pts[(edge+1)%pts.length];
      const dx=bx-ax, dy=by-ay, length=Math.hypot(dx,dy);
      if(length<2) continue;
      // Polygon winding determines which side of the bevel is outside.
      const sign=building.winding;
      function at(t,h,out=.45) {return [ax+dx*t+sign*dy/length*out,h,-ay-dy*t+sign*dx/length*out];}
      function panel(mat,left,right,bottom,top,offset) {
        if(building.cat==='teach'){const zone=building.c[1]>110?'north':building.c[0]>76?'east':'west';if(mat==='glass')mat=zone+'Glass';if(mat==='fin')mat=zone+'Fin';if(mat==='trim'&&zone!=='west')mat=zone+'Trim';}
        quad(mat,at(left,bottom,offset),at(right,bottom,offset),at(right,top,offset),at(left,top,offset));
      }
      const bays=Math.max(1,Math.floor(length/(building.cat==='dorm'?3.7:5.2)));
      const teaching=building.cat==='teach'||building.cat==='admin';
      for(let floor=0;floor<floors;floor++){
        const step=height/floors,level=step*floor;
        if(teaching){
          panel('trim',0,1,level,level+step*.37,.58);
          panel('glass',0,1,level+step*.37,level+step*.91,.51);
          panel('trim',0,1,level+step*.91,level+step,.58);
        }
        for(let bay=0;bay<bays;bay++){
          if(!teaching)panel((bay+i+floor*3)%5===0?'amber':'glass',(bay+.095)/bays,(bay+.905)/bays,level+step*.22,level+step*.83,.52);
          panel('metal',(bay+.48)/bays,(bay+.51)/bays,level+step*(teaching?.37:.22),level+step*(teaching?.91:.83),.59);
        }
        if(!teaching)panel('trim',0,1,level+step*.9,level+step*.99,.68);
      }
      panel('trim',0,1,height,height+.65,.55);
      quad('trim',at(0,height+.65,.55),at(1,height+.65,.55),at(1,height+.65,-.65),at(0,height+.65,-.65));
      if(teaching && length>14) {
        for(const floor of [2,floors]) {
          const h=height*floor/floors;
          quad('trim',at(0,h,.4),at(1,h,.4),at(1,h,1.15),at(0,h,1.15));
        }
        // Recessed stair glazing, terracotta end panels and an independent
        // upper sunshade, aligned to the wing rather than to world axes.
        const east=building.c[0]>76,north=building.c[1]>110;
        const center=east?.68:.32, half=Math.min(.14,4.5/length);
        panel('glass',center-half,center+half,1,height-.8,.82);
        for(let j=0;j<4;j++){
          const atBay=center-half+j*half*2/3;
          panel('metal',atBay,atBay+.12/length,.65,height-.65,1.04);
        }
        const end=east?.08:.78;
        for(let j=0;j<(north?3:5);j++){
          const k=end+j*.62/length;
          panel('fin',k,k+.33/length,1.3,height-1.2,1.08);
          quad('fin',at(k,1.3,.55),at(k,height-1.2,.55),at(k,height-1.2,1.08),at(k,1.3,1.08));
        }
        if(length>30){
          const roofH=height+1.68;
          quad('roof',at(.08,roofH,-2.8),at(.92,roofH,-2.8),at(.92,roofH,1.8),at(.08,roofH,1.8));
          for(let j=1;j<7;j++){const t=j/8;panel('metal',t,t+.17/length,height+.35,roofH,.36);}
          quad('trim',at(.08,roofH,1.8),at(.92,roofH,1.8),at(.92,roofH-.22,1.8),at(.08,roofH-.22,1.8));
        }
      }
      if(building.name?.includes('大礼堂')) {
        for(let bay=0;bay<bays;bay++) panel('fin',(bay+.02)/bays,(bay+.16)/bays,.3,height+.15,.85);
      }
    }
    if(['teach','dorm','admin'].includes(building.cat)){
      const cap=new So(new ho(pts.map(([x,y])=>new H(x,y))));
      cap.rotateX(-Math.PI/2);
      const top=new da(cap,new Co({color:building.cat==='dorm'?'#c6bcaa':'#b8b9b0',roughness:.94,side:2,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
      top.userData.ownerId=building.i;top.position.y=height+.34;top.receiveShadow=true;scene.add(top);
      // Place equipment only where the complete pad fits a roof wing.
      const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
      let pads=0;
      for(let x=Math.min(...xs)+5;x<Math.max(...xs)&&pads<3;x+=12){
        for(let y=Math.min(...ys)+5;y<Math.max(...ys)&&pads<3;y+=15){
          if(![[-4,-3],[4,-3],[4,3],[-4,3],[0,0]].every(([a,b])=>inside(x+a,y+b,pts)))continue;
          box('flashing',x,height+.38,-y,6.2,.35,3.9);
          box('metal',x,height+.73,-y,5.5,1.05,3.2);
          for(const off of [-1.4,1.4]){
            box('shadow',x+off,height+1.8,-y,1.65,.12,1.65);
            for(let k=-2;k<=2;k++)box('metal',x+off+k*.29,height+1.94,-y,.09,.04,1.5);
          }
          pads++;
        }
      }
    }
    if(building.name?.includes('大礼堂') && pts.length===4) {
      const p=pts.map(([x,y])=>[x,height+.6,-y]);
      const ridge=(a,b)=>[(a[0]+b[0])/2,height+6,(a[2]+b[2])/2];
      const north=ridge(p[0],p[1]),south=ridge(p[3],p[2]);
      quad('roof',p[0],north,south,p[3]);quad('roof',north,p[1],p[2],south);
      triangle('glass',p[0],p[1],north);triangle('glass',p[2],p[3],south);
    }
    if(building.name==='图书馆' && !document.getElementById('model-library-roof')){
      const [cx,cy]=building.c;
      for(let j=0;j<pts.length;j++){
        const a=pts[j],b=pts[(j+1)%pts.length];
        const band=(p,scale,h)=>[cx+(p[0]-cx)*scale,height+h,-cy-(p[1]-cy)*scale];
        quad('trim',band(a,1.02,.7),band(b,1.02,.7),band(b,.74,2.8),band(a,.74,2.8));
        quad('glass',band(a,.74,2.8),band(b,.74,2.8),band(b,.72,4),band(a,.72,4));
        triangle('roof',band(a,.72,4),band(b,.72,4),[cx,height+5,-cy]);
      }
    }
    for(const [key,points] of groups){
      const start=starts.get(key)||0,count=points.length/3-start;
      if(count)(facadeRanges[key] ||= {})[building.i]=[[start,count]];
    }
  }
  function ribbon(a,b,width,h,mat) {
    const dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy);
    if(len<.1)return;
    const x=dy/len*width/2, y=-dx/len*width/2;
    quad(mat,[a[0]+x,h,-a[1]-y],[b[0]+x,h,-b[1]-y],[b[0]-x,h,-b[1]+y],[a[0]-x,h,-a[1]+y]);
  }
  let seed=1770;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function tree(x,y,size) {
    const u=(x-75.9)/1.62+310,v=(-y-210.7)/1.60+432;
    if((u>450&&u<526&&v>170&&v<253)||(u>80&&u<127&&v>509&&v<564))return;
    (scene.userData.campusPlantings ||= []).push({x,z:-y,size,type:random()<.78?0:random()<.58?1:4});
  }
  function pathLight(x,y) {
    const z=-y;
    (scene.userData.walkLights ||= []).push([x,z,8.5]);
    quad('trunk',[x-.12,.2,z],[x+.12,.2,z],[x+.12,3.1,z],[x-.12,3.1,z]);
    const top=[x,3.9,z],bottom=[x,2.9,z];
    for(let i=0;i<4;i++){
      const point=n=>[x+.55*Math.cos(n*Math.PI/2),3.4,z+.55*Math.sin(n*Math.PI/2)];
      triangle('lamp',point(i),point(i+1),top);triangle('lamp',point(i+1),point(i),bottom);
    }
  }
  function inside(x,y,poly){let result=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[c,d]=poly[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)result=!result;
  }return result;}
  // The following control points were traced on the 650 px overview of plan 01.
  // The auditorium, library and main stadium register it to the map's metre grid.
  function planPoint([u,v]) {return [75.9+(u-310)*1.62,-210.7-(v-432)*1.60];}
  for(const point of planTrees){
    const [x,y]=planPoint(point);
    if(inside(x,y,boundary)&&!inside(x,y,lake)&&!tracks.some(t=>inside(x,y,t))&&!buildings.some(b=>inside(x,y,b.pts)))tree(x,y,.83+random()*1.12);
  }
  // South-facing inscription on the granite wall.
  const [gateX,gateY]=planPoint([310,557]),gateZ=-gateY;
  box('pavement',gateX,.24,gateZ,19,.32,5.2);
  box('shadow',gateX,.56,gateZ,16.6,.38,2.5);
  box('stone',gateX,.94,gateZ,16,2.1,2.0);
  const plaque=document.createElement('canvas');plaque.width=768;plaque.height=128;
  const ink=plaque.getContext('2d');ink.font='bold 96px KaiTi, STKaiti, serif';ink.textAlign='center';ink.fillStyle='#e4bf63';
  ink.fillText('無 錫 學 院',384,99);
  const lettering=new pr(plaque);lettering.colorSpace=Bn;lettering.needsUpdate=true;
  const inscription=new da(new bo(9.2,1.45),new Co({map:lettering,transparent:true,depthWrite:false}));
  inscription.position.set(gateX,1.85,gateZ+1.02);scene.add(inscription);
  function avenue(points,width,plant) {
    const route=points.map(planPoint);
    for(let i=1;i<route.length;i++){
      const a=route[i-1],b=route[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);

      if(!plant)continue;
      for(let d=4;d<length;d+=11)for(const side of [-1,1]){
        const x=a[0]+dx*d/length+dy/length*side*(width*.5+2);
        const y=a[1]+dy*d/length-dx/length*side*(width*.5+2);
        if(!tracks.some(t=>inside(x,y,t))&&!buildings.some(b=>inside(x,y,b.pts))){
          tree(x,y,.9+random()*.45);
          if(side===1 && Math.floor((d-4)/11)%2===0)pathLight(x+dx/length*3,y+dy/length*3);
        }
      }
    }
  }
  avenue([[83,332],[122,349],[190,369],[256,374],[311,371],[431,373],[499,376],[590,398]],8,true);
  avenue([[187,371],[186,415],[186,471],[192,489],[208,498],[285,499]],7,true);
  avenue([[334,500],[401,500],[421,493],[431,476],[431,373],[438,316],[449,261],[456,225],[445,196],[420,177],[388,165],[342,164],[298,168],[263,184],[237,213],[229,246]],6,true);
  avenue([[144,224],[197,246],[245,266]],7,true);
  avenue([[198,249],[182,296],[167,328],[151,351]],5,true);

  avenue([[23,582],[96,570],[180,566],[254,563],[288,556]],6,true);
  avenue([[334,561],[420,565],[502,567],[541,569]],6,true);
  avenue([[233,348],[252,359],[269,358],[273,345],[268,329],[254,313],[247,294]],3,false);
  // Lane markings and the football pitch fit inside the original stadium outline.
  function line(points,width,mat){for(let i=1;i<points.length;i++)ribbon(points[i-1],points[i],width,.42,mat);}
  for(const [index,track] of tracks.entries()){
    const [cx,cy]=Z(track);
    const main=index===1;
    if(main){
      const grass=[];
      for(const sign of [1,-1])for(let i=0;i<=48;i++){
        const a=Math.PI*(i/48+(sign===1?0:1));grass.push([cx+36.5*Math.cos(a),cy+sign*42.195+36.5*Math.sin(a)]);
      }
      const infield=new So(new ho(grass.map(([x,y])=>new H(x,y))));infield.rotateX(-Math.PI/2);
      const turf=new da(infield,new Co({color:'#80a77b',roughness:.98}));turf.position.y=.34;scene.add(turf);
      for(let i=0;i<12;i+=2){
        const a=cy-52.5+i*8.75,b=a+8.75;
        quad('turfStripe',[cx-34,.37,-a],[cx+34,.37,-a],[cx+34,.37,-b],[cx-34,.37,-b]);
      }
    }
    for(let lane=0;lane<6;lane++){
      const outline=[];
      if(main){
        const radius=(400-2*84.39)/(2*Math.PI)+lane*1.22;
        for(const sign of [1,-1])for(let k=0;k<=48;k++){
          const a=Math.PI*(k/48+(sign===1?0:1));outline.push([cx+radius*Math.cos(a),cy+sign*42.195+radius*Math.sin(a)]);
        }
      }else for(const [x,y] of track)outline.push([cx+(x-cx)*(.97-lane*.028),cy+(y-cy)*(.97-lane*.014)]);
      line([...outline,outline[0]],.38,'trim');
    }
    const pitch=(points)=>line(points.map(([x,y])=>[cx+x,cy+y]),.55,'trim');
    const w=main?34:20,h=main?52.5:38,r=main?9.15:6.5;
    pitch([[-w,-h],[w,-h],[w,h],[-w,h],[-w,-h]]);
    pitch([[-w,0],[w,0]]);
    pitch(Array.from({length:49},(_,i)=>[r*Math.cos(i*Math.PI/24),r*Math.sin(i*Math.PI/24)]));
    for(const side of [-1,1])pitch([[-w*.58,side*h],[-w*.58,side*(h*.69)],[w*.58,side*(h*.69)],[w*.58,side*h]]);
  }
  const hall=buildings.find(b=>b.name?.includes('大礼堂'));
  if(hall){
    const [x,y]=hall.c;
    // Central approach and planted allée on the south side of the auditorium.
    ribbon([x,y-31],[x,y-184],32,.26,'pavement');ribbon([x,y-49],[x,y-173],21,.35,'lawn');
    for(let i=0;i<16;i++)for(const side of [-1,1])tree(x+side*18,y-41-i*9,1.05);
  }
  for(const [key,points] of groups) {
    const geo=new $i();geo.setAttribute('position',new Ui(new Float32Array(points),3));geo.computeVertexNormals();
    const mat=new Co({color:palette[key],side:2,roughness:key==='glass'?.32:.84});
    if(['asphalt','lawn','trim'].includes(key)){
      mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-2;
    }
    const mesh=new da(geo,mat);mesh.receiveShadow=true;
    mesh.userData.finish=key;mesh.userData.buildingRanges=facadeRanges[key];
    if(['asphalt','pavement','curb','walk','lane'].includes(key))mesh.userData.layer='roads';
    if(['leaf','crown','pine','trunk'].includes(key))mesh.userData.layer='trees';
    scene.add(mesh);materials[key]=mat;
  }
  const sky=scene.children.find(x=>x.isHemisphereLight);
  const button=document.querySelector('#light-cycle');
  function setNight(night){
    scene.background.set(night?'#1b2d46':'#e4e9e4');terrain.material.color.set(night?'#202e3b':'#a2aa9c');
    ground.material.color.set(night?'#829593':'#ffffff');water.color.set(night?'#43697d':'#76afae');nightWater.value=night?1:0;
    sun.color.set(night?'#acc9ff':'#fff1d6');sun.intensity=night?.66:2.25;fill.intensity=night?.18:.55;sky.intensity=night?.38:1.35;
    for(const [key,color,intensity] of [['glass','#b8cbd2',.12],['amber','#ffc078',1.3],['lamp','#ffbd69',3]]) {
      if(materials[key]){materials[key].emissive.set(color);materials[key].emissiveIntensity=night?intensity:0;}
    }
    renderer.toneMappingExposure=night?.9:1.03;
    document.documentElement.classList.toggle('night',night);button.setAttribute('aria-pressed',night);
    button.textContent=night?'☀  切换日景':'☾  切换夜景';
  }
  window.campusLighting=setNight;button.onclick=()=>setNight(button.getAttribute('aria-pressed')!=='true');setNight(false);
}
