'use strict';
// L11 isolated probe only. No FileManager, network, product state, or Script.complete.
const DB='sam-l11-probe-shared-v1', ORIGIN='https://sam-l11-storage.invalid';
function transaction(q){return new Promise((resolve,reject)=>{
 const fail=e=>reject(Error(String(e?.message||e||'IDB_ERROR')));
 if(q.db!=='sam-l11-probe-shared-v1')return fail('DB_SCOPE');
 const o=indexedDB.open(q.db,1);
 o.onerror=()=>fail(o.error);o.onblocked=()=>fail('DB_BLOCKED');
 o.onupgradeneeded=()=>{for(const s of ['control','revisions','programs','appdata'])o.result.createObjectStore(s)};
 o.onsuccess=()=>{const db=o.result;let tx,result;
 try{tx=db.transaction(['control','revisions','programs','appdata'],q.kind==='commit'?'readwrite':'readonly');
 const c=tx.objectStore('control'),r=tx.objectStore('revisions'),p=tx.objectStore('programs'),d=tx.objectStore('appdata');
 tx.oncomplete=()=>{db.close();resolve(result)};tx.onabort=()=>{db.close();fail(tx.error||'TX_ABORTED')};
 const h=c.get('head');h.onsuccess=()=>{const n=h.result??-1;
 if(q.kind==='head'){result={revision:n};return}
 if(q.kind==='read'){const a=r.get(q.revision);a.onsuccess=()=>{result=a.result??null};return}
 if(q.kind==='bundle'){result={head:n,revision:null,program:null,data:null};for(const [s,k] of [[r,'revision'],[p,'program'],[d,'data']]){const a=s.get(q.revision);a.onsuccess=()=>{result[k]=a.result??null}}return}
 if(q.kind!=='commit'||!Number.isSafeInteger(q.expected)||q.expected< -1||typeof q.raw!=='string'||!q.raw.length){tx.abort();return}
 const revision=q.expected+1,a=r.get(revision);a.onsuccess=()=>{
 if(a.result!==undefined){result={status:a.result===q.raw?'ALREADY_COMMITTED':'CONFLICT',revision};return}
 if(n!==q.expected){result={status:'CONFLICT'};return}
 r.add(q.raw,revision);if(q.bundle===true){p.add('program:'+q.raw,revision);d.add('data:'+q.raw,revision)}c.put(revision,'head');result={status:'COMMITTED',revision};if(q.abort===true)tx.abort();
 }};
 }catch(e){try{tx?.abort()}catch{}db.close();fail(e)}
 };
})}
async function runProbe({makeRPC,nonce,environment=[]}){
 const out={scope:'synthetic isolated database only',suite:'L11-C01-batch-v1',run:nonce(),observations:{},environment,checks:[]},v=out.observations;
 const step=async(id,label,requires,work)=>{const row={id,label,status:'SKIP'};out.checks.push(row);if(!requires.every(k=>out.checks.some(r=>r.id===k&&r.status==='PASS'))){row.reason='PREREQUISITE';return false}try{await work();row.status='PASS';return true}catch(e){row.status='FAIL';row.error=String(e);return false}};
 const must=(x,m)=>{if(!x)throw Error(m)};let a,b,c,expected,winner,current;
 await step('01','WebView A 與讀取橋接',[],async()=>{a=await makeRPC();v.headA=(await a({kind:'head'})).revision;must(Number.isSafeInteger(v.headA)&&v.headA>=-1,'HEAD_A')});
 await step('02','WebView B 與讀取橋接',[],async()=>{b=await makeRPC();v.headB=(await b({kind:'head'})).revision;must(Number.isSafeInteger(v.headB)&&v.headB>=-1,'HEAD_B')});
 await step('03','兩視圖初始狀態與前次資料',['01','02'],async()=>{v.initial=[v.headA,v.headB];must(v.headA===v.headB,'VIEWS_NOT_SHARED');expected=v.headA;v.priorRun=expected>=0?await a({kind:'read',revision:expected}):null;if(expected>=0){must(typeof v.priorRun==='string','PRIOR_READ');must(await b({kind:'read',revision:expected})===v.priorRun,'PRIOR_MISMATCH')}});
 const rawA=JSON.stringify({run:out.run,writer:'A'}),rawB=JSON.stringify({run:out.run,writer:'B'});
 await step('04','並行排他提交',['03'],async()=>{v.race=await Promise.all([a({kind:'commit',expected,raw:rawA,bundle:true}),b({kind:'commit',expected,raw:rawB,bundle:true})]);must(v.race.filter(x=>x.status==='COMMITTED').length===1&&v.race.filter(x=>x.status==='CONFLICT').length===1,'NOT_EXCLUSIVE');winner=v.race[0].status==='COMMITTED'?rawA:rawB;current=expected+1});
 const intact=(x,n,raw)=>x.head===n&&x.revision===raw&&x.program==='program:'+raw&&x.data==='data:'+raw;
 await step('05','第三視圖與完整提交讀回',['04'],async()=>{c=await makeRPC();v.reopen=await c({kind:'bundle',revision:current});must(intact(v.reopen,current,winner),'READBACK_BUNDLE')});
 await step('06','跨資料區交易中止',['05'],async()=>{let rejected=false;try{await c({kind:'commit',expected:current,raw:'aborted:'+out.run,bundle:true,abort:true})}catch(e){if(!String(e).includes('TX_ABORTED'))throw e;rejected=true}must(rejected,'ABORT_NOT_REJECTED');v.afterAbort=await a({kind:'bundle',revision:current+1});must(v.afterAbort.head===current&&v.afterAbort.revision===null&&v.afterAbort.program===null&&v.afterAbort.data===null,'PARTIAL_ABORT');must(intact(await b({kind:'bundle',revision:current}),current,winner),'PRIOR_CHANGED')});
 await step('07','精確重試與防重',['05'],async()=>{v.retry=await b({kind:'commit',expected,raw:winner,bundle:true});must(v.retry.status==='ALREADY_COMMITTED','RETRY');must(intact(await a({kind:'bundle',revision:current}),current,winner),'RETRY_MUTATED')});
 await step('08','過期寫入者與不同交易拒絕',['05'],async()=>{v.stale=await a({kind:'commit',expected,raw:'stale:'+out.run,bundle:true});must(v.stale.status==='CONFLICT','STALE_ACCEPTED');must(intact(await b({kind:'bundle',revision:current}),current,winner),'STALE_MUTATED')});
 // A second revision provides a stronger late-writer test; no further write
 // if any previous safety check is uncertain. All other checks above are independent.
 await step('09','後續提交與歷史版本保全',['06','07','08'],async()=>{const raw=JSON.stringify({run:out.run,writer:'NEXT'});v.next=await b({kind:'commit',expected:current,raw,bundle:true});must(v.next.status==='COMMITTED','NEXT_COMMIT');must(intact(await c({kind:'bundle',revision:current+1}),current+1,raw),'NEXT_READBACK');const old=await c({kind:'bundle',revision:current});must(old.head===current+1&&old.revision===winner&&old.program==='program:'+winner&&old.data==='data:'+winner,'HISTORY_CHANGED');v.late=await a({kind:'commit',expected:current,raw:'late:'+out.run,bundle:true});must(v.late.status==='CONFLICT','LATE_ACCEPTED');must(intact(await c({kind:'bundle',revision:current+1}),current+1,raw),'LATE_MUTATED')});
 out.result=out.checks.every(x=>x.status==='PASS')?'PASS_IN_THIS_PROCESS':'UNQUALIFIED';
 out.error=out.checks.find(x=>x.status==='FAIL')?.error??null;
 out.limitations=['Second independent SAM execution is required to establish persistence.','Same-process WebViews do not establish app/extension shared storage or crash durability.','No production data or write authorization.'];return out;
}
// WebKit evaluates the immediate result as well as asynchronous callbacks.
 // The only values crossing this bridge are primitive strings, never a Promise.
