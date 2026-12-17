import json,os,sys,hashlib
import numpy as np
sys.path.insert(0,os.path.dirname(__file__))
from sig import read,clean
H=os.path.expanduser('~/cs'); APP=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
out=APP+'/public/chapman'; os.makedirs(out,exist_ok=True)
for f in os.listdir(out):
    if f.endswith('.bin'): os.remove(os.path.join(out,f))
sel=[r for r in json.load(open(H+'/selected.json')) if r['cls']!='VBIG']  # single case: dropped
STEP=5  # microvolts per unit
def varint(n,buf):
    while True:
        b=n&0x7f; n>>=7
        if n: buf.append(b|0x80)
        else: buf.append(b); return
meta=[]; total=0
for r in sorted(sel,key=lambda r:r['num']):
    x=clean(read(r['path']))
    y=(x[:,0::2]+x[:,1::2])/2           # 500 -> 250 Hz by pair averaging
    q=np.round(y/STEP).astype(np.int64)
    buf=bytearray(b'WMC1'); buf+=bytes([12]); buf+=(250).to_bytes(2,'little'); buf+=q.shape[1].to_bytes(2,'little'); buf+=bytes([STEP])
    for lead in q:
        prev=0
        for v in lead.tolist():
            d=v-prev; prev=v
            varint((d<<1)^(d>>63) if d<0 else d<<1,buf)
    open(f"{out}/{r['id']}.bin",'wb').write(buf); total+=len(buf)
    m=r['m']
    age=int(r['age']) if str(r.get('age','')).isdigit() else None
    meta.append({'id':r['id'],'dx':r['cls'],'age':age,'sex':(r.get('sex') or '').lower() or None,
        'labels':r['dx'],'hr':round(m['hr']),'rrCv':round(m['rr_cv'],3),'qrsEst':round(m.get('qrs_ms',0)),
        'axisEst':round(m.get('axis',0)),'sig':hashlib.sha256(bytes(buf)).hexdigest()[:16]})
json.dump(meta,open(APP+'/src/content/chapman.json','w'),separators=(',',':'))
print(len(meta),'cases',total/1e6,'MB raw', total/len(meta)/1e3,'KB/case')
