from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess,json
p=Path(__file__).parent
html=subprocess.check_output(['node','-e',"process.stdout.write(require('./src/page').page('SAM 管理中心'))"],cwd=p,text=True)
frames=json.loads((p/'gui-frames.json').read_text()); errors=[]
with sync_playwright() as w:
 browser=w.chromium.launch(**({'executable_path':'/usr/bin/chromium'} if Path('/usr/bin/chromium').exists() else {}),headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':390,'height':844});page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html)
 def render(f):
  assert page.evaluate('(f)=>window.render(f)',f) is True
  assert page.locator('#message').inner_text()==f['message']
  assert page.locator('#version').inner_text()==f"SAM {f['manager']['version']} · {f['manager']['channel']}"
  assert page.locator('#actions button,#probeCopy button').count()==len(f['actions'])
 for f in frames: render(f)
 f=next(f for f in frames if f['phase']=='LOCAL' and 'SAM_UPDATE' in f['actions']);render(f)
 page.locator('[data-action="SAM_UPDATE"]').click();e=page.evaluate('window.takeEvent()');assert e=={k:f[k] for k in ['session','nonce','sequence']}|{'action':'SAM_UPDATE'};assert page.evaluate('window.takeEvent()') is None
 assert page.locator('#actions button:disabled').count()==len(f['actions'])
 print('PASS DOM event exact identity, one-shot consumption and action disabling')
 f=next(f for f in frames if f['phase']=='PLAN');render(f);assert '0.0.3' in page.locator('#plan').inner_text();page.locator('[data-action="CONFIRM"]').click();assert page.evaluate('window.takeEvent()')['action']=='CONFIRM';print('PASS exact plan and confirm bridge')
 for message in ['核對 SAM 版本及來源','下載並驗證版本清單','下載 SAM 新版','驗證新版完整性']:
  f=next(f for f in frames if f['message']==message);render(f);assert page.locator('[data-action="CANCEL"]').is_visible()
 print('PASS 4 real progress stages and cancel action')
 f=next(f for f in frames if f['phase']=='COMMITTING');render(f);assert page.locator('#actions button').count()==0
 f=next(f for f in frames if f['phase']=='HANDOFF');render(f);assert page.locator('#actions button').count()==0;assert '尚未確認可用' in page.locator('#message').inner_text();print('PASS commit and handoff show no further writes; no false confirmation')
 f=next(f for f in frames if f['manager']['version']=='0.0.3');render(f);assert '0.0.3' in page.locator('#version').inner_text();assert '更新入口' not in html;assert not errors
 print('PASS new session DOM renders new version, no legacy Loader update instruction; no page errors')
 f=next(f for f in frames if f['phase']=='LOCAL');f={**f,'app':{'status':'ENTRY_MISSING','version':'0.1.1'},'actions':['REPAIR_ENTRY','REFRESH','EXIT']};render(f);assert 'ENTRY_MISSING' in page.locator('#appState').inner_text();assert page.locator('[data-action=REPAIR_ENTRY]').inner_text()=='重新建立 MoneyWidget 入口';page.locator('[data-action=REPAIR_ENTRY]').click();assert page.evaluate('window.takeEvent()')['action']=='REPAIR_ENTRY';print('PASS missing entry repair action and bridge')
 f={**f,'app':{'status':'SAFE_STOP','error':'R2_MANAGER_LOCK_UNKNOWN'},'actions':['DIAGNOSE','REFRESH','EXIT'],'diagnostic':None};render(f);assert not page.locator('#diagnostic').is_visible();page.locator('[data-action=DIAGNOSE]').click();assert page.evaluate('window.takeEvent()')['action']=='DIAGNOSE'
 report={'diagnostic':'SAM-R2-D1','branch':'LOCK_PREFIX_MISMATCH','format':'UUID'};f={**f,'diagnostic':report,'actions':['DIAGNOSE','COPY_DIAGNOSTIC','REFRESH','EXIT']};render(f);assert json.loads(page.locator('#diagnostic').inner_text())==report;page.locator('[data-action=COPY_DIAGNOSTIC]').click();assert page.evaluate('window.takeEvent()')['action']=='COPY_DIAGNOSTIC';assert not errors;assert page.locator('#guiLab').count()==0;print('PASS SAFE_STOP diagnostic and explicit copy event, text-only report')
 report={'scope':'synthetic isolated database only','result':'UNQUALIFIED','environment':[{'stage':'LOAD_HTML'}]};f={**f,'diagnostic':{**report,'checks':[{'status':'FAIL','label':'WebView','error':'LOAD'}]},'probeMode':True,'actions':['IDB_PROBE','COPY_DIAGNOSTIC','PROBE_BACK']};render(f);assert not page.locator('#appSection').is_visible();assert page.locator('#diagnostic').inner_text()=='FAIL WebView · LOAD';assert page.locator('#probeCopy [data-action=COPY_DIAGNOSTIC]').inner_text()=='一鍵複製測試結果';assert page.locator('#actions [data-action=COPY_DIAGNOSTIC]').count()==0;page.locator('#probeCopy button').click();assert page.evaluate('window.takeEvent()')['action']=='COPY_DIAGNOSTIC';print('PASS probe result copy next to report')
 # Real IndexedDB with the exact primitive-string bridge scripts. No network:
 # route the isolated synthetic origin to a static local fixture.
 origin='https://sam-l11-storage.invalid/'
 context=browser.new_context();context.route(origin,lambda route:route.fulfill(status=200,content_type='text/html',body='<title>isolated probe</title>'))
 a=context.new_page();b=context.new_page();a.goto(origin);b.goto(origin)
 def start(p,q,id):
  code=subprocess.check_output(['node','-e',"process.stdout.write(require('./src/idb-probe').startCode(process.argv[1],JSON.parse(process.argv[2])))",id,json.dumps(q)],cwd=Path(__file__).parent,text=True)
  assert p.evaluate(code)=='STARTED'
 def read(p,id):
  code=subprocess.check_output(['node','-e',"process.stdout.write(require('./src/idb-probe').readCode(process.argv[1]))",id],cwd=Path(__file__).parent,text=True)
  import time
  for _ in range(100):
   raw=p.evaluate(code);assert isinstance(raw,str) and raw!='STALE'
   if raw:return json.loads(raw)
   time.sleep(.03)
  raise AssertionError('bridge poll timeout')
 def rpc(p,q,id):
  start(p,q,id);return read(p,id)
 assert rpc(a,{'kind':'head'},'a0')['value']['revision']==-1
 assert rpc(b,{'kind':'head'},'b0')['value']['revision']==-1
 start(a,{'kind':'commit','expected':-1,'raw':'A'},'a1');start(b,{'kind':'commit','expected':-1,'raw':'B'},'b1')
 results=[read(a,'a1'),read(b,'b1')];assert sorted(x['value']['status'] for x in results)==['COMMITTED','CONFLICT']
 winner='A' if results[0]['value']['status']=='COMMITTED' else 'B'
 c=context.new_page();c.goto(origin);assert rpc(c,{'kind':'read','revision':0},'c0')['value']==winner
 aborted=rpc(c,{'kind':'commit','expected':0,'raw':'abort','abort':True},'c1');assert aborted['ok'] is False and 'TX_ABORTED' in aborted['error']
 assert rpc(a,{'kind':'head'},'a2')['value']['revision']==0
 assert rpc(b,{'kind':'commit','expected':-1,'raw':winner},'b2')['value']['status']=='ALREADY_COMMITTED'
 # Run the exact batch in browser pages, using real IndexedDB and the production bridge code.
 code=subprocess.check_output(['node','-e',"const p=require('./src/idb-probe');process.stdout.write(JSON.stringify({run:p.runProbe.toString(),start:p.startCode.toString(),read:p.readCode.toString(),tx:p.transaction.toString()}))"],cwd=Path(__file__).parent,text=True)
 funcs=json.loads(code)
 # The batch's RPC uses the same serialized transaction and primitive bridge.
 # Use distinct same-origin frames so every view has its own JS global.
 result=a.evaluate("""async f=>{const make=async()=>{const frame=document.createElement('iframe');frame.src='about:blank';document.body.append(frame);const w=frame.contentWindow;let i=0;return async q=>{const id=String(++i);const tx=eval('('+f.tx+')');const DB='sam-l11-probe-shared-v1';const transaction=tx;const start=eval('('+f.start+')'),read=eval('('+f.read+')');if(w.eval(start(id,q))!=='STARTED')throw Error('START');for(let n=0;n<100;n++){const raw=w.eval(read(id));if(raw==='STALE'||typeof raw!=='string')throw Error('TYPE');if(raw){const r=JSON.parse(raw);if(!r.ok)throw Error(r.error);return r.value}await new Promise(r=>setTimeout(r,30))}throw Error('TIMEOUT')}};const run=eval('('+f.run+')');return await run({makeRPC:make,nonce:()=>crypto.randomUUID()})}""",funcs)
 assert result['result']=='PASS_IN_THIS_PROCESS',result
 assert len(result['checks'])==9 and all(r['status']=='PASS' for r in result['checks'])
 context.close();print('PASS actual Chromium IndexedDB, nine-check batch, competing views, multi-store abort, retry and late writer')
 browser.close()
print('TOTAL PASS 9 (Chromium, not iPhone)')
