import sys
sys.path.insert(0,'scripts/uhd')
import edit as e,numpy as np
for labels,t0,t1 in [(e.university,42.02,46.72),(e.cityset,48.32,54)]:
 rects=[]
 for j,(name,pt,layer,span,x,y,size,side,main) in enumerate(labels):
  r=[x-span*.52,y-size*.68,x+span*.52,y+size*.78]
  assert 0<r[0]<r[2]<e.W and 0<r[1]<r[3]<e.H
  for other,v in rects:
   assert max(r[0],v[0])>min(r[2],v[2]) or max(r[1],v[1])>min(r[3],v[3]),(name,other)
  rects.append((name,r))
  for m in e.takes:
   if t0+(j//2)*.123<m["t"]<t1:
    proj=e.projector(m)(pt)[0]
    assert 0<proj[0]<e.W and 0<proj[1]<e.H,(name,proj)
 print(e.key,len(labels),'Labels in bounds and separated.',t0,t1)
p=np.asarray([m["pos"] for m in e.takes if m['clip']=='axis'])
d=np.linalg.norm(np.diff(p,axis=0),axis=1)
print('Opening length and speed range',len(d)+1, d.min(),d.max(), 'around 3.5s (m/frame)',d[207:214])
