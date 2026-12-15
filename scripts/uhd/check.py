"""Validate the full encode, including audio, temporal changes and shot samples."""
import edit as e
import cv2,subprocess as sp, numpy as np, re, json
file=e.out/e.filename
assert file.is_file(),file
frames=3240
ids=sorted([1.45,5.3,8.48,14.12,17.14,22.73,25.88,29.62,33.34,35.87,39.3,44.45,49.97,53.5,2.71,3.75])
contact=[];last=None;delta=[];brightness=[]
picks=[round(t*60) for t in ids]
w,h=e.W//8,e.H//8
cmd=[e.ff,'-hide_banner','-v','info','-xerror','-i',str(file),'-map','0:v:0','-vf',f'scale={w}:{h}:flags=fast_bilinear','-pix_fmt','bgr24','-f','rawvideo','pipe:1','-map','0:a:0','-af','ebur128=peak=true:framelog=verbose','-f','null','-']
logfile=e.work/(e.key+'-decode.log')
with logfile.open('wb') as l,sp.Popen(cmd,stdout=sp.PIPE,stderr=l) as decoder:
 for i in range(frames):
  raw=decoder.stdout.read(w*h*3)
  assert len(raw)==w*h*3,i
  f=np.frombuffer(raw,np.uint8).reshape(h,w,3)
  small=cv2.resize(f,(96,100),interpolation=cv2.INTER_AREA)
  brightness.append(round(float(small.mean()),2))
  if last is not None:delta.append(float(cv2.absdiff(last,small).mean()))
  last=small
  if i in picks:contact.append(f.copy())
 assert not decoder.stdout.read(1)
 assert decoder.wait()==0
log=logfile.read_text(encoding='utf8',errors='replace')
streams=[x.strip() for x in log.splitlines() if 'Stream #0:' in x and ('Video:' in x or 'Audio:' in x)]
print(*streams[:2],sep='\n')
assert 'h264' in streams[0] and 'bt709' in streams[0] and '60 fps' in streams[0] and '48000 Hz' in streams[1] and f'{e.W}x{e.H}' in streams[0]
print(log[log.rfind('Integrated loudness:'):][:280])
dev={}
for clip in dict.fromkeys(m['clip'] for m in e.takes):
 s=[i for i,m in enumerate(e.takes) if m['clip']==clip]
 b=np.array(brightness[s[0]:s[-1]+1])
 err=abs(b[1:-1]-(b[:-2]+b[2:])*.5)
 dev[clip]=round(float(err.max()),3)
print('Exposure changes',dev)
cols=4
e.save(e.work/(e.key+'-contact.jpg'),np.vstack([np.hstack(contact[j:j+cols]) for j in range(0,len(contact),cols)]))
drops=[(i+1,round(v,2)) for i,v in enumerate(delta) if v<.025]
from collections import Counter
weather=Counter(m['wx']['id'] for m in e.takes)
modes=Counter(m['wx']['mode'] for m in e.takes)
assert len(e.takes)==frames
resolution={tuple(cv2.imread(m['path']).shape[:2]) for m in e.takes[::120]}
assert resolution=={(e.H,e.W)}
assert modes=={'day':3240}
assert set(weather)=={'clear','petals','drizzle','storm','mist','snow'}
assert all(any(m['wx']['id']==w and not m['wx']['transition'] for m in e.takes) for w in weather)
assert max(m['wx']['flashes'] for m in e.takes)>=1
print(modes,weather)
report=dict(weather=weather,time_of_day=modes,name=e.filename,seconds=frames/60,frames=frames,fps=60,dimensions=[e.W,e.H],streams=streams[:2],loudness=log[log.rfind('Integrated loudness:'):],max_camera_correction=max(m['delta'] for m in e.takes),min_luma=min(brightness[10:-35]),largest_changes=[(int(i)+1,round(float(delta[i]),2)) for i in np.argsort(delta)[::-1][:15]],temporal=dev,near_still=drops)
(e.work/(e.key+'-check.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print('frames',frames,'min',report['min_luma'],'cuts',report['largest_changes'],'near still',drops[:12],len(drops))

