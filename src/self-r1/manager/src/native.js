'use strict';
const {must,finalOK}=require('./source');const {appEngine}=require('./app-engine');const {controller}=require('./controller');const {page}=require('./page');const {nativeDiagnostic}=require('./diagnostic');const {nativeProbe}=require('./idb-probe');
function native(ctx){const fm=FileManager.local(),cloud=FileManager.iCloud(),entryFM=ctx.entry.storage==='icloud'?cloud:fm,doc=fm.documentsDirectory(),entryDoc=entryFM.documentsDirectory(),entryPaths=['MoneyWidget.js','MoneyWidget-Test.js'].map(n=>entryFM.joinPath(entryDoc,n));must(ctx.entry.path===entryFM.joinPath(entryDoc,'SAM.js'),'ENTRY_UNKNOWN');const root=fm.joinPath(doc,'SAM-R2');const inside=x=>{must(typeof x==='string'&&!x.split('/').some(s=>s==='.'||s==='..'),'PATH');if(entryPaths.includes(x)){must(x===entryPaths[ctx.channel==='test'?1:0],'APP_CHANNEL_WRITE_BOUNDARY');return x;}if(x===root||x===fm.joinPath(root,'l3-owner.json'))return x;const tail=x.startsWith(root+'/')?x.slice(root.length+1):null;const key='SAM-R2-lock-'+ctx.channel+'-moneywidget';if(x===fm.joinPath(doc,key+'.json')||x.startsWith(fm.joinPath(doc,key+'-'))&&x.endsWith('.tmp')&&/^[-a-zA-Z0-9]+\.tmp$/.test(x.slice(doc.length+1)))return x;must(tail!==null,'APP_WRITE_BOUNDARY');const a=tail.split('/');must(a[0]===ctx.channel&&(a.length===1||a[1]==='apps'&&(a.length===2||a[2]==='moneywidget'&&(a.length===3||a.length===4&&['owner.json','program.js','installed.json','data','pending.json','candidate.js','l3-prior.js','l3-prior.json'].includes(a[3])))),'APP_WRITE_BOUNDARY');return x};const storage=x=>entryPaths.includes(x)?entryFM:fm;
 const p={diagnose:view=>nativeDiagnostic(fm,ctx.entry,view),copyDiagnostic:report=>Pasteboard.copyString(report),documents:doc,join:(a,b)=>fm.joinPath(a,b),entryPath:c=>entryPaths[c==='test'?1:0],otherEntryExists:()=>{const other=entryFM===fm?cloud:fm;return other.fileExists(other.joinPath(other.documentsDirectory(),ctx.channel==='test'?'MoneyWidget-Test.js':'MoneyWidget.js'))},exists:x=>storage(x).fileExists(x),isDir:x=>storage(x).isDirectory(x),list:x=>fm.listContents(x),read:x=>Array.from(storage(x).read(x).getBytes()),encode:s=>Array.from(Data.fromString(s).getBytes()),decode:b=>Data.fromBytes(b).toRawString('UTF-8'),nonce:()=>UUID.string().replace(/-/g,'').toLowerCase(),mkdir:x=>fm.createDirectory(inside(x),false),write:(x,b)=>{inside(x);must(!x.endsWith('/data'),'DATA_WRITE_FORBIDDEN');storage(x).write(x,Data.fromBytes(b))},copy:(a,b)=>{inside(a);inside(b);must(!b.endsWith('/data'),'DATA_WRITE_FORBIDDEN');fm.copy(a,b)},remove:x=>{inside(x);must(!x.endsWith('/data')&&!storage(x).isDirectory(x),'DATA_REMOVE_FORBIDDEN');storage(x).remove(x)},evaluate:(b,filename)=>{const m={filename,exports:{}};new Function('module','exports',p.decode(b))(m,m.exports);return m.exports},load:x=>importModule(inside(x)),schedule:(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()},request:async(u,a)=>{const r=new Request(u);r.headers={Accept:a,'User-Agent':'SAM-SELF-manager'};r.allowInsecureRequest=false;r.timeoutInterval=20;r.onRedirect=v=>finalOK(u,v.url,a)?v:null;const d=await r.load();return {status:r.response.statusCode,url:r.response.url,bytes:Array.from(d.getBytes())}},approve:(plan,op)=>op.approval(plan)};if(ctx.channel==='test')p.runProbe=()=>nativeProbe({WebView,nonce:p.nonce,schedule:p.schedule});return p}
function bounded(p,work){let stop;return Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{stop=p.schedule(4000,()=>reject(Error('MANAGER_UI_TIMEOUT')))})]).finally(()=>stop?.())}
async function run(ctx,heading){
 let stage='ENTRY',c,live=true,stop,done,presentError=null,lease=null,bridgeFailed=false;const stopped=new Promise(r=>stop=r);
 const closeSignal=()=>{live=false;stop()};
 try{
  const p=native(ctx);lease=typeof ctx.presentation==='function'?ctx.presentation():null;const w=lease?lease.view:new WebView();
  const attachPresentation=()=>Promise.resolve(lease?lease.present():w.present(false)).then(closeSignal,e=>{presentError=e;closeSignal()});
  if(lease?.presented)done=attachPresentation();
  stage='HTML';await bounded(p,async()=>{await w.loadHTML(page(heading));must(await w.evaluateJavaScript("typeof window.render==='function' && typeof window.takeEvent==='function'",false)===true,'MANAGER_PAGE_NOT_READY')});
  // Match successful Loader: present first, then evaluate; serialize bridge calls.
  stage='PRESENT';if(!done)done=attachPresentation();
  const delay=ms=>new Promise(r=>p.schedule(ms,r));
  await Promise.race([delay(300),stopped]);if(presentError)throw presentError;if(!live)return {status:'EXIT'};
  let bridge=Promise.resolve();
  const evaluate=js=>{const task=bridge.then(()=>{if(!live)return null;return bounded(p,()=>w.evaluateJavaScript(js,false))});bridge=task.catch(()=>{bridgeFailed=true});return Promise.race([task,stopped])};
  stage='LOCAL';const engine=appEngine(p,ctx);
  c=controller({ctx,p,engine,render:async f=>{if(live){const result=await evaluate('window.render('+JSON.stringify(f).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+')');if(live)must(result===true,'MANAGER_RENDER_NOT_READY')}}});
  stage='FIRST_RENDER';await c.publish();
  stage='EVENT_LOOP';
  while(live){await Promise.race([delay(300),stopped]);if(!live)break;const e=await evaluate('window.takeEvent()');if(live&&e)c.dispatch(e)
   // Never dismiss the native WebView to update. With a host lease, settle
   // the old controller and bridge, then return HANDOFF and release the view.
   // If a bridge operation is uncertain, do not reuse the surface until it closes.
   if(c.handoffRequested()){stage='HANDOFF_PENDING';if(lease){await c.settled();await bridge;if(live&&!bridgeFailed&&c.handoffRequested()){const result=await c.close();await bridge;closeSignal();return result}}}}
  if(presentError)throw presentError;return await c.close()
 }catch(e){closeSignal();let result;if(c)try{result=await c.close()}catch(closeError){console.error(String(closeError))}console.error(String(e));if(done)await done;const a=new Alert();a.title='SAM 安全停止';a.message=stage+' / '+String(e.message)+'；'+(result?.status==='HANDOFF'?'新版已提交，尚未確認可用；保留原件。':'操作結果須核對，保留原件。');a.addAction('關閉');await a.presentAlert();return result?.status==='HANDOFF'?result:{status:'EXIT'}}finally{lease?.release()}
}
module.exports={native,run};

