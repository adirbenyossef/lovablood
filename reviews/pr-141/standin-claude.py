#!/usr/bin/env python3
"""NOT A MODEL. A scripted stand-in that tests run.sh's relay: speaks MCP to the configured server, sends one known repair."""
import json,subprocess,sys,re
a=sys.argv[1:]
if a==['--version']: print('2.1.358 (stand-in)'); sys.exit()
cfg=json.load(open(a[a.index('--mcp-config')+1]))['mcpServers']['lovablood']
brief=sys.stdin.read(); app=re.search(r'"((?:rounding|compile)-\d+)"',brief).group(1)
p=subprocess.Popen([cfg['command'],*cfg['args']],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
i=0
def rpc(m,pr,note=False):
    global i; d={'jsonrpc':'2.0','method':m,'params':pr}
    if not note: i+=1; d['id']=i
    p.stdin.write(json.dumps(d)+'\n'); p.stdin.flush()
    if not note: return json.loads(p.stdout.readline())
rpc('initialize',{'protocolVersion':'2025-06-18','capabilities':{},'clientInfo':{'name':'standin','version':'0'}}); rpc('notifications/initialized',{},True)
names=['mcp__lovablood__'+t['name'] for t in rpc('tools/list',{})['result']['tools']]
print(json.dumps({"type":"system","subtype":"init","tools":names},separators=(',',':')))
old,new=('total: u32 =','total =') if app.startswith('compile') else ('(bill * tip) / 100','(bill * tip + 50) / 100')
args={'app':app,'summary':'Repair','files':[{'path':'app/app.blood','old':old,'new':new}]}
r=rpc('tools/call',{'name':'change_app','arguments':args})
print(json.dumps({"type":"assistant","message":{"content":[{"type":"tool_use","name":"mcp__lovablood__change_app","input":args}]}},separators=(',',':')))
print(json.dumps({"type":"result","subtype":"success","is_error":r['result'].get('isError',False),"num_turns":1,"total_cost_usd":0},separators=(',',':')))
p.stdin.close(); p.wait()
