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
 result=page.evaluate('''async ({script,bundle})=>{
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
  const Timer={schedule:(ms,repeat,fn)=>{must(!repeat,'REPEAT');const t=setTimeout(fn,ms);return {invalidate:()=>clearTimeout(t)}}};
  const UUID={string:()=>crypto.randomUUID()},Request=class{constructor(){throw Error('NO_NETWORK')}};
  const schedule=(ms,fn)=>{const t=setTimeout(fn,ms);return ()=>clearTimeout(t)};
  const copied=[],widget=[],alerts=[],frames=[];let complete=0;
  class View{
   async loadHTML(html,base){
    must(this.shouldAllowRequest({url:base}),'ALLOW_BASE');must(!this.shouldAllowRequest({url:'https://unrelated.invalid/'}),'DENY_NETWORK');
    this.ui=base.includes('ui.invalid');this.frame=document.createElement('iframe');
    const done=new Promise(r=>this.frame.onload=r);if(this.ui)this.frame.srcdoc=html;else this.frame.src=base;document.body.append(this.frame);await done;
   }
   present(){return new Promise(r=>this.close=r)}
   async evaluateJavaScript(code,callback){
    must(callback===false,'PRIMITIVE_ONLY');
    const w=this.frame.contentWindow;
    if(this.ui&&code.startsWith('window.render(')){const f=JSON.parse(code.slice(14,-1));frames.push(f.title)}
    if(this.ui&&code==='window.take()'){
      const b=w.document.querySelector('button');
      if(b&&!b.disabled){if(copied.length===0||b.textContent==='執行集中驗收')b.click();else if(b.textContent==='一鍵複製完整結果')b.click();else{this.close();return ''}}
    }
    const v=w.eval(code);must(['string','boolean','number'].includes(typeof v),'RESULT_TYPE');return v
   }
  }
  class Alert{addAction(){}async presentAlert(){alerts.push(this.message);return 0}}
  class ListWidget{constructor(){this.lines=[]}addText(s){this.lines.push(String(s));return {}}}
  const Script={setWidget:w=>widget.push(w.lines),complete:()=>complete++};
  const Pasteboard={copyString:s=>{copied.push(JSON.parse(s));}};
  const execute=async runsInWidget=>{const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;const args={module:{filename:'/local/SAM.js'},WebView:View,Timer,Request,Data,FileManager,UUID,importModule:p=>mod(dec(files.get(p))),config:{runsInWidget},Script,ListWidget,Pasteboard,Alert};await new AsyncFunction(...Object.keys(args),script)(...Object.values(args))};
  // No database is created by Widget; it may not perform a commit.
  const empty=await S.probeRPC.createNativeRPC(View,S.probeRPC.NAMESPACE,{schedule,readOnly:true});
  let denied=false;try{await empty({kind:'commit',expected:-1,raw:'bad',blobs:[]})}catch(e){denied=String(e).includes('READ_ONLY_CONTEXT')}must(denied,'WIDGET_WRITE');
  await execute(true);must(widget[0].includes('UNQUALIFIED'),'MISSING_DB');
  await execute(false);must(copied.length===1&&copied[0].result==='PASS_IN_THIS_PROCESS',JSON.stringify(copied[0]??alerts));
  const first=copied[0];must(first.checks.length===10&&first.observations.managerUpdate==='COMMITTED'&&first.observations.appUpdate==='COMMITTED','FIRST_BATCH');
  await execute(true);must(widget.at(-1).includes('READ PASS')&&widget.at(-1).includes(first.run.slice(0,12))&&widget.at(-1).includes('Rev '+first.observations.durable.revision),'WIDGET_READBACK');
  await execute(false);const second=copied[1];must(second.result==='PASS_IN_THIS_PROCESS'&&second.observations.prior.run===first.run&&second.observations.prior.phase==='durable','REOPEN_DATA');
  must(second.observations.managerUpdate==='EXISTING_NO_NEW_UPDATE_TEST','REPEAT_CLAIM');
  must(!alerts.length&&writes.length>0&&[...files.keys()].every(p=>!p.startsWith('/tmp/'))&&complete===4,'ENTRY_CLEANUP');
  must(first.legacy.eligibleForDataMigration===false&&first.observations.legacyUnchanged&&first.legacy.manager.confirmed.version==='0.3.7'&&first.legacy.app.installed.version==='0.1.1'&&first.legacy.app.dataDirectoryPresent&&first.legacy.status==='READ_ONLY_PREFLIGHT','MIGRATION_GATE');must(legacyBefore===JSON.stringify([...files].filter(([k])=>k.startsWith('/local/'))),'LEGACY_BYTES_CHANGED');
  return {first:first.checks.length,second:second.checks.length,widget:widget.at(-1),temporaryImports:writes.length};
 }''',{'script':script,'bundle':bundle})
 assert result['first']==10 and result['second']==10,result
 print('PASS installable exact SAM script, two ten-check runs, real Chromium IndexedDB, Widget read-only receipt, legacy preservation, temporary import cleanup')
 print('Widget browser simulation only; not iOS extension proof')
 browser.close()