function startCode(id,q){return '(()=>{const slot={id:'+JSON.stringify(id)+',result:""};window.__samL11Probe=slot;('+transaction.toString()+')('+JSON.stringify({...q,db:DB})+').then(v=>{slot.result=JSON.stringify({ok:true,value:v})},e=>{slot.result=JSON.stringify({ok:false,error:String(e)})});return "STARTED"})()'}
function readCode(id){return '(()=>{const s=window.__samL11Probe;return s&&s.id==='+JSON.stringify(id)+'?s.result:"STALE"})()'}
async function nativeProbe({WebView,nonce,schedule}){
 const bounded=async work=>{let stop;try{return await Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{stop=schedule(5000,()=>reject(Error('PROBE_TIMEOUT')))})])}finally{stop?.()}};
 const environment=[];
 const makeRPC=async()=>{const w=new WebView(),info={view:environment.length+1,stage:'LOAD_HTML'};environment.push(info);
 // loadHTML itself can be subject to the navigation callback. Allow the exact
 // synthetic base navigation; the document contains no external resources.
 w.shouldAllowRequest=request=>{const url=typeof request==='string'?request:request?.url;return url===ORIGIN+'/'||url===ORIGIN||url==='about:blank'};
 await bounded(()=>w.loadHTML('<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><title>SAM transaction</title>',ORIGIN+'/'));
 info.stage='ORIGIN';info.origin=await bounded(()=>w.evaluateJavaScript('location.origin',false));if(info.origin!==ORIGIN)throw Error('ORIGIN_UNAVAILABLE: '+info.origin);
 info.stage='IDB_AVAILABLE';info.indexedDB=await bounded(()=>w.evaluateJavaScript('typeof indexedDB !== "undefined"',false));if(info.indexedDB!==true)throw Error('IDB_UNAVAILABLE');info.stage='READY';
 let sequence=0,active=false;
 return async q=>{if(active)throw Error('RPC_BUSY');active=true;
  const id=String(++sequence);info.lastRPC={kind:q.kind,stage:'START'};
  try{
   const started=await bounded(()=>w.evaluateJavaScript(startCode(id,q),false));if(started!=='STARTED')throw Error('RPC_START');
   info.lastRPC.stage='POLL';const deadline=Date.now()+5000;
   while(Date.now()<deadline){
    const raw=await bounded(()=>w.evaluateJavaScript(readCode(id),false));
    if(typeof raw!=='string'||raw==='STALE')throw Error('RPC_RESPONSE_TYPE');
    if(raw){const r=JSON.parse(raw);info.lastRPC.stage='RESULT';if(r?.ok!==true)throw Error(r?.error||'UNKNOWN_TRANSACTION');return r.value}
    await new Promise(resolve=>schedule(60,resolve));
   }
   throw Error('RPC_TIMEOUT');
  }finally{active=false}
 };
 };return runProbe({makeRPC,nonce,environment});
}
module.exports={nativeProbe,runProbe,transaction,startCode,readCode};
