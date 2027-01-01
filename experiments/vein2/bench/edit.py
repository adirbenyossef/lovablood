# python3 edit.py [TIMES]: one edit in the Sun app, as an agent makes it, and what is built again. Runs on a copy, and needs out/ built once.
import subprocess, time, re, os, sys, shutil, json, statistics as st
times=int(sys.argv[1]) if len(sys.argv)>1 else 5
B=os.path.expanduser('~/.blood/toolchains/v0.0.30/blood'); env={**os.environ,'BLOOD_TOOLCHAIN':'local'}
edits={
 'a word on the page': ('app.blood', lambda s,i: s.replace('pub const TITLE: str = "', f'pub const TITLE: str = "{i} ',1)),
 'a word inside draw': ('app.blood', lambda s,i: re.sub(r'(v\.text\("h1", "title", "", )TITLE\)', rf'\1"Sun number {i}")', s, 1)),
 'one more element': ('app.blood', lambda s,i: re.sub(r'(v\.text\("h1", "title", "", TITLE\))', rf'\1; v.text("p", "more-{i}", "", "${{m.busy}} {i}")', s, 1)),
 'a number in the scoring': ('score.blood', lambda s,i: s.replace('let light', f'let _edit{i}: u64 = {i}\n    let light',1) if 'let light' in s else re.sub(r'(\n(?:pub |priv )?fn [^\n]*\{\n)', rf'\1    let _edit{i}: u64 = {i}\n', s, 1)),
 'one more field in the model': ('app.blood', lambda s,i: s.replace('pub run: u64 = 0', f'pub run: u64 = 0, pub extra{i}: u64 = {i}',1)),
}
def run(cmd,cwd):
    t=time.perf_counter(); r=subprocess.run(cmd,cwd=cwd,env=env,capture_output=True,text=True); ms=(time.perf_counter()-t)*1000
    if r.returncode: print(r.stdout[-800:],r.stderr[-800:]); sys.exit(1)
    return ms,r.stdout+r.stderr
print('| edit | runtime | flags | tool ms | build ms (median, worst) | units compiled again | module KB |\n|---|---|---|---:|---:|---:|---:|')
for rt in ('now','compiled'):
  for flags in ([],['--dev']):
    W=f'/tmp/edit-{rt}{"".join(flags)}'; shutil.rmtree(W,ignore_errors=True); shutil.copytree(f'/tmp/vein2-stage/sun-{rt}',W)
    src=W+('/plain' if rt=='compiled' else '/app'); files=[f for f in sorted(os.listdir(src)) if f.endswith('.blood') and not f.endswith('_tests.blood') and f!='package.blood']
    files.remove('app.blood'); files.insert(0,'app.blood')
    def build(extra=[]):
        tool=run(['/tmp/veinc',W+'/app',*files],src)[0] if rt=='compiled' else 0
        ms,out=run([B,'build','web','--cdylib','--target','wasm32-unknown-unknown','-o',W+'/app.wasm',*flags,*extra],W); return tool,ms,out
    build()
    for name,(f,change) in edits.items():
        whole=open(f'{src}/{f}').read(); ts=[];bs=[];units=''
        base=int(time.time()*10)%10**9  # never the same edit as in an earlier run, or the compiler's cache would answer
        for i in range(base,base+times):
            new=change(whole,i); assert new!=whole,name
            open(f'{src}/{f}','w').write(new); t,b,out=build(['--self-profile']); ts.append(t); bs.append(b)
            m=re.search(r'^emit +[\d.]+ +[\d.]+ +\d+ +[\d.]+ +[\d.]+ +(\d+)/(\d+)',out,re.M); units=f'{m[2]} of {int(m[1])+int(m[2])}' if m else '?'
        print(f'| {name} | {rt} | {" ".join(flags) or "default"} | {st.median(ts):.0f} | {st.median(bs):.0f}, {max(bs):.0f} | {units} | {os.path.getsize(W+"/app.wasm")//1000} |',flush=True)
        open(f'{src}/{f}','w').write(whole); build()
