from pathlib import Path
from playwright.sync_api import sync_playwright
import json,hashlib,subprocess
p=Path(__file__).parent
script=(p/'built/SAM-acceptance.js').read_text()
manifest=json.loads((p/'built/SAM-acceptance.manifest.json').read_text())
assert len(script.encode())==manifest['bytes'] and hashlib.sha256(script.encode()).hexdigest()==manifest['sha256']
subprocess.run(['node','--input-type=module','--check'],input=script,text=True,check=True)
bundle=(p/'built/SAM-native-integration.js').read_text()
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,args=['--no-sandbox'])
 context=browser.new_context()
 origin='https://sam-l11-storage.invalid/'
 context.route('https://sam-l11-storage.invalid/**',lambda route:route.fulfill(status=200,content_type='text/html',body='<title>isolated acceptance</title>'))
 page=context.new_page();page.goto(origin)
 page.on('console',lambda msg:print('BROWSER '+msg.text[:400],flush=True))
 page.evaluate('''async ({script,bundle})=>{
  const must=(v,m)=>{if(!v)throw Error(m)},mod=s=>{const m={exports:{}};new Function('module',s)(m);return m.exports},S=mod(bundle);
  const enc=s=>Array.from(new TextEncoder().encode(s)),dec=b=>new TextDecoder().decode(Uint8Array.from(b));
  const Data={fromString:s=>({getBytes:()=>enc(s)}),fromBytes:b=>({getBytes:()=>b,toRawString:()=>dec(b)})};
  const files=new Map([['/local/SAM.js',enc(script)]]),dirs=new Set(['/local','/tmp','/icloud']),writes=[];
  const fs=root=>({documentsDirectory:()=>root,temporaryDirectory:()=>'/tmp',joinPath:(a,b)=>a+'/'+b,fileExists:p=>files.has(p)||dirs.has(p),isDirectory:p=>dirs.has(p),fileSize:p=>files.get(p).length,read:p=>{must(!p.includes('/data/'),'LEGACY_PAYLOAD_READ');return Data.fromBytes(files.get(p))},readString:p=>{must(!p.includes('/data/'),'LEGACY_PAYLOAD_READ');return dec(files.get(p))},listContents:p=>[...files.keys(),...dirs].filter(x=>x.startsWith(p+'/')&&!x.slice(p.length+1).includes('/')).map(x=>x.slice(p.length+1)),write:(p,d)=>{must(p.startsWith('/tmp/SAM-L11-load-'),'NON_TEMP_WRITE');writes.push(p);files.set(p,d.getBytes())},remove:p=>{must(p.startsWith('/tmp/SAM-L11-load-'),'NON_TEMP_REMOVE');files.delete(p)}});
  const FileManager={local:()=>fs('/local'),iCloud:()=>fs('/icloud')};
  // Non-empty synthetic old data. Reading the data payload must never happen.
  const put=(p,s)=>files.set(p,enc(s)),canon=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canon).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
  const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(b)))).map(x=>x.toString(16).padStart(2,'0')).join('');
  const md='/local/SAM-L3-loader-v2/test',slot='/local/SAM-R2/test/apps/moneywidget';
  for(const d of ['/local/SAM-L3-loader-v2',md,'/local/SAM-R2','/local/SAM-R2/test','/local/SAM-R2/test/apps',slot,slot+'/data'])dirs.add(d);
  const old='legacy synthetic program',h=await sha(enc(old)),program='manager-0.3.7-'+h+'-'+'a'.repeat(32)+'.js';
  put(md+'/'+program,old);const target={channel:'test',version:'0.3.7',asset:{bytes:enc(old).length,sha256:h}};
  const body={schema:'sam-loader-confirmed/v2',owner:{path:'/local/SAM.js',storage:'local',channel:'test'},epoch:3,confirmed:{target,program},pending:null,cleanup:null};
  put(md+'/current.json',canon({...body,checksum:await sha(enc(canon(body)))}));
  put('/local/SAM-R2/l3-owner.json',JSON.stringify({schema:'sam-l3-app-root/v1'}));put(slot+'/owner.json',JSON.stringify({schema:'sam-r2-owner/v1',channel:'test',appId:'moneywidget'}));
  put(slot+'/installed.json',JSON.stringify({...target,version:'0.1.1'}));put(slot+'/program.js',old);put(slot+'/data/private-sentinel','DO_NOT_READ_OR_MIGRATE');
  const legacyBefore=JSON.stringify([...files].filter(([k])=>k.startsWith('/local/')));
  const Timer={schedule:(ms,repeat,fn)=>{must(!repeat,'REPEAT');const t=setTimeout(fn,ms===5000?5000:Math.min(ms,10));return {invalidate:()=>clearTimeout(t)}}};
  const UUID={string:()=>crypto.randomUUID()},Request=class{constructor(){throw Error('NO_NETWORK')}};
  const schedule=(ms,fn)=>{const t=setTimeout(fn,ms);return ()=>clearTimeout(t)};
  const copied=[],widget=[],alerts=[],frames=[],views=[];let complete=0;
  class View{
   async loadHTML(html,base){
    must(this.shouldAllowRequest({url:base}),'ALLOW_BASE');must(!this.shouldAllowRequest({url:'https://unrelated.invalid/'}),'DENY_NETWORK');
    this.ui=base.includes('ui.invalid');this.frame=document.createElement('iframe');
    const done=new Promise(r=>this.frame.onload=r);if(this.ui)this.frame.srcdoc=html;else this.frame.src=base;document.body.append(this.frame);await done;
   }
   present(){views.push(this);return new Promise(r=>this.close=r)}
   async evaluateJavaScript(code,callback){
    must(callback===false,'PRIMITIVE_ONLY');
    const w=this.frame.contentWindow;
    // The native evaluateJavaScript bridge is privileged. Browser in-page
    // eval on the srcdoc frame is subject to CSP; invoke the exact controlled
    // functions instead, preserving the shipped CSP and actual DOM handlers.
    if(this.ui){try{
      must(typeof w.render==='function'&&typeof w.take==='function','UI_FUNCTIONS_MISSING');
      if(code.startsWith('window.render(')){const f=JSON.parse(code.slice(14,-1));frames.push(f.title);const v=w.render(f);console.log('UI '+f.title+' / '+f.actions.map(x=>x[0]).join(',')+' / '+v);must(typeof v==='string','UI_RESULT');return v}
      if(code==='window.take()'){const b=w.document.querySelector('button');if(b&&!b.disabled){if(b.textContent==='再次複製'){this.close();return ''}b.click()}const v=w.take();must(typeof v==='string','UI_EVENT');return v}
      throw Error('UNKNOWN_UI_EXPRESSION');
    }catch(e){this.close?.();console.log('UI_ERROR '+String(e));throw e}}
    const v=w.eval(code);must(['string','boolean','number'].includes(typeof v),'RESULT_TYPE');return v
   }
  }
  class Alert{addAction(){}async presentAlert(){alerts.push(this.message);return 0}}
  class ListWidget{constructor(){this.lines=[]}addText(s){this.lines.push(String(s));return {}}}
  const Script={setWidget:w=>widget.push(w.lines),complete:()=>complete++};
  const Pasteboard={copyString:s=>{copied.push(JSON.parse(s));}};
  const execute=async runsInWidget=>{const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;const args={module:{filename:'/local/SAM.js'},WebView:View,Timer,Request,Data,FileManager,UUID,importModule:p=>mod(dec(files.get(p))),config:{runsInWidget},Script,ListWidget,Pasteboard,Alert};let stop;try{await Promise.race([new AsyncFunction(...Object.keys(args),script)(...Object.values(args)),new Promise((_,reject)=>{stop=setTimeout(()=>reject(Error('ENTRY_DEADLINE '+JSON.stringify({frames,copied:copied.length,widget,alerts}))),18000)})])}finally{clearTimeout(stop);for(const x of views)x.close?.();}};
  window.harness={execute,empty:async()=>{const empty=await S.probeRPC.createNativeRPC(View,S.probeRPC.NAMESPACE,{schedule,readOnly:true});let denied=false;try{await empty({kind:'commit',expected:-1,raw:'bad',blobs:[]})}catch(e){denied=String(e).includes('READ_ONLY_CONTEXT')}must(denied,'WIDGET_WRITE')},state:()=>({copied,widget,alerts,frames,complete,writes:writes.length,temp:[...files.keys()].filter(p=>p.startsWith('/tmp/')).length,legacyUnchanged:legacyBefore===JSON.stringify([...files].filter(([k])=>k.startsWith('/local/')))})};
 }''',{'script':script,'bundle':bundle})
 page.evaluate('()=>window.harness.empty()')
 page.evaluate('()=>window.harness.execute(true)')
 state=page.evaluate('()=>window.harness.state()')
 assert 'UNQUALIFIED' in state['widget'][0],state
 print('PASS read-only Widget refuses writes and missing receipt',flush=True)
 page.evaluate('()=>window.harness.execute(false)')
 state=page.evaluate('()=>window.harness.state()')
 assert len(state['copied'])==1 and state['copied'][0]['result']=='PASS_IN_THIS_PROCESS',state
 first=state['copied'][0]
 assert len(first['checks'])==10 and first['observations']['managerUpdate']=='COMMITTED' and first['observations']['appUpdate']=='COMMITTED',first
 print('PASS first ten-check installable SAM batch',flush=True)
 page.evaluate('()=>window.harness.execute(true)')
 state=page.evaluate('()=>window.harness.state()')
 assert 'READ PASS' in state['widget'][-1] and first['run'][:12] in state['widget'][-1] and 'Rev '+str(first['observations']['durable']['revision']) in state['widget'][-1],state
 print('PASS Widget read-only receipt',flush=True)
 page.evaluate('()=>window.harness.execute(false)')
 state=page.evaluate('()=>window.harness.state()')
 second=state['copied'][1]
 assert second['result']=='PASS_IN_THIS_PROCESS' and second['observations']['prior']['run']==first['run'] and second['observations']['prior']['phase']=='durable',second
 assert second['observations']['managerUpdate']=='EXISTING_NO_NEW_UPDATE_TEST'
 assert not state['alerts'] and state['writes']>0 and state['temp']==0 and state['complete']==4,state
 assert first['legacy']['eligibleForDataMigration'] is False and first['observations']['legacyUnchanged'] and first['legacy']['manager']['confirmed']['version']=='0.3.7' and first['legacy']['app']['installed']['version']=='0.1.1' and first['legacy']['app']['dataDirectoryPresent'] and first['legacy']['status']=='READ_ONLY_PREFLIGHT',first['legacy']
 assert state['legacyUnchanged']
 print('PASS second batch, exact persisted receipt, legacy preservation, temporary import cleanup')
 print('Widget browser simulation only; not iOS extension proof')
 browser.close()
