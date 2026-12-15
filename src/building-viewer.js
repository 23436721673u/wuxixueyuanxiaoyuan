import * as T from 'three';

// The shared campus batches keep their draw calls. Inspection reuses only
// the vertex ranges that belong to the selected building, with the same materials.
export function buildingViewer(scene){
  let stage=null,hidden=[];
  const temporary=[];
  function close(){
    if(!stage)return;
    scene.remove(stage);stage=null;
    hidden.forEach(object=>{object.visible=true;});hidden=[];
    temporary.splice(0).forEach(object=>object.dispose());
    document.documentElement.classList.remove('isolating');
  }
  function open(id){
    close();scene.updateMatrixWorld(true);stage=new T.Group();stage.name='独立建筑观察';
    function add(mesh,geometry){
      const copy=new T.Mesh(geometry,mesh.material);
      mesh.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale);
      copy.castShadow=mesh.castShadow;copy.receiveShadow=mesh.receiveShadow;
      stage.add(copy);
    }
    function visit(object){
      if(object.isLOD){
        if(object.userData.ownerId===id)object.levels[0].object.traverse(o=>{if(o.isMesh)add(o,o.geometry);});
        return;
      }
      if(object.isMesh){
        const entries=object.userData.parcels;
        if(entries){
          const index=entries.findIndex(([,k])=>'city:'+k===id);
          if(index>=0){
            const start=(entries[index-1]?.[0]||0)*3,end=entries[index][0]*3;
            if(end>start){
              const slice=new T.BufferGeometry();
              for(const [key,attr] of Object.entries(object.geometry.attributes))slice.setAttribute(key,attr);
              slice.setIndex(object.geometry.index);slice.setDrawRange(start,end-start);
              temporary.push(slice);add(object,slice);
            }
          }
          return;
        }
        if((object.userData.id===id&&object.visible)||object.userData.ownerId===id)add(object,object.geometry);
        for(const [start,count] of object.userData.buildingRanges?.[id]||[]){
          const slice=new T.BufferGeometry();
          for(const [key,attr] of Object.entries(object.geometry.attributes)){
            const values=attr.array.subarray(start*attr.itemSize,(start+count)*attr.itemSize);
            slice.setAttribute(key,new T.BufferAttribute(values,attr.itemSize,attr.normalized));
          }
          temporary.push(slice);add(object,slice);
        }
      }
      object.children.forEach(visit);
    }
    scene.children.forEach(visit);
    for(const o of scene.children){
      if(o.visible&&!o.isLight&&!o.userData.sky){o.visible=false;hidden.push(o);}
    }
    scene.add(stage);document.documentElement.classList.add('isolating');
  }
  return {open,close,get active(){return stage!==null;}};
}
