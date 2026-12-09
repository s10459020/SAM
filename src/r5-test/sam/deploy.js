'use strict';
const {sha256}=require('./sha256'),{cmp,version,eq}=require('./source'),{body}=require('./script-body');
const need=(x,m)=>{if(!x)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
// Bounded, synchronous, one invocation. NOT a cross-process lock or native CAS.
function deployment({io,other,hash=sha256,compile,channel}){
 const path=a=>{need(/^[A-Za-z][A-Za-z0-9_-]{0,63}\.js$/.test(a.file),'FILE');return a.file},read=p=>io.exists(p)?io.read(p):null,digest=b=>b===null?null:hash(b);
 const check=a=>{const p=path(a);for(const n of [p,p+'.backup',p+'.stage',p+'.receipt',p+'.intent']){need(!other.existsCase(n),'ROOT_CONFLICT');need(!io.caseConflict(n),'CASE_CONFLICT');if(io.exists(n))need(io.isFile(n),'PATH')}return p};
 const json=p=>{const x=read(p);if(x===null)return null;try{return JSON.parse(io.decode(x))}catch{return null}};
 const put=(p,b)=>{io.write(p,b);need(digest(read(p))===digest(b),'WRITE_READBACK')},obj=(p,v)=>put(p,io.encode(JSON.stringify(v))),rm=p=>{if(io.exists(p))io.remove(p);need(!io.exists(p),'REMOVE_READBACK')};
 const owned=(r,a)=>r&&r.appId===a.id&&r.file===a.file&&r.repoId===a.repoId&&r.repo===a.repo&&r.contract==='scriptable-script/v1';
 // Only installed script identity may ignore the recognized platform icon prefix; all candidates, backups, intent and precommit snapshots are raw bytes.
 function receiptMatches(b,r){if(b===null||!r?.script)return false;if(r.script.bytes===b.length&&r.script.sha256===digest(b))return true;try{const raw=io.decode(b);if(digest(io.encode(raw))!==digest(b))return false;const plain=body(raw);if(plain===raw)return false;const bytes=io.encode(plain);return r.script.bytes===bytes.length&&r.script.sha256===digest(bytes)}catch{return false}}
 const validIntent=(v,a)=>v&&v.schema==='sam-deploy-intent/v2'&&owned(v.target,a)&&v.target.channel===channel&&version(v.target.version)&&v.target.script?.sha256===v.next&&hex(v.next)&&(v.old===null||hex(v.old));
 function snapshot(a){const p=check(a);return {entry:digest(read(p)),backup:digest(read(p+'.backup')),stage:digest(read(p+'.stage')),receipt:digest(read(p+'.receipt')),intent:digest(read(p+'.intent'))}}
 function status(a){const p=check(a),b=read(p),r=json(p+'.receipt'),observedSnapshot=snapshot(a);if(io.exists(p+'.intent')){const pending=json(p+'.intent'),valid=validIntent(pending,a),observed=digest(b);return {snapshot:observedSnapshot,state:'pending',recoverable:valid,version:valid?pending.target.version:undefined,target:valid?pending.target:null,observed,repairable:valid&&channel==='test'&&observed!==pending.old&&!receiptMatches(b,pending.target)&&(!io.exists(p+'.stage')||digest(read(p+'.stage'))===pending.next)&&(pending.old===null?!io.exists(p+'.backup'):digest(read(p+'.backup'))===pending.old)}}
  if(b===null)return {snapshot:observedSnapshot,state:'absent'};if(owned(r,a)&&r.channel===channel&&version(r.version)&&receiptMatches(b,r))return {snapshot:observedSnapshot,state:'known',version:r.version,target:r};return {snapshot:observedSnapshot,state:'unknown'}}
 let busy=false;
 function guarded(fn){need(!busy,'BUSY');busy=true;try{return fn()}finally{busy=false}}
 function deploy(a,t,b,{confirmed=false,repairObserved=undefined,expectedSnapshot=undefined}={}){if(!confirmed)return 'CANCELLED';return guarded(()=>{
  need(owned(t,a)&&t.channel===channel&&version(t.version)&&b.length>0&&b.length<=262144&&b.length===t.script?.bytes&&hex(t.script?.sha256)&&digest(b)===t.script.sha256,'NEW_PACKAGE');const code=io.decode(b);need(digest(io.encode(code))===digest(b),'SCRIPT_ENCODING');compile(code);
  if(expectedSnapshot!==undefined)need(eq(snapshot(a),expectedSnapshot),'CONFIRMATION_STALE');
  const p=check(a),backup=p+'.backup',stage=p+'.stage',receipt=p+'.receipt',intent=p+'.intent',next=digest(b),prior=json(receipt),old=read(p),observed=digest(old),pending=json(intent),candidatePresent=receiptMatches(old,t);
  if(io.exists(receipt)){
   if(prior===null){need(channel==='test'&&validIntent(pending,a)&&eq(pending.target,t)&&candidatePresent&&(pending.old===null?!io.exists(backup):digest(read(backup))===pending.old),'RECEIPT_UNKNOWN')}
   else{need(owned(prior,a)&&version(prior.version)&&hex(prior.script?.sha256),'RECEIPT_UNKNOWN');need(prior.channel===channel,'CHANNEL_CONFLICT');need(cmp(t.version,prior.version)>=0,'DOWNGRADE');if(prior.version===t.version)need(eq(prior,t),'REMOTE_DRIFT')}
  }
  let retained=observed;
  if(io.exists(intent)){
   need(validIntent(pending,a),'INTENT_UNKNOWN');need(eq(pending.target,t)&&pending.next===next,'RECOVERY_TARGET');retained=pending.old;
   // Exact remote bytes may reconstruct a missing stage, never overwrite a different stage.
   if(io.exists(stage))need(digest(read(stage))===next,'STAGE_CHANGED');
   // Unknown installed bytes still require explicit observed Test repair and an intact original backup.
   if(observed!==retained&&!candidatePresent){need(channel==='test'&&repairObserved!==undefined&&repairObserved===observed,'RECOVERY_REQUIRED');need(retained===null?!io.exists(backup):digest(read(backup))===retained,'BACKUP_REQUIRED')}
   if(retained!==null&&digest(read(backup))!==retained){need(observed===retained,'BACKUP_REQUIRED');put(backup,old)}
   if(retained===null)need(!io.exists(backup),'UNOWNED_BACKUP');
  }else{
   // Never destroy unexplained sidecars before a durable intent. A previous stage with exact candidate is reusable.
   if(io.exists(stage))need(digest(read(stage))===next,'UNOWNED_STAGE');
   if(!io.exists(stage)&&prior&&eq(prior,t)&&receiptMatches(old,t))return 'DEPLOYED';
   if(io.exists(backup)&&!prior){need(old!==null&&digest(read(backup))===observed,'UNOWNED_BACKUP')}
   if(old===null&&io.exists(backup))need(false,'UNOWNED_BACKUP');
   if(old!==null)put(backup,old);
  }
  if(!io.exists(stage))put(stage,b);const transaction={schema:'sam-deploy-intent/v2',target:t,old:retained,next};if(!eq(pending,transaction))obj(intent,transaction);
  check(a);need(eq(json(intent),transaction),'INTENT_CHANGED');need(digest(read(p))===observed,'CHANGED');need(digest(read(stage))===next,'STAGE_CHANGED');if(retained!==null)need(digest(read(backup))===retained,'BACKUP_CHANGED');
  try{if(!candidatePresent)io.write(p,b);
   need(receiptMatches(read(p),t),'READBACK');if(retained!==null)need(digest(read(backup))===retained,'BACKUP_CHANGED');need(eq(json(intent),transaction),'INTENT_CHANGED');need(digest(read(stage))===next,'STAGE_CHANGED');obj(receipt,t);need(receiptMatches(read(p),t),'READBACK');need(eq(json(intent),transaction),'INTENT_CHANGED');if(retained!==null)need(digest(read(backup))===retained,'BACKUP_CHANGED');need(digest(read(stage))===next,'STAGE_CHANGED');rm(stage);need(receiptMatches(read(p),t),'READBACK');rm(intent);return 'DEPLOYED';
  }catch(e){throw Error('DEPLOYMENT_UNKNOWN:'+String(e.message||e))}
 })}
 function remove(a,confirmed,expectedSnapshot){if(!confirmed)return 'CANCELLED';return guarded(()=>{need(a.id!=='sam','REMOVE_SAM');if(expectedSnapshot!==undefined)need(eq(snapshot(a),expectedSnapshot),'CONFIRMATION_STALE');const p=check(a);need(!io.exists(p+'.intent'),'RECOVERY_REQUIRED');const r=json(p+'.receipt');if(io.exists(p+'.receipt')){need(owned(r,a)&&r.channel===channel,'CHANNEL_CONFLICT')}else need(!io.exists(p+'.backup')&&!io.exists(p+'.stage'),'UNOWNED_SIDECAR');rm(p);for(const x of ['.receipt','.backup','.stage'])rm(p+x);return 'REMOVED'})}
 return {status,deploy,remove};}
function nativeIO(fm,dir,Data){const p=n=>fm.joinPath(dir,n),bytes=n=>{const d=fm.read(p(n));need(d,'READ');return d};return {exists:n=>fm.fileExists(p(n)),isFile:n=>!fm.isDirectory(p(n)),read:n=>bytes(n).getBytes(),write:(n,b)=>fm.write(p(n),Data.fromBytes(Array.from(b))),replace:(a,b)=>{const d=bytes(a),expected=sha256(d.getBytes());fm.write(p(b),d);need(sha256(bytes(b).getBytes())===expected,'REPLACE_READBACK');fm.remove(p(a));need(!fm.fileExists(p(a)),'STAGE_CLEANUP')},remove:n=>fm.remove(p(n)),decode:b=>Data.fromBytes(Array.from(b)).toRawString(),encode:s=>Data.fromString(s).getBytes(),existsCase:n=>fm.listContents(dir).some(x=>x.toLowerCase()===n.toLowerCase()),caseConflict:n=>fm.listContents(dir).some(x=>x!==n&&x.toLowerCase()===n.toLowerCase())}}
module.exports={deployment,nativeIO};
