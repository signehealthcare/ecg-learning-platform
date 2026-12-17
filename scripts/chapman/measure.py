import json,os,sys,random,collections
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0,os.path.dirname(__file__))
from classes import cls
from sig import read,metrics
H=os.path.expanduser('~/cs')
CAP=500
def job(r):
    try: return r['id'],metrics(read(r['path']))
    except Exception as e: return r['id'],{'err':str(e)}
if __name__=='__main__':
    rows=json.load(open(H+'/headers.json'))
    ok=[r for r in rows if len(r['hdr'].split())==4 and r['hdr'].split()[2:]==['500','5000']]
    by=collections.defaultdict(list)
    for r in ok:
        c=cls(r)
        if c: r['cls']=c; by[c].append(r)
    random.seed(7)
    pick=[]
    for c,L in by.items():
        random.shuffle(L); pick+=L[:CAP]
    print(len(pick),flush=True)
    with ProcessPoolExecutor(os.cpu_count()) as ex:
        res=dict(ex.map(job,pick,chunksize=8))
    for r in pick: r['m']=res[r['id']]
    json.dump(pick,open(H+'/measured.json','w'))
    print('done')
