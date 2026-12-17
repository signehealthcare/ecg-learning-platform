import glob,csv,json,collections,os
H=os.path.expanduser('~/cs')
names={}
for f in ['dx_mapping_scored.csv','dx_mapping_unscored.csv']:
    for r in csv.DictReader(open(f'{H}/{f}')): names[r['SNOMEDCTCode']]=r['Abbreviation']
rows=[]
for f in glob.glob(H+'/raw/**/*.hea',recursive=True):
    L=open(f).read().splitlines(); h=L[0].split()
    d={'id':os.path.basename(f)[:-4],'path':f[:-4],'hdr':L[0]}
    for l in L:
        if l.startswith('#Age:'): d['age']=l[5:].strip()
        if l.startswith('#Sex:'): d['sex']=l[5:].strip()
        if l.startswith('#Dx:'): d['dx']=[names.get(x.strip(),'?'+x.strip()) for x in l[4:].split(',') if x.strip()]
    d['num']=int(d['id'][2:])
    rows.append(d)
rows.sort(key=lambda r:r['num'])
json.dump(rows,open(H+'/headers.json','w'))
bad=[r for r in rows if len(r['hdr'].split())!=4 or r['hdr'].split()[2]!='500' or r['hdr'].split()[3]!='5000']
print('bad hdr',len(bad),bad[:3])
# distribution by id block
for k in ['AF','AFL','SVT','ATach','SB','NSR']:
    b=collections.Counter(r['num']//5000 for r in rows if k in r.get('dx',[]))
    print(k,sorted(b.items()))
print(min(r['num'] for r in rows), max(r['num'] for r in rows))
