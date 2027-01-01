# python3 sum.py FILE...: p50/p95 to paint and p50 of script, over all passes.
import json,sys,collections
q=lambda a,p: sorted(a)[min(len(a)-1,max(0,-(-int(p*100)*len(a)//100)-1))]
for f in sys.argv[1:]:
    S=collections.defaultdict(lambda: collections.defaultdict(lambda:{'script':[],'paint':[]})); bad=collections.Counter(); drop=collections.defaultdict(list)
    for l in open(f):
        r=json.loads(l)
        if r.get('error'): bad[r['name']]+=1; print('ERROR',r['name'],r['error'][:150]); continue
        for o,v in r['samples'].items():
            for k in('script','paint'): S[o][r['name']][k]+=v[k]
        if 'burst' in r: drop[r['name']].append((r['burst']['dropped'],round(r['burst']['worst'])))
    print('\n'+f)
    for o,n in S.items(): print(f'{o:9}',' | '.join(f"{k} s{q(v['script'],.5):.1f} p{q(v['paint'],.5):.0f}/{q(v['paint'],.95):.0f}" for k,v in n.items()), 'n',len(next(iter(n.values()))['paint']))
    print('burst dropped/worst',dict(drop))
