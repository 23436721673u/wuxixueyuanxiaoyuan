import * as T from 'three';

export function clipModel(root,id){
  root.traverse(o=>{
    if(!o.isMesh)return;
    const geo=o.geometry, pos=geo.attributes.position;
    geo.computeBoundingBox();const {min,max}=geo.boundingBox,sz=max.clone().sub(min);
    if(id==='library-roof'){
      for(let i=0;i<pos.count;i++){
        const top=(pos.getY(i)-min.y)/sz.y,depth=(pos.getZ(i)-min.z)/sz.z;
        pos.setY(i,pos.getY(i)-Math.max(0,top)*depth*sz.y*.4);
      }
      geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
    }
    const clip=id==='stone'?([x,y,z])=>z>.61&&y<.31&&x>.13&&x<.88:
      id==='street-wing'?([x,y,z])=>x>.12&&x<.87&&z>.53&&y>.12&&y<.97:
      id==='residence'?([x,y,z])=>x>.08&&x<.93&&y>.10&&z<.89:
      id==='sports-hall'?([x,y,z])=>y>.10&&z<.86:
      id==='dorm'?([x,y,z])=>x>.18&&x<.91&&z<.70&&z>.16&&y>.16:
      id==='teaching'?([x,y,z])=>y>.11&&x>.07&&x<.95&&z<.80:null;
    if(clip){
      const index=geo.index.array,keep=[];
      for(let i=0;i<index.length;i+=3){
        const a=index[i],b=index[i+1],c=index[i+2];
        const v=[(pos.getX(a)+pos.getX(b)+pos.getX(c))/3,(pos.getY(a)+pos.getY(b)+pos.getY(c))/3,(pos.getZ(a)+pos.getZ(b)+pos.getZ(c))/3];
        if(clip([(v[0]-min.x)/sz.x,(v[1]-min.y)/sz.y,(v[2]-min.z)/sz.z]))keep.push(a,b,c);
      }
      if(keep.length){
        const subset=new T.BufferGeometry();const remap=new Map(),points=[];
        const local=keep.map(i=>{if(!remap.has(i)){remap.set(i,points.length);points.push(i);}return remap.get(i);});
        for(const [name,attr] of Object.entries(geo.attributes)){
          const array=new attr.array.constructor(points.length*attr.itemSize);
          points.forEach((p,k)=>array.set(attr.array.subarray(p*attr.itemSize,(p+1)*attr.itemSize),k*attr.itemSize));
          subset.setAttribute(name,new T.BufferAttribute(array,attr.itemSize,attr.normalized));
        }
        subset.setIndex(local);subset.computeBoundingBox();subset.computeBoundingSphere();o.geometry=subset;
      }
    }
    o.castShadow=true;o.receiveShadow=true;
  });
}
