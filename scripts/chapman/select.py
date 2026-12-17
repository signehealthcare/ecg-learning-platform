import json,os,collections,random
H=os.path.expanduser('~/cs')
P=json.load(open(H+'/measured.json'))
TARGET={'NSR':30,'SB':25,'STach':25,'SA':18,'AF':35,'AFL':30,'SVT':25,'ATach':15,'JUNC':12,'IAVB':25,'AVB2':10,'CHB':15,
        'RBBB':25,'LBBB':15,'LAFB':10,'WPW':8,'LVH':12,'PVC':25,'PAC':25,'PACED':15,'VBIG':1}
def g(m,k,d=None): return m.get(k,d)
def quality_ok(c,m):
    if 'err' in m or m.get('nbeats',0)<3 or 'hr' not in m: return False
    if m['flat'] or m['sat'] or m['run']>=40: return False
    if m['wander']>1200 or m['amp_max']>7000: return False
    if c=='PACED':
        if m['hf_med']>45: return False
    elif m['hf_max']>60 or m['hf_med']>35: return False
    # detector sanity: beat count consistent with mean rate over 10 s
    if abs(m['nbeats']-m['hr_mean']*10/60)>2.5: return False
    if c not in ('PVC','PAC','VBIG','AF','AFL','PACED','CHB','AVB2','WPW') and m.get('beat_corr_min',0)<0.8: return False
    return True
def rule(c,m):
    hr,cv,q,mn=m['hr'],m['rr_cv'],m.get('qrs_ms',0),m['rr_min_rel']
    narrow=q<=105
    R={
     'NSR': 62<=hr<=98 and cv<0.05 and mn>0.88 and narrow,
     'SB': 35<=hr<=56 and cv<0.08 and mn>0.85 and narrow,
     'STach': 104<=hr<=160 and cv<0.05 and narrow,
     'SA': 55<=hr<=100 and cv>=0.08 and mn>0.7 and narrow,
     'AF': 55<=hr<=150 and cv>=0.12 and m['rmssd_rel']>=0.15 and q<=110,
     'AFL': 60<=hr<=170 and q<=110,
     'SVT': hr>=140 and cv<0.04 and q<=110,
     'ATach': 100<=hr<=220 and cv<0.08 and q<=110,
     'JUNC': 35<=hr<=100 and cv<0.08 and q<=110,
     'IAVB': 45<=hr<=100 and cv<0.08 and q<=110,
     'AVB2': True, 'CHB': hr<65, 'WPW': True, 'LVH': 50<=hr<=100 and cv<0.08, 'VBIG': True,
     'RBBB': 50<=hr<=100 and cv<0.1 and q>=115,
     'LBBB': 50<=hr<=100 and cv<0.1 and q>=115,
     'LAFB': 50<=hr<=100 and cv<0.08 and q<=115 and -90<=m.get('axis',0)<=-30,
     'PVC': 45<=hr<=110 and mn<0.85 and m.get('beat_corr_min',1)<0.8,
     'PAC': 45<=hr<=110 and mn<0.85,
     'PACED': q>=120 and cv<0.1,
    }
    return R[c]
def qscore(m): return m['hf_med']+m['wander']/40+m['hf_max']/4
by=collections.defaultdict(list); stats=collections.Counter()
for r in P:
    c=r['cls']; m=r['m']
    if not quality_ok(c,m): stats[c+':noisy']+=1; continue
    if not rule(c,m): stats[c+':mismatch']+=1; continue
    by[c].append(r)
sel=[]
for c,t in TARGET.items():
    L=sorted(by[c],key=lambda r:qscore(r['m']))
    pool=L[:max(t*3,t)]
    random.seed(c)
    chosen=[]; dec=collections.Counter(); sex=collections.Counter()
    for r in pool:
        if len(chosen)>=t: break
        try: a=int(r.get('age','')); d=min(a//10,9)
        except: d=-1
        if dec[d]>=max(2,int(t*0.3)): continue
        s=r.get('sex','?')
        if sex[s]>=max(2,int(t*0.65)): continue
        chosen.append(r); dec[d]+=1; sex[s]+=1
    for r in L:
        if len(chosen)>=t: break
        if r not in chosen: chosen.append(r)
    sel+=chosen
    print(f"{c:6} cand={len([x for x in P if x['cls']==c]):4} pass={len(by[c]):4} chosen={len(chosen):3} noisy={stats[c+':noisy']} mismatch={stats[c+':mismatch']}")
print('total',len(sel))
json.dump(sel,open(H+'/selected.json','w'))
