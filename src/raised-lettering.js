import * as T from 'three';
import lettering from '../data/sign-lettering.json';
const material=new T.MeshStandardMaterial({name:'拉丝金属校名',color:0xedc66e,roughness:.38,metalness:.46});
export function raisedName(group,name,x,y,z,angle,width,id){
  const data=lettering[name];if(!data)return;
  const shapes=data.loops.map(([outer,...holes])=>{
    const line=ring=>ring.map(([u,v])=>new T.Vector2(u-data.width/2,32-v));
    const shape=new T.Shape(line(outer));for(const hole of holes)shape.holes.push(new T.Path(line(hole)));return shape;
  });
  const g=new T.ExtrudeGeometry(shapes,{depth:2.1,bevelEnabled:false});
  const mesh=new T.Mesh(g,material);mesh.name=name+' · 金属立体字';mesh.userData.ownerId=id;
  mesh.scale.setScalar(width/data.width);mesh.position.set(x,y,z);mesh.rotation.y=angle;group.add(mesh);
}
