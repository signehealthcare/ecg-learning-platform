# Label rules: which dataset labels make a clean teaching case for each answer.
RHY={'NSR','SB','STach','SA','AF','AFL','SVT','ATach','AVJR','JE','PR','AVNRT','AVRT','AAR','AJR','JTach','PVT','VF','VFL','AIVR','AFAFL','SAAWR','WAP','ARH','IR','VEsR','Brady','BTS','PSVT','RAF','CAF','PAF'}
CONDU={'IAVB','LPR','IIAVB','MoI','IIAVBII','CHB','AVB','AVD','RBBB','CRBBB','IRBBB','LBBB','CLBBB','ILBBB','BBB','NSIVCB','DIB','LAnFB','LPFB','WPW','VPEx','SPRI','SAB','SARR'}
ECT={'PAC','SVPB','PVC','VPB','VEB','VBig','VTrig','AB','SVB','BPAC','JPC','VEsB','FB','VPVC','AED'}
# labels that may accompany a case without changing its answer
MINOR={'TAb','TInv','STC','STD','STE','STIAb','NSSTTA','LAD','RAD','LQRSV','QAb','CCR','CR','CVCL/CCVCL','ERe','UAb','LQT','PRWP','RAb','PWC','TPW','PPW','RAHV','LAE','LAH','RAH','LVHV','ICA','HTV','FQRS'}
SHAOXING_MAX=10646

def cls(r):
    dx=set(r.get('dx',[])); n=r['num']
    rhy=dx&RHY; con=dx&CONDU; ect=dx&ECT; other=dx-RHY-CONDU-ECT-MINOR
    if any(x.startswith('?') for x in dx): return None
    if other-{'LVH'}: return None
    lvh='LVH' in dx
    def only(r_,c_=set(),e_=set()):
        return rhy==r_ and con==c_ and ect==e_
    if lvh:
        return 'LVH' if only({'NSR'}) else None
    if n<=SHAOXING_MAX:
        if only({'AF'}): return 'AF'
        if only({'AFL'}): return 'AFL'
    else:
        if rhy&{'AF','AFL'}: return None   # Ningbo AF/flutter labels are unreliable
    for k in ['NSR','SB','STach']:
        if only({k}): return k
    if rhy in ({'SA'},{'SA','NSR'}) and not con and not ect: return 'SA'
    if only({'SVT'}) or only({'AVNRT'}) or only({'AVRT'}) or only({'PSVT'}): return 'SVT'
    if only({'ATach'}): return 'ATach'
    if rhy in ({'AVJR'},{'AJR'},{'JE'}) and not con and not ect: return 'JUNC'
    if only({'PR'}): return 'PACED'
    base=rhy in ({'NSR'},{'SB'},set()) and bool(rhy)
    if rhy in ({'NSR'},{'SB'},{'STach'}) and not ect and con in ({'IAVB'},{'LPR'},{'IAVB','LPR'}): return 'IAVB'
    if not ect and con and con<= {'IIAVB','MoI','IIAVBII','AVB'} and con&{'IIAVB','MoI','IIAVBII'} and rhy<= {'NSR','SB','STach'}: return 'AVB2'
    if not ect and 'CHB' in con and con<= {'CHB','AVB','AVD','RBBB','CRBBB','LBBB','CLBBB','BBB'}: return 'CHB'
    if rhy=={'NSR'} and not ect:
        if con and con<= {'RBBB','CRBBB'}: return 'RBBB'
        if con and con<= {'LBBB','CLBBB'}: return 'LBBB'
        if con=={'LAnFB'}: return 'LAFB'
        if con and con<= {'WPW','VPEx','SPRI'} and con&{'WPW','VPEx'}: return 'WPW'
    if rhy in ({'NSR'},{'SB'}) and not con:
        if ect and ect<= {'PVC','VPB','VEB'}: return 'PVC'
        if ect and ect<= {'VBig','PVC','VPB'} and 'VBig' in ect: return 'VBIG'
        if ect and ect<= {'PAC','SVPB'}: return 'PAC'
    return None
