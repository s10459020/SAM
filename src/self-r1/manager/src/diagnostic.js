'use strict';
// D1: fixed local metadata only. Never execute old code, inspect App data, mutate locks or emit raw content.
const {canon}=require('./source');
function diagnosticR2(p,entry,view){
 const root='SAM-R2-manager',name='SAM-R2-lock-global-sam-manager',lock=name+'.json';
 const out={diagnostic:'SAM-R2-D1',appStatus:['SAFE_STOP','ENTRY_MISSING','NOT_INSTALLED','INSTALLED'].includes(view?.status)?view.status:'UNKNOWN',appError:typeof view?.error==='string'&&/^[A-Z0-9_]{1,80}$/.test(view.error)?view.error:null,entryStorage:['local','icloud'].includes(entry.storage)?entry.storage:'UNKNOWN'};
 try{
  out.root=p.kind(root);out.lock=p.kind(lock);out.tempCount=p.list('').filter(n=>n.startsWith(name+'-')&&n.endsWith('.tmp')).length;
  if(out.root==='DIRECTORY'){
   out.r2v1=p.kind(root+'/v1');out.rootExtraCount=p.list(root).filter(n=>n!=='v1').length;
   if(out.r2v1==='DIRECTORY'){
    const v=root+'/v1',names=p.list(v);out.test=p.kind(v+'/test');out.official=p.kind(v+'/official');out.otherChannelCount=names.filter(n=>!['test','official'].includes(n)).length;
   }
  }
  if(out.lock==='FILE'){
   const raw=p.readLock();out.textLength=raw.length;out.exactPrefix=raw.startsWith('{"active":');out.leadingBOM=raw.charCodeAt(0)===0xFEFF;out.leadingWhitespace=/^\s/.test(raw)&&!out.leadingBOM;
   if(raw.length>262144){out.format='OVERSIZE'}else{
    const normalized=raw.replace(/^\uFEFF/,'').trim();out.format=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(normalized)?'UUID':/^[0-9a-f]{32}$/i.test(normalized)?'HEX32':normalized===''?'EMPTY':'OTHER';
    try{const j=JSON.parse(normalized);if(j&&typeof j==='object'&&!Array.isArray(j)){
     out.format=j.schema==='sam-r2-retired-by-loader-v2/v1'?'RETIREMENT_JSON':'OTHER_JSON';out.canonicalExact=raw===canon(j);out.canonicalAfterTrim=normalized===canon(j);out.ownerStorage=['local','icloud'].includes(j.owner?.storage)?j.owner.storage:'UNKNOWN';out.ownerEntryMatch=!!(j.owner&&j.owner.path===entry.path&&j.owner.storage===entry.storage&&j.owner.channel==='test');out.fileCount=Array.isArray(j.files)?j.files.length:null;out.active=['0.1.5','0.1.6'].includes(j.active)?j.active:'UNKNOWN';
    }}catch(_){}
   }
  }
  out.branch=out.tempCount>0?'TEMP_PRESENT':out.root==='MISSING'?(out.lock==='MISSING'?'FRESH':'ROOT_MISSING_LOCK_PRESENT'):out.lock==='MISSING'?'LOCK_MISSING':out.lock!=='FILE'?'LOCK_NOT_FILE':!out.exactPrefix?'LOCK_PREFIX_MISMATCH':'PREFIX_OK_FULL_EVIDENCE_REQUIRED';
 }catch(_){out.branch='READ_FAILED'}
 return out;
}
// Only these exact paths are admitted; the raw lock never crosses the diagnostic boundary.
function nativeDiagnostic(fm,entry,view){const doc=fm.documentsDirectory(),root='SAM-R2-manager',lock='SAM-R2-lock-global-sam-manager.json';
 const at=r=>{if(!['',root,root+'/v1',root+'/v1/test',root+'/v1/official',lock].includes(r))throw Error('DIAGNOSTIC_PATH');return r?fm.joinPath(doc,r):doc};
 return diagnosticR2({kind:r=>{const f=at(r);return !fm.fileExists(f)?'MISSING':fm.isDirectory(f)?'DIRECTORY':'FILE'},list:r=>fm.listContents(at(r)),readLock:()=>fm.readString(at(lock))},entry,view);
}
module.exports={diagnosticR2,nativeDiagnostic};
