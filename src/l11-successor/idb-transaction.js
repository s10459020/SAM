'use strict';
// Executed in the WebView. A successful response is emitted only on transaction complete.
// The database name is an isolated, explicit namespace. No storage reset/fallback.
function idbTransaction(req) {
 return new Promise((resolve,reject)=>{
  let failed=false;const fail=e=>{failed=true;reject(new Error(String(e?.message||e||'IDB_ERROR')))};
  if(req.db!=='sam-l11-candidate-test')return fail('DB_NAME');
  if(!['head','snapshot','read','blob','commit'].includes(req.kind))return fail('RPC_KIND');
  const open=indexedDB.open(req.db,1);
  open.onerror=()=>fail(open.error);open.onblocked=()=>fail('DB_BLOCKED');
  open.onupgradeneeded=()=>{if(req.existingOnly===true){open.transaction.abort();fail('DB_NOT_PRESENT');return}const d=open.result;d.createObjectStore('control');d.createObjectStore('revisions');d.createObjectStore('programs');d.createObjectStore('appdata');};
  open.onsuccess=()=>{
   const db=open.result;if(failed){db.close();return}let tx,result;
   try{
    const writing=req.kind==='commit', names=['control','revisions','programs','appdata'];
    tx=db.transaction(names,writing?'readwrite':'readonly');
    const control=tx.objectStore('control'),revs=tx.objectStore('revisions');
    tx.oncomplete=()=>{db.close();resolve(result)};
    tx.onabort=()=>{db.close();fail(tx.error||'TX_ABORTED')};
    const head=control.get('head');
    head.onsuccess=()=>{
     const n=head.result??-1;
     if(req.kind==='head'){result={revision:n};return}
     if(req.kind==='snapshot'){const ids=[...new Set([n,...(req.revisions||[])])].filter(x=>Number.isSafeInteger(x)&&x>=0);result={revision:n,records:{}};for(const id of ids){const r=revs.get(id);r.onsuccess=()=>{if(r.result!==undefined)result.records[id]=r.result}}return}
     if(req.kind==='read'){const r=revs.get(req.revision);r.onsuccess=()=>{result=r.result??null};return}
     if(req.kind==='blob'){if(!['programs','appdata'].includes(req.store)||typeof req.key!=='string'){tx.abort();return}const r=tx.objectStore(req.store).get(req.key);r.onsuccess=()=>{result=r.result??null};return}
     if(!writing||!Number.isSafeInteger(req.expected)||req.expected< -1||typeof req.raw!=='string'||!req.raw.length){tx.abort();return}
     if(!Array.isArray(req.blobs)||req.blobs.length>16){tx.abort();return}
     const keys=new Set();for(const b of req.blobs){if(!b||!['programs','appdata'].includes(b.store)||typeof b.key!=='string'||typeof b.raw!=='string'||keys.has(b.store+':'+b.key)){tx.abort();return}keys.add(b.store+':'+b.key)}
     const revision=req.expected+1, prior=revs.get(revision);
     prior.onsuccess=()=>{
      if(prior.result!==undefined){result={status:prior.result===req.raw?'ALREADY_COMMITTED':'CONFLICT',revision};if(result.status==='ALREADY_COMMITTED')for(const b of req.blobs){const r=tx.objectStore(b.store).get(b.key);r.onsuccess=()=>{if(r.result!==b.raw)result.status='CONFLICT'}}return}
      if(n!==req.expected){result={status:'CONFLICT'};return}
      for(const b of req.blobs){if(!['programs','appdata'].includes(b.store)||typeof b.key!=='string'||typeof b.raw!=='string'){tx.abort();return}const st=tx.objectStore(b.store),get=st.get(b.key);get.onsuccess=()=>{if(get.result===undefined)st.add(b.raw,b.key);else if(get.result!==b.raw)tx.abort()};}
      revs.add(req.raw,revision);control.put(revision,'head');result={status:'COMMITTED',revision};
      if(req.abort===true)tx.abort(); // probe only, not a runtime operation
     };
    };
   }catch(e){try{tx?.abort()}catch{}db.close();fail(e)}
  };
 });
}
module.exports={idbTransaction};
