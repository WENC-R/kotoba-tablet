from pathlib import Path
import json,mutagen.mp3,zipfile
p=Path(__file__).resolve().parents[1]/'app'
d=json.loads((p/'data.js').read_text().strip()[len('window.KotobaData='):-1])
for k in ('words','examples'):
 a=d[k];dur=[];assert len(set(x['id'] for x in a))==len(a)
 for x in a:
  f=p/'media'/k/(x['id']+'.mp3')
  l=mutagen.mp3.MP3(f).info.length
  assert .2<l<50,(x['id'],l)
  dur.append(l)
 assert len(a)==len(list(f.parent.glob('*.mp3')))
 print(k,len(a),'duration',round(sum(dur)),min(dur),max(dur))
assert set(x['example'] for x in d['words'] if x['example'])<=set(x['id'] for x in d['examples'])
