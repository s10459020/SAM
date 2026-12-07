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
 const c=tx.objectStore('control'),r=tx.objectStore('revisions');
 tx.oncomplete=()=>{db.close();resolve(result)};tx.onabort=()=>{db.close();fail(tx.error||'TX_ABORTED')};
 const h=c.get('head');h.onsuccess=()=>{const n=h.result??-1;
 if(q.kind==='head'){result={revision:n};return}
 if(q.kind==='read'){const a=r.get(q.revision);a.onsuccess=()=>{result=a.result??null};return}
 if(q.kind!=='commit'||!Number.isSafeInteger(q.expected)||q.expected< -1||typeof q.raw!=='string'||!q.raw.length){tx.abort();return}
 const revision=q.expected+1,a=r.get(revision);a.onsuccess=()=>{
 if(a.result!==undefined){result={status:a.result===q.raw?'ALREADY_COMMITTED':'CONFLICT',revision};return}
 if(n!==q.expected){result={status:'CONFLICT'};return}
 r.add(q.raw,revision);c.put(revision,'head');result={status:'COMMITTED',revision};if(q.abort===true)tx.abort();
 }};
 }catch(e){try{tx?.abort()}catch{}db.close();fail(e)}
 };
})}
async function runProbe({makeRPC,nonce,environment=[]}){const out={scope:'synthetic isolated database only',run:nonce(),observations:{},environment},v=out.observations;
 try{const a=await makeRPC(),b=await makeRPC(),first=await a({kind:'head'}),second=await b({kind:'head'});v.initial=[first.revision,second.revision];v.priorRun=first.revision>=0?await a({kind:'read',revision:first.revision}):null;
 if(!Number.isSafeInteger(first.revision)||first.revision< -1||first.revision!==second.revision)throw Error('VIEWS_NOT_SHARED');
 const expected=first.revision,rawA=JSON.stringify({run:out.run,writer:'A'}),rawB=JSON.stringify({run:out.run,writer:'B'});
 v.race=await Promise.all([a({kind:'commit',expected,raw:rawA}),b({kind:'commit',expected,raw:rawB})]);
 if(v.race.filter(x=>x.status==='COMMITTED').length!==1||v.race.filter(x=>x.status==='CONFLICT').length!==1)throw Error('NOT_EXCLUSIVE');
 const winner=v.race[0].status==='COMMITTED'?rawA:rawB,c=await makeRPC();
 v.reopen=await c({kind:'read',revision:expected+1});if(v.reopen!==winner)throw Error('READBACK');
 try{await c({kind:'commit',expected:expected+1,raw:'aborted',abort:true});throw Error('ABORT_NOT_REJECTED')}catch(e){if(!String(e).includes('TX_ABORTED'))throw e;v.abortError=String(e)}
 v.afterAbort=await a({kind:'head'});if(v.afterAbort.revision!==expected+1)throw Error('ABORT_VISIBLE');
 v.retry=await b({kind:'commit',expected,raw:winner});if(v.retry.status!=='ALREADY_COMMITTED')throw Error('RETRY');
 out.result='PASS_IN_THIS_PROCESS';
 }catch(e){out.result='UNQUALIFIED';out.error=String(e)}
 out.limitations=['Repeat in a new Scriptable execution to check persistence.','Same-process WebViews do not establish app/extension shared storage or crash durability.','No production data or write authorization.'];return out;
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
