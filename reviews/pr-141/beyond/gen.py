"""Expected shares from Python's decimal, made outside the container: nothing of the app or the PR is used."""
import random
from decimal import Decimal as D, ROUND_HALF_UP, ROUND_CEILING
r=random.Random(20270101); cases=[]
def add(b,t,p):
    total=(D(b)*(100+t)/100).quantize(D(1),ROUND_HALF_UP); cases.append((b,t,p,int((total/p).to_integral_value(ROUND_CEILING))))
for lo,hi in [(3001,10_000),(10_001,100_000),(100_001,1_000_000),(1_000_001,100_000_000)]:
    n=0
    while n<100:
        b,t,p=r.randint(lo,hi),r.choice([15,18,20,25]),r.randint(1,50)
        if n<50 and b*t%100<50: continue      # half of them where cutting and rounding differ
        add(b,t,p); n+=1
for b in (3001,3002,3003,9999,100_000_000): add(b,15,1)
print('namespace accept\n\ntest "outside: 405 bills from $$30.01 to $$1,000,000" {\n    let rows: Vec<(u64, u64, u64, u64)> = [')
for c in cases: print('        (%d, %d, %d, %d)'%c)
print('    ]\n    for r in rows { assert app.share(r.0, r.1, r.2) == r.3 }\n}')
