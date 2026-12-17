import numpy as np
from scipy import signal as sg
FS=500
def read(path):
    b=open(path+'.mat','rb').read()
    return np.frombuffer(b[24:],dtype='<i2').reshape(-1,12).T.astype(np.float64)  # uV

_hp=sg.butter(2,0.5/(FS/2),'high',output='sos')
_lp40=sg.butter(4,40/(FS/2),'low',output='sos')
_bp=sg.butter(2,[5/(FS/2),20/(FS/2)],'band',output='sos')
_wander=sg.butter(2,0.7/(FS/2),'low',output='sos')

def clean(x):
    return sg.sosfiltfilt(_hp,x,axis=1)

def detect(x):
    """QRS detection on the multi-lead energy of the 5-20 Hz band."""
    b=sg.sosfiltfilt(_bp,x,axis=1)
    e=np.sqrt((np.diff(b,axis=1)**2).sum(0))
    e=np.convolve(e,np.ones(40)/40,'same')
    thr=0.3*np.percentile(e,99)
    pk,_=sg.find_peaks(e,height=thr,distance=int(0.22*FS))
    # refine: drop small peaks < 35% of median peak
    if len(pk):
        h=e[pk]; pk=pk[h>0.35*np.median(h)]
    return pk,e

def metrics(raw):
    m={}
    x=raw
    std=x.std(1)
    m['flat']=int((std<25).sum())
    m['sat']=int((np.abs(x)>=32000).sum())
    # identical consecutive runs (dropouts)
    d=np.diff(x,axis=1)==0
    runs=0
    for row in d:
        r=np.diff(np.flatnonzero(np.diff(np.r_[0,row.astype(np.int8),0])))[::2] if row.any() else np.array([0])
        runs=max(runs,int(r.max()) if len(r) else 0)
    m['run']=runs
    w=sg.sosfiltfilt(_wander,x,axis=1)
    m['wander']=float((w.max(1)-w.min(1)).max())
    xc=clean(x)
    hf=xc-sg.sosfiltfilt(_lp40,xc,axis=1)
    hfr=np.sqrt((hf**2).mean(1))
    m['hf_max']=float(hfr.max()); m['hf_med']=float(np.median(hfr))
    m['amp_max']=float((xc.max(1)-xc.min(1)).max())
    pk,e=detect(xc)
    m['nbeats']=len(pk)
    if len(pk)>=3:
        rr=np.diff(pk)/FS
        m['hr']=float(60/np.median(rr)); m['hr_mean']=float(60*(len(pk)-1)/((pk[-1]-pk[0])/FS))
        m['rr_cv']=float(rr.std()/rr.mean())
        m['rr_min_rel']=float(rr.min()/np.median(rr)); m['rr_max_rel']=float(rr.max()/np.median(rr))
        # successive differences, for AF irregularity
        m['rmssd_rel']=float(np.sqrt((np.diff(rr)**2).mean())/rr.mean()) if len(rr)>2 else 0.0
        # QRS width estimate from median beat of the spatial derivative magnitude
        win=int(0.25*FS)
        beats=[xc[:,p-win:p+win] for p in pk if p-win>=0 and p+win<=xc.shape[1]]
        if beats:
            mb=np.median(np.stack(beats),axis=0)
            g=np.sqrt((np.diff(mb,axis=1)**2).sum(0)); g=np.convolve(g,np.ones(5)/5,'same')
            base=np.median(np.r_[g[:30],g[-60:]]); th=base+0.04*(g.max()-base)
            c=int(np.argmax(g[win-40:win+40]))+win-40
            above=g>th; i=c
            while i>0 and above[max(0,i-8):i].any(): i-=1
            on=i; i=c
            while i<len(g)-1 and above[i+1:i+9].any(): i+=1
            off=i
            m['qrs_ms']=float((off-on)/FS*1000)
            # frontal QRS axis from net QRS deflection in I and aVF
            seg=mb[:,on:off+1]
            net=lambda k: float(seg[k].max()+seg[k].min()) if seg.shape[1] else 0.0
            m['axis']=float(np.degrees(np.arctan2(net(5),net(0))))
            # beat-to-beat morphology variability: correlation of each beat to median
            cors=[np.corrcoef(b_.ravel(),mb.ravel())[0,1] for b_ in beats]
            m['beat_corr_min']=float(np.min(cors)); m['beat_corr_med']=float(np.median(cors))
    return m
