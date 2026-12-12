import * as T from 'three';

// Indexed branch tubes and overlapping asymmetric leaf clusters share a single draw per batch.
export function treeMesh(type,rich){
  const points=[],colors=[],index=[],sprays=[];
  const palettes=[['#315a40','#71935b'],['#bf8e27','#f5db58'],['#cd88a0','#ffdfdf'],['#73925a','#b7cf82'],['#33694b','#789955'],['#a03b28','#eb7145']];
  const [dark,light]=palettes[type].map(v=>new T.Color(v));
  const vertex=(x,y,z,c)=>{points.push(x,y,z);colors.push(c.r,c.g,c.b);return points.length/3-1;};
  const bark=new T.Color('#806c55');
  function stem(a,b,r,s){
    const dir=b.clone().sub(a).normalize(),u=new T.Vector3(0,0,1).cross(dir).normalize(),v=dir.clone().cross(u);
    const start=points.length/3;
    for(const [p,size] of [[a,r],[b,s]])for(let i=0;i<5;i++){
      const t=i*Math.PI*2/5,q=p.clone().addScaledVector(u,Math.cos(t)*size).addScaledVector(v,Math.sin(t)*size);
      vertex(q.x,q.y,q.z,bark);
    }
    for(let i=0;i<5;i++){const j=(i+1)%5;index.push(start+i,start+j,start+5+j,start+i,start+5+j,start+5+i);}
  }
  const vec=(x,y,z)=>new T.Vector3(x,y,z);
  const bend=type===3?.095:.022,shrub=type===4;
  stem(vec(0,0,0),vec(bend,.28,0),.036,.027);stem(vec(bend,.28,0),vec(bend*.65,.52,.018),.027,.018);stem(vec(bend*.65,.52,.018),vec(0,.91,0),.018,.005);
  function cluster(x,y,z,rx,ry,phase){
    const start=points.length/3,n=rich?11:8,m=rich?6:4;
    for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
      const t=i*2*Math.PI/n+j*.27,v=j*Math.PI/m;
      const noise=.66+.12*Math.sin(i*7.3+j*2.9+phase);
      const c=dark.clone().lerp(light,Math.min(1,.13+.55*j/m+.28*(.5+.5*Math.sin(i*3.6+j+phase))));
      vertex(x+rx*Math.cos(t)*Math.sin(v)*noise,y-ry*Math.cos(v),z+rx*Math.sin(t)*Math.sin(v)*noise,c);
    }
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=start+j*n+i,b=start+j*n+(i+1)%n;index.push(a,a+n,b+n,a,b+n,b);}
    const count=rich?45:30;
    for(let i=0;i<count;i++){
      const t=i*2.39996+phase,ny=(i+.5)/count*2-1,r=Math.sqrt(1-ny*ny);
      const nx=Math.cos(t)*r,nz=Math.sin(t)*r;
      const px=x+nx*rx*.86,py=y+ny*ry*.82,pz=z+nz*rx*.86;
      const dx=-Math.sin(t)*rx*.40,dz=Math.cos(t)*rx*.40,up=ry*.58;
      const color=dark.clone().lerp(light,.40+.34*(ny+1)/2+.18*Math.sin(i*5.1));
      const start=points.length/3;
      for(const [side,v] of [[-1,0],[1,0],[1,1],[-1,1]]){
        vertex(px+side*dx+nx*(v-.5)*rx*.43,py+(v-.5)*2*up,pz+side*dz+nz*(v-.5)*rx*.43,color);
        sprays.push([(points.length/3)-1,side<0?.506:.995,v?.995:.005]);
      }
      index.push(start,start+1,start+2,start,start+2,start+3);
    }
  }
  const width=[.34,.22,.37,.34,.48,.32][type];
  for(let i=0;i<5;i++){
    const a=i*2.4,y=shrub?.19:.35+.055*i,r=width*(1-i*.11),x=r*Math.cos(a),z=r*Math.sin(a);
    const end=vec(x,y+.20,z);stem(vec(bend,y,0),end,.018,.006);
    cluster(x,y+.25,z,width*.75,type===1?.20:type===3?.13:.15,i);
    if(type===3)for(let k=0;k<(rich?8:5);k++){
      const phi=a+k*.69,rx=x+.14*Math.cos(phi),rz=z+.14*Math.sin(phi);
      const start=points.length/3;for(let j=0;j<5;j++){
        const t=j/4,xx=rx+.06*Math.sin(t*2.2)*Math.cos(phi),zz=rz+.06*Math.sin(t*2.2)*Math.sin(phi);
        for(const side of [-1,1])vertex(xx+side*.016*(1-.78*t),y+.28-t*(.24+.12*(k%3)),zz+side*.009,light.clone().lerp(dark,t*.6));
      }for(let j=0;j<4;j++){const h=start+j*2;index.push(h,h+1,h+3,h,h+3,h+2);}
    }
  }
  cluster(0,shrub?.56:.82,0,width*.78,type===1?.205:.15,8);
  const uv=[];
  for(let i=0;i<points.length;i+=3)uv.push(.25+.215*Math.sin((points[i]+points[i+2]*.67)*42),.5+.46*Math.sin(points[i+1]*22));
  for(const [i,u,v] of sprays){uv[2*i]=u;uv[2*i+1]=v;}
  const g=new T.BufferGeometry();g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(index);g.computeVertexNormals();return g;
}
