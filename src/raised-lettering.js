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
  const entrance=['無錫學院','无锡学院 · 北门','九里东韵生活广场'].includes(name);
  if(entrance)g.center();
  const metal=entrance?new T.MeshStandardMaterial({name:'门楣鎏金',color:0xffc138,emissive:0xe5950d,emissiveIntensity:.38,metalness:.39,roughness:.24}):material;
  const mesh=new T.Mesh(g,metal);mesh.name=name+' · 金属立体字';mesh.userData.ownerId=id;
  mesh.scale.setScalar(width/data.width);mesh.position.set(x,y,z);mesh.rotation.y=angle;
  if(entrance){
    mesh.position.x+=Math.sin(angle)*.092;mesh.position.z+=Math.cos(angle)*.092;
    const rim=mesh.clone();rim.material=new T.MeshStandardMaterial({name:'鎏金字铜底托',color:0x643918,roughness:.46});
    rim.position.y-=.045;rim.position.x-=Math.sin(angle)*.048;rim.position.z-=Math.cos(angle)*.048;
    rim.scale.x*=1.006;rim.scale.y*=1.025;group.add(rim);
  }
  group.add(mesh);
}
