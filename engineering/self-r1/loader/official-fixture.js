"use strict";
(function(outer){const modules={"app-engine":function(module,exports,require){
'use strict';
const {managedEntry}=require('./entry');
const {must,eq,canon,compare}=require('./source');
const {sha256Hex}=require('./hash');
const {catalog,appSource,validate,exact}=require('./app-source');
// SAM-R2 App ABI and independent entry retained. L3 ownership of shared root must be known; never claim old roots.
function appEngine(p,ctx){const c=ctx.channel;must(['official','test'].includes(c),'CHANNEL');const id='moneywidget',root=p.join(p.documents,'SAM-R2'),env=p.join(root,c),apps=p.join(env,'apps'),slot=p.join(apps,id),at=n=>p.join(slot,n),entry=p.entryPath(c),data=at('data'),owner=at('owner.json'),code=at('program.js'),meta=at('installed.json'),pending=at('pending.json'),backup=at('l3-prior.js'),backupMeta=at('l3-prior.json'),stage=at('candidate.js'),rootOwner=p.join(root,'l3-owner.json');
 const rootBody={schema:'sam-l3-app-root/v1'},own={schema:'sam-r2-owner/v1',channel:c,appId:id},key='SAM-R2-lock-'+c+'-'+id,lock=p.join(p.documents,key+'.json');
 const entryBytes=p.encode(managedEntry(id,c)),isFile=x=>p.exists(x)&&!p.isDir(x),read=x=>{must(isFile(x),'APP_FILE');return JSON.parse(p.decode(p.read(x)))},text=x=>p.decode(p.read(x)),hash=x=>isFile(x)?sha256Hex(p.read(x)):null;
 const names=x=>{if(!p.exists(x))return [];must(p.isDir(x),'APP_DIRECTORY');return p.list(x).sort()};
 const sameEntry=()=>isFile(entry)&&sha256Hex(p.read(entry))===sha256Hex(entryBytes);
 const legacy=()=>p.list(p.documents).some(n=>n==='SAM-R2-manager'||n==='SAM-R2-lock-global-sam-manager.json'||/^SAM-R2-lock-global-sam-manager-.*\.tmp$/.test(n));
 const locks=()=>p.list(p.documents).filter(n=>n===key+'.json'||n.startsWith(key+'-')&&n.endsWith('.tmp'));
 function snapshot(){must(!p.otherEntryExists?.(),'APP_ENTRY_STORAGE_COLLISION');must(!legacy(),'LEGACY_APP_BOUNDARY_UNPROVEN');if(p.exists(root))must(p.isDir(root)&&isFile(rootOwner)&&eq(read(rootOwner),rootBody),'LEGACY_APP_ROOT_UNKNOWN');for(const x of [env,apps,slot,data])if(p.exists(x))must(p.isDir(x),'APP_DIRECTORY');if(!p.exists(slot)){must(!p.exists(entry),'ENTRY_COLLISION');return {installed:null,dirs:[root,env,apps,slot,data].map(x=>p.exists(x)),files:[],entry:null}}
  must(eq(read(owner),own)&&p.isDir(data),'APP_OWNER');const n=names(slot);let priorTarget=null;must(n.every(x=>['owner.json','program.js','installed.json','data','l3-prior.js','l3-prior.json'].includes(x)),'APP_PENDING_OR_UNKNOWN');must(p.exists(backup)===p.exists(backupMeta),'APP_PRIOR_UNKNOWN');if(p.exists(backup)){priorTarget=validate(read(backupMeta),c);exact(p.read(backup),priorTarget.asset)}must(p.exists(code)===p.exists(meta),'APP_BASELINE');if(!p.exists(code)){must(!p.exists(entry),'ENTRY_COLLISION');return {installed:null,dirs:[true,true,true,true,true],files:n,entry:null,prior:hash(backupMeta),priorTarget}}must(sameEntry(),'ENTRY_COLLISION');const t=validate(read(meta),c);exact(p.read(code),t.asset);return {installed:t,dirs:[true,true,true,true,true],files:n,entry:hash(entry),prior:hash(backupMeta),priorTarget}}
 function inspect(){try{ctx.assertCurrent();must(locks().length===0,'APP_BUSY_OR_INTERRUPTED');const s=snapshot();return {appId:id,name:catalog.name,status:s.installed?'INSTALLED':'NOT_INSTALLED',version:s.installed?.version||null}}catch(e){return {appId:id,name:catalog.name,status:'SAFE_STOP',error:String(e.message),version:null}}}
 function locked(f){return ctx.withCurrent(()=>{must(!legacy()&&locks().length===0,'APP_BUSY_OR_INTERRUPTED');const token=p.nonce(),tmp=p.join(p.documents,key+'-'+token+'.tmp');must(!p.exists(tmp),'APP_TOKEN_COLLISION');const mine=x=>isFile(x)&&text(x)===token;const guard=()=>{must(mine(lock)&&!legacy(),'APP_LOCK_LOST')};try{p.write(tmp,p.encode(token));must(mine(tmp),'APP_LOCK_TEMP');p.copy(tmp,lock);guard();p.remove(tmp);const result=f(guard);guard();return result}finally{try{if(mine(tmp))p.remove(tmp)}finally{if(mine(lock))p.remove(lock)}}})}
 function health(t,bytes,filename){exact(bytes,t.asset);const m=p.evaluate(bytes,filename),identity={component:'app',packageId:id,channel:c,version:t.version,buildCommit:t.buildCommit,api:1,filename},nonce=p.nonce();must(m&&typeof m.describe==='function'&&typeof m.health==='function'&&typeof m.run==='function','APP_MODULE');const a=m.describe(),h=m.health({...identity,nonce,dataRoot:data,compat:{readMin:2,readMax:2,write:2},readOnly:true});must([a,h].every(x=>x&&Object.entries(identity).every(([k,v])=>x[k]===v))&&h.nonce===nonce&&h.healthy===true&&h.compatible===true,'APP_HEALTH');return true}
 function commit(plan,material){must(plan&&['INSTALL','UPDATE','REMOVE'].includes(plan.kind),'APP_PLAN');const old=plan.baseline,t=plan.target;return locked(guard=>{must(eq(snapshot(),old),'APP_BASELINE_CHANGED');must(plan.kind==='REMOVE'?old.installed&&eq(t,old.installed):!old.installed||compare(t.version,old.installed.version)>0,'APP_VERSION');if(plan.kind==='REMOVE'){health(old.installed,p.read(code),code)}else{validate(t,c);exact(material.bytes,t.asset);if(p.exists(data))health(t,material.bytes,stage);else must(!p.exists(slot),'APP_DATA_ROOT_UNKNOWN')}
  const before=new Map(),touched=[];let markerAttempted=false,committed=false;const save=x=>{if(!before.has(x))before.set(x,p.exists(x)?p.read(x):null);if(!touched.includes(x))touched.push(x)};const write=(x,b)=>{guard();save(x);p.write(x,b);must(isFile(x)&&sha256Hex(p.read(x))===sha256Hex(b),'APP_READBACK');guard()};const obj=(x,v)=>write(x,p.encode(JSON.stringify(v)));const del=x=>{guard();save(x);must(isFile(x),'APP_REMOVE_FILE');p.remove(x);must(!p.exists(x),'APP_REMOVE_READBACK');guard()};const ensure=x=>{if(!p.exists(x)){guard();p.mkdir(x);must(p.isDir(x),'APP_DIRECTORY')}else must(p.isDir(x),'APP_DIRECTORY')};
  try{if(!p.exists(root)){ensure(root);obj(rootOwner,rootBody)}for(const x of [env,apps,slot])ensure(x);if(!p.exists(owner))obj(owner,own);ensure(data);if(plan.kind!=='REMOVE')health(t,material.bytes,stage);
   markerAttempted=true;obj(pending,{schema:'sam-l3-app-operation/v1',kind:plan.kind,nonce:p.nonce(),old:old.installed,next:plan.kind==='REMOVE'?null:t});
   // A minimal durable inhibit marker and exact prior program pair, not resumable journal.
   if(old.installed){write(backup,p.read(code));write(backupMeta,p.read(meta));exact(p.read(backup),old.installed.asset);must(eq(read(backupMeta),old.installed),'APP_BACKUP')}
   if(plan.kind==='REMOVE'){del(entry);del(code);del(meta)}else{write(stage,material.bytes);health(t,p.read(stage),stage);write(code,p.read(stage));obj(meta,t);if(!p.exists(entry))write(entry,entryBytes);must(sameEntry(),'APP_ENTRY_READBACK');health(t,p.read(code),code);const loaded=p.load(code),a=loaded.describe(),n=p.nonce(),e={component:'app',packageId:id,channel:c,version:t.version,buildCommit:t.buildCommit,api:1,filename:code},h=loaded.health({...e,nonce:n,readOnly:true,dataRoot:data,compat:material.compat});must([a,h].every(x=>x&&Object.entries(e).every(([k,v])=>x[k]===v))&&h.nonce===n&&h.healthy===true&&h.compatible===true,'APP_CACHE_IDENTITY')}
   // Before removing inhibit, all changes verified. Ordinary failures restore original bytes in same guarded invocation; crash leaves stop marker or backup.
   if(p.exists(stage))del(stage);del(pending);committed=true;const after=snapshot();must(eq(after.installed,plan.kind==='REMOVE'?null:t),'APP_COMMIT_READBACK');return {status:plan.kind==='REMOVE'?'REMOVED_DATA_KEPT':'CONFIRMED',version:after.installed?.version||null};
  }catch(e){if(!committed){try{guard();if(markerAttempted&&!p.exists(pending)){// Deletion may have succeeded before throwing. Accept only exact confirmed state, never rewrite without inhibit.
      try{const after=snapshot();if(eq(after.installed,plan.kind==='REMOVE'?null:t))return {status:plan.kind==='REMOVE'?'REMOVED_DATA_KEPT':'CONFIRMED',version:after.installed?.version||null}}catch(_){};obj(pending,{schema:'sam-l3-app-operation/v1',kind:'STOP',nonce:p.nonce()});}
     // Only restore files touched by this invocation, pending last. Keep directories/data (empty new directories may remain).
     for(const x of [...touched].reverse().filter(x=>x!==pending&&x!==owner&&x!==rootOwner)){guard();const b=before.get(x);if(b===null){if(p.exists(x)){must(isFile(x),'APP_ROLLBACK_FILE');p.remove(x)}}else{p.write(x,b);must(hash(x)===sha256Hex(b),'APP_ROLLBACK_READBACK')}}
     // If setup failed before owner/root marker was complete, retain partial directories for safe stop. Never delete data or directories.
     if(p.exists(owner))must(eq(read(owner),own),'APP_OWNER');if(p.exists(rootOwner))must(eq(read(rootOwner),rootBody),'APP_ROOT_OWNER');guard();if(p.exists(pending))p.remove(pending);
    }catch(rollback){throw Error('APP_SAFE_STOP '+String(e.message)+' / '+String(rollback.message))}}throw e}
 })}
 let busy=false;async function perform(kind,op){must(!busy,'APP_REENTRY');busy=true;try{op.check();ctx.assertCurrent();must(locks().length===0,'APP_BUSY_OR_INTERRUPTED');const baseline=snapshot();if(kind==='REMOVE'){if(!baseline.installed)return {status:'UNCHANGED'};const plan={kind,baseline,target:baseline.installed};if(!await p.approve(plan,op))return {status:'CANCELLED'};op.check();await op.beforeCommit?.();op.check();return commit(plan,null)}must(kind==='INSTALL'||kind==='UPDATE','APP_ACTION');must((kind==='INSTALL')===!baseline.installed,'APP_ACTION_STATE');const t=await op.network(check=>appSource(p,c,check).discover(baseline.installed));op.check();if(!t)return {status:baseline.installed?'UNCHANGED':'NO_RELEASE'};if(!baseline.installed&&baseline.priorTarget){const n=compare(t.version,baseline.priorTarget.version);must(n>=0,'APP_DOWNGRADE');if(n===0)must(eq(t,baseline.priorTarget),'APP_SAME_VERSION_DRIFT')}const first=await op.network(check=>appSource(p,c,check).verify(t));op.check();const plan={kind,baseline,target:t};if(!await p.approve(plan,op))return {status:'CANCELLED'};op.check();ctx.assertCurrent();must(locks().length===0,'APP_BUSY_OR_INTERRUPTED');must(eq(snapshot(),baseline),'APP_BASELINE_CHANGED');const next=await op.network(check=>appSource(p,c,check).verify(t));op.check();must(eq(first.compat,next.compat)&&sha256Hex(first.bytes)===sha256Hex(next.bytes),'APP_TARGET_DRIFT');await op.beforeCommit?.();op.check();return commit(plan,next)}finally{busy=false}}
 return {inspect,perform}}
module.exports={appEngine};


},"app-source":function(module,exports,require){
'use strict';
const {sha256Hex}=require('./hash');
const {must,eq,hex,ver,compare,finalOK}=require('./source');
const REPO='s10459020/MoneyWidget',ID=1481589629,API='https://api.github.com',ROOT=API+'/repos/'+REPO;
const catalog=Object.freeze({appId:'moneywidget',name:'MoneyWidget',repository:REPO,repositoryId:ID});
const stem=c=>'sam-app-moneywidget-'+c, pos=x=>Number.isSafeInteger(x)&&x>0, url=id=>ROOT+'/releases/assets/'+id;
function exact(b,a){must(Array.isArray(b)&&b.length===a.bytes&&sha256Hex(b)===a.sha256,'APP_HASH');return b}
function validate(t,c){must(t&&t.appId==='moneywidget'&&t.channel===c&&t.repository===REPO&&t.repositoryId===ID&&t.api===1&&ver(t.version)&&t.tag===stem(c)+'-v'+t.version&&hex(t.buildCommit,40)&&pos(t.releaseId),'APP_TARGET');for(const [a,s,max] of [[t.asset,'.js',131072],[t.manifest,'.manifest.json',8192]])must(a&&a.name===stem(c)+s&&pos(a.id)&&pos(a.bytes)&&a.bytes<=max&&hex(a.sha256,64)&&eq(a,{id:a.id,name:a.name,bytes:a.bytes,sha256:a.sha256}),'APP_ASSET');must(t.asset.id!==t.manifest.id&&eq(t,{appId:t.appId,channel:c,repository:REPO,repositoryId:ID,tag:t.tag,version:t.version,buildCommit:t.buildCommit,releaseId:t.releaseId,asset:t.asset,manifest:t.manifest,api:1}),'APP_TARGET_SHAPE');return t}
function appSource(p,c,check){must(['official','test'].includes(c),'CHANNEL');async function req(u,a,max){check();const r=await p.request(u,a);check();must(r&&r.status===200&&finalOK(u,r.url,a)&&Array.isArray(r.bytes)&&r.bytes.length<=max,'APP_HTTP');return r.bytes}const get=async(u,max=1048576)=>JSON.parse(p.decode(await req(u,'application/vnd.github+json',max)));
 function asset(r,name){const a=r.assets.filter(x=>x.name===name);must(a.length===1,'APP_ASSET_UNIQUE');const x=a[0];must(x.state==='uploaded'&&x.url===url(x.id)&&typeof x.digest==='string'&&x.digest.startsWith('sha256:'),'APP_ASSET');return {id:x.id,name,bytes:x.size,sha256:x.digest.slice(7)}}
 function target(r){must(r&&pos(r.id)&&r.draft===false&&r.prerelease===(c==='test')&&typeof r.published_at==='string'&&r.published_at.length&&Array.isArray(r.assets)&&typeof r.tag_name==='string'&&r.tag_name.startsWith(stem(c)+'-v'),'APP_RELEASE');return validate({appId:'moneywidget',channel:c,repository:REPO,repositoryId:ID,tag:r.tag_name,version:r.tag_name.slice((stem(c)+'-v').length),buildCommit:r.target_commitish,releaseId:r.id,asset:asset(r,stem(c)+'.js'),manifest:asset(r,stem(c)+'.manifest.json'),api:1},c)}
 async function verify(t){validate(t,c);const repo=await get(API+'/repositories/'+ID);must(repo.id===ID&&repo.full_name===REPO&&repo.private===false,'APP_REPO');must(eq(target(await get(ROOT+'/releases/'+t.releaseId)),t),'APP_TARGET_DRIFT');const ref=await get(ROOT+'/git/ref/tags/'+t.tag,8192);must(ref.ref==='refs/tags/'+t.tag&&ref.object?.type==='commit'&&ref.object.sha===t.buildCommit,'APP_TAG');const m=JSON.parse(p.decode(exact(await req(url(t.manifest.id),'application/octet-stream',8192),t.manifest)));const d=m?.compat?.dataSchema;must(eq(m,{schema:'sam-package-release/v1',component:'app',packageId:'moneywidget',channel:c,version:t.version,buildCommit:t.buildCommit,api:1,updaterApi:{min:1,maxExclusive:2},asset:{name:t.asset.name,bytes:t.asset.bytes,sha256:t.asset.sha256},compat:{platform:'scriptable-ios',dataSchema:{readMin:2,readMax:2,write:2}}}),'APP_MANIFEST');return {compat:d,bytes:exact(await req(url(t.asset.id),'application/octet-stream',131072),t.asset)}}
 async function discover(old){const all=[];let done=false;for(let i=1;i<=10;i++){const r=await get(ROOT+'/releases?per_page=30&page='+i);must(Array.isArray(r)&&r.length<=30,'APP_LIST');for(const x of r)if(x.draft===false&&x.prerelease===(c==='test')&&typeof x.tag_name==='string'&&x.tag_name.startsWith(stem(c)+'-v'))all.push(target(x));if(r.length<30){done=true;break}}must(done&&new Set(all.map(x=>x.version)).size===all.length,'APP_LIST_UNKNOWN');all.sort((a,b)=>compare(b.version,a.version));const t=all[0];if(!t)return null;if(old){const n=compare(t.version,old.version);must(n>=0,'APP_DOWNGRADE');if(n===0){must(eq(t,old),'APP_SAME_VERSION_DRIFT');return null}}return t}
 return {discover,verify}}
module.exports={catalog,appSource,validate,exact,REPO,ID,ROOT};


},"controller":function(module,exports,require){
'use strict';
const {must}=require('./source');
const {selfEngine}=require('./self-engine');
// Host owns all plans. A GUI event can select only an allowlisted action, never paths/targets.
function controller({ctx,p,engine,render}){const self=selfEngine(p,ctx);let closed=false,request=false,blocked=false,ready=false,maintenance='',seq=0,frameId=p.nonce(),session=p.nonce(),phase='LOCAL',message='已讀取本機狀態',plan=null,resolveApproval=null,active=null,op=null,view=engine.inspect(),fault=null,labAck=0;
 const actions=()=>closed||request||blocked?[]:phase==='CHECKING'?['CANCEL']:phase==='PLAN'?['CONFIRM','CANCEL']:phase==='COMMITTING'?[]:[...(view.status==='INSTALLED'?['UPDATE','REMOVE']:view.status==='NOT_INSTALLED'?['INSTALL']:[]),'SAM_UPDATE','REFRESH','EXIT',...(ctx.channel==='test'?['GUI_PROBE']:[])];
 const frame=()=>({session,nonce:frameId,sequence:seq+1,phase,message,manager:{version:ctx.identity.version,channel:ctx.channel},app:view,plan,labAck,maintenance,actions:actions()});
 const publish=async()=>{frameId=p.nonce();await render(frame())};
 function fail(e){fault=e;closed=true;finish('UI_ERROR')}
 function fire(){void publish().catch(fail)}
 function finish(reason){if(op)op.cancel(reason);if(resolveApproval){resolveApproval(false);resolveApproval=null}}
 function refresh(){view=engine.inspect()}
 function operation(){let alive=true,rejectWait=null;const check=()=>must(alive&&!closed,'CANCELLED_OR_CLOSED');return {check,async report(stage){check();message=({SOURCE:'核對 SAM 版本及來源',MANIFEST:'下載並驗證版本清單',DOWNLOAD:'下載 SAM 新版',HASH:'驗證新版完整性'})[stage]||stage;await publish();check()},async beforeCommit(){check();phase='COMMITTING';message='正在進行短時間版本切換，不可清鎖。';await publish();check()},cancel(reason='CANCELLED'){alive=false;rejectWait?.(Error(reason))},async network(work){check();let stop,networkLive=true;const deadline=Date.now()+45000;const scopedCheck=()=>{check();must(networkLive&&Date.now()<deadline,'NETWORK_TIMEOUT')};const t=new Promise((_,reject)=>{rejectWait=reject;stop=p.schedule(45000,()=>{alive=false;reject(Error('NETWORK_TIMEOUT'))})});try{const result=await Promise.race([Promise.resolve().then(()=>work(scopedCheck)),t]);scopedCheck();return result}finally{networkLive=false;rejectWait=null;stop?.()}},async approval(x){check();plan={kind:x.kind,version:x.target.version,channel:x.target.channel,repository:x.target.repository,buildCommit:x.target.buildCommit,releaseId:x.target.releaseId,assetId:x.target.asset.id,sha256:x.target.asset.sha256,bytes:x.target.asset.bytes,old:x.baseline.installed?.version||x.baseline.confirmed?.target.version||null};phase='PLAN';message=x.kind==='SAM_UPDATE'?'確認 SAM 自我更新版本與來源。':'核對精確版本與操作；移除保留資料。';const answer=new Promise(r=>resolveApproval=r);await publish();const yes=await answer;resolveApproval=null;plan=null;if(!yes)return false;check();phase='CHECKING';message='重新驗證已核可來源';await publish();return true}}}
 async function perform(kind){op=operation();phase='CHECKING';message=kind==='REMOVE'?'確認本機 App':'檢查遠端來源';try{await publish();const result=await (kind==='SAM_UPDATE'?self.perform(op):engine.perform(kind,op));if(result.status==='PENDING'){request=true;phase='HANDOFF';message='新版已提交，等待新版介面接替。尚未確認可用。';if(!closed)await publish()}else if(!closed){phase='RESULT';message=result.status;refresh();await publish()}}catch(e){if(!closed){phase='RESULT';message=String(e.message);if(self.commitUncertain()){blocked=true;message='版本提交狀態需重新核對；保留原件。 '+message}else refresh();await publish()}}finally{finish();op=null;plan=null;active=null}}
 // Approval and network are outside locks. Synchronous commit runs without JS event interleaving.
 function dispatch(e){if(closed||!e||Object.keys(e).length!==4||!['session','nonce','sequence','action'].every(k=>Object.prototype.hasOwnProperty.call(e,k))||e.session!==session||e.nonce!==frameId||e.sequence!==seq+1||!actions().includes(e.action))return false;seq++;frameId=p.nonce();if(!ready){try{const result=self.ready();ready=true;if(result.warning)maintenance=result.warning}catch(err){blocked=true;phase='RESULT';message='新版確認失敗；保留原件。 '+String(err.message);fire();return false}}switch(e.action){case 'CANCEL':finish('CANCELLED');return true;case 'CONFIRM':if(!resolveApproval)return false;{const r=resolveApproval;resolveApproval=null;r(true)}return true;case 'GUI_PROBE':labAck++;phase='LOCAL';message='GUI 橋接已回應 '+labAck;fire();return true;case 'REFRESH':refresh();phase='LOCAL';message='已更新本機狀態';fire();return true;case 'SAM_UPDATE':if(active)return false;active=perform('SAM_UPDATE').catch(fail);return true;case 'EXIT':request=false;phase='EXIT';message='請關閉此頁。';closed=true;finish();fire();return true;default:if(active)return false;active=perform(e.action).catch(fail);return true}}
 async function close(){closed=true;finish('CLOSED');if(active)await active;if(request)return {status:'HANDOFF'};if(fault)throw fault;return {status:'EXIT'}}
 return {dispatch,frame,publish,close,handoffRequested:()=>request,settled:()=>active,approval:(plan,o)=>o.approval(plan)}}
module.exports={controller};


},"entry":function(module,exports,require){
"use strict";
const must=(v,m)=>{if(!v)throw Error(m)};
const appId=x=>x==="moneywidget";
const channel=x=>x==="official"||x==="test";
  const SHA256_K = Object.freeze([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function rotr(value, bits) {
    return (value >>> bits) | (value << (32 - bits));
  }

  function sha256Hex(inputBytes) {
    const bytes = Array.from(inputBytes, (value) => value & 0xff);
    const bitLength = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const high = Math.floor(bitLength / 0x100000000);
    const low = bitLength >>> 0;
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((high >>> shift) & 0xff);
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((low >>> shift) & 0xff);

    const hash = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const words = new Array(64);

    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let index = 0; index < 16; index += 1) {
        const start = offset + index * 4;
        words[index] = (
          (bytes[start] << 24) |
          (bytes[start + 1] << 16) |
          (bytes[start + 2] << 8) |
          bytes[start + 3]
        ) >>> 0;
      }
      for (let index = 16; index < 64; index += 1) {
        const x = words[index - 15];
        const y = words[index - 2];
        const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
      }

      let [a, b, c, d, e, f, g, h] = hash;
      for (let index = 0; index < 64; index += 1) {
        const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const choice = (e & f) ^ (~e & g);
        const temp1 = (h + sum1 + choice + SHA256_K[index] + words[index]) >>> 0;
        const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const majority = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (sum0 + majority) >>> 0;
        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      hash[0] = (hash[0] + a) >>> 0;
      hash[1] = (hash[1] + b) >>> 0;
      hash[2] = (hash[2] + c) >>> 0;
      hash[3] = (hash[3] + d) >>> 0;
      hash[4] = (hash[4] + e) >>> 0;
      hash[5] = (hash[5] + f) >>> 0;
      hash[6] = (hash[6] + g) >>> 0;
      hash[7] = (hash[7] + h) >>> 0;
    }

    return hash.map((value) => value.toString(16).padStart(8, "0")).join("");
  }






// Cooperative lock using documented no-overwrite copy. NOT an OS lock or proof
// of atomic cross-process admission. Never expire/steal or delete another owner.
function withAppLock(fm,id,ch,work){
 const dir=fm.documentsDirectory(),j=n=>fm.joinPath(dir,n);
 const key="SAM-R2-lock-"+ch+"-"+id,token=UUID.string(),src=j(key+"-"+token+".tmp"),dst=j(key+".json");
 const own=()=>fm.fileExists(dst)&&fm.readString(dst)===token;
 const cleanSource=()=>{if(fm.fileExists(src)&&fm.readString(src)===token)fm.remove(src)};
 const cleanOwner=()=>{if(own())fm.remove(dst)};
 return (async()=>{
   if(fm.fileExists(dst)||fm.fileExists(src))throw Error("APP_BUSY_OR_INTERRUPTED");
   // All acquisition steps are inside cleanup scope, including a copy or source
   // cleanup that throws after creating our lock. Never remove another token.
   try {
     fm.writeString(src,token);
     fm.copy(src,dst);
     if(!own())throw Error("LOCK_OWNERSHIP");
     cleanSource();
     return await work(()=>{if(!own())throw Error("LOCK_LOST")});
   }finally{
     // Attempt both even if one cleanup fails; don't retry business work.
     try{cleanSource()}finally{cleanOwner()}
   }
 })();
}
// A surviving token is not proof of abandonment; only inspect, never steal it.
function lockStatus(fm,id,ch){
 if(!appId(id)||!channel(ch))throw Error("LOCK_SCOPE");
 const name="SAM-R2-lock-"+ch+"-"+id+".json",p=fm.joinPath(fm.documentsDirectory(),name);
 return {status:fm.fileExists(p)?"BUSY_OR_INTERRUPTED":"NO_LOCK",name,automaticUnlock:false};
}

// Fixed standalone entry. The hash function is embedded from the same source.
// Never run an App while a manager transaction is pending.
function managedEntry(id,ch){
 must(appId(id)&&channel(ch),"ENTRY_CONFIG");
 return '"use strict";\n'+
 'const SHA256_K='+JSON.stringify(SHA256_K)+';\n'+rotr.toString()+'\n'+sha256Hex.toString()+'\n'+withAppLock.toString()+'\n'+
 '('+(function entryRuntime(id,ch){
   const fail=m=>{throw Error(m)};
   const fm=FileManager.local(),join=(a,b)=>fm.joinPath(a,b);
   const root=join(join(join(join(fm.documentsDirectory(),"SAM-R2"),ch),"apps"),id);
   const get=n=>join(root,n),read=n=>JSON.parse(fm.readString(get(n)));
   const pending=()=>["pending.json","candidate.js","recovery.js","recovery.json"].some(n=>fm.fileExists(get(n)));
   function checkFiles(expected,verifyHash=true){
     if(!fm.fileExists(get("owner.json"))||!fm.fileExists(get("installed.json")))fail("NOT_INSTALLED");
     const o=read("owner.json"),t=read("installed.json"),code=get("program.js");
     if(o.schema!=="sam-r2-owner/v1"||o.appId!==id||o.channel!==ch||t.appId!==id||t.channel!==ch)fail("OWNER");
     if(pending())fail("PENDING_SAFE_STOP");
     if(!fm.fileExists(code))fail("NOT_INSTALLED");
     if(verifyHash){const b=Array.from(Data.fromFile(code).getBytes());if(!t.asset||b.length!==t.asset.bytes||sha256Hex(b)!==t.asset.sha256)fail("BYTES_HASH");}
     if(expected&&(JSON.stringify(o)!==expected.owner||JSON.stringify(t)!==expected.meta))fail("SESSION_VERSION_CHANGED");
     return {owner:JSON.stringify(o),meta:JSON.stringify(t),t,code};
   }
   async function run(){
     const initial=await withAppLock(fm,id,ch,async assertLock=>{
       assertLock();const x=checkFiles(),t=x.t,code=x.code,m=importModule(code),e={component:"app",packageId:id,channel:ch,version:t.version,buildCommit:t.buildCommit,api:1,filename:code};
       if(!m||typeof m.describe!=="function"||typeof m.run!=="function"||typeof m.health!=="function")fail("MODULE");
       const nonce=Date.now()+":"+Math.random(),a=m.describe(),h=m.health({...e,nonce,dataRoot:get("data"),readOnly:true});
       if(![a,h].every(v=>v&&Object.entries(e).every(([k,x])=>v[k]===x))||h.nonce!==nonce)fail("IDENTITY");
       const healthy=h.healthy===true&&h.compatible===true;
       const recovery=id==="moneywidget"&&h.healthy===false&&h.compatible===false&&h.error==="RECOVERY_REQUIRED"&&config.runsInApp===true&&!config.runsInWidget&&args.widgetAction==null&&args.queryParameters?.samAction==null;
       if(!healthy&&!recovery)fail("DATA_HEALTH_STOP");
       checkFiles(x);assertLock();return {x,m};
     });
     // UI runs outside the cooperative lock. Each bounded transaction re-verifies the
     // same installed identity, owner, program bytes and manager journal while locked.
     // A manager update/removal invalidates an open old session; never reuse stale modules.
     const withLock=work=>withAppLock(fm,id,ch,async assertLock=>{
       const guarded=()=>{assertLock();checkFiles(initial.x,false)};assertLock();checkFiles(initial.x);const result=await work(guarded);assertLock();checkFiles(initial.x);return result;
     });
     await initial.m.run({appId:id,channel:ch,dataRoot:get("data"),config,args,withLock});
   }
   async function visibleStop(e){
     // Never expose financial state or offer a destructive reset in error UI.
     console.error(String(e));
     if(config.runsInWidget){
       const w=new ListWidget();w.addText("MoneyWidget｜安全停止");w.addText(String(e).includes("APP_BUSY_OR_INTERRUPTED")?"執行中或中斷；稍後重新開啟。請勿強制解鎖。":"未確認操作成功。請開啟 MoneyWidget 管理入口檢查；不要重設資料。");Script.setWidget(w);
     }else if(config.runsInApp){
       const a=new Alert();a.title="MoneyWidget｜安全停止";a.message=String(e).includes("APP_BUSY_OR_INTERRUPTED")?"目前有執行鎖。關閉其他執行後重試；若仍存在，請保留鎖與資料並由 SAM 檢查。不可單憑逾時解除鎖。":"未確認操作成功。請保留原資料及交易檔案，不要清除或重裝。";a.addAction("關閉");await a.presentAlert();
     }
   }
   return run().catch(async e=>{try{await visibleStop(e)}catch(uiError){console.error(String(uiError))}}).finally(()=>Script.complete());
 }).toString() +')('+JSON.stringify(id)+','+JSON.stringify(ch)+');\n';
}


module.exports={managedEntry,withAppLock,sha256Hex};


},"hash":function(module,exports,require){
"use strict";
// Extracted unchanged from C04 src/baseline.js (SHA256 implementation only).
  const SHA256_K = Object.freeze([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function rotr(value, bits) {
    return (value >>> bits) | (value << (32 - bits));
  }

  function sha256Hex(inputBytes) {
    const bytes = Array.from(inputBytes, (value) => value & 0xff);
    const bitLength = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const high = Math.floor(bitLength / 0x100000000);
    const low = bitLength >>> 0;
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((high >>> shift) & 0xff);
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((low >>> shift) & 0xff);

    const hash = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const words = new Array(64);

    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let index = 0; index < 16; index += 1) {
        const start = offset + index * 4;
        words[index] = (
          (bytes[start] << 24) |
          (bytes[start + 1] << 16) |
          (bytes[start + 2] << 8) |
          bytes[start + 3]
        ) >>> 0;
      }
      for (let index = 16; index < 64; index += 1) {
        const x = words[index - 15];
        const y = words[index - 2];
        const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
      }

      let [a, b, c, d, e, f, g, h] = hash;
      for (let index = 0; index < 64; index += 1) {
        const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const choice = (e & f) ^ (~e & g);
        const temp1 = (h + sum1 + choice + SHA256_K[index] + words[index]) >>> 0;
        const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const majority = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (sum0 + majority) >>> 0;
        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      hash[0] = (hash[0] + a) >>> 0;
      hash[1] = (hash[1] + b) >>> 0;
      hash[2] = (hash[2] + c) >>> 0;
      hash[3] = (hash[3] + d) >>> 0;
      hash[4] = (hash[4] + e) >>> 0;
      hash[5] = (hash[5] + f) >>> 0;
      hash[6] = (hash[6] + g) >>> 0;
      hash[7] = (hash[7] + h) >>> 0;
    }

    return hash.map((value) => value.toString(16).padStart(8, "0")).join("");
  }
module.exports={sha256Hex};


},"manager":function(module,exports,require){
'use strict';
const {must}=require('./source');const native=require('./native');
// Generated identity is injected only by build.py. Top level/health have no native side effects.
function manager(identity,filename,heading){const describe=()=>({...identity,filename});const matches=ctx=>ctx&&Object.entries(describe()).every(([k,v])=>ctx[k]===v);const health=ctx=>({...describe(),nonce:ctx?.nonce,healthy:!!(matches(ctx)&&ctx.readOnly===true&&typeof ctx.nonce==='string'&&ctx.nonce.length),compatible:!!(matches(ctx)&&ctx.readOnly===true&&typeof ctx.nonce==='string'&&ctx.nonce.length),readOnly:true});return {describe,health,run:async ctx=>{must(ctx&&ctx.loaderAbi===identity.loaderAbi&&ctx.channel===identity.channel&&matches(ctx.identity)&&typeof ctx.assertCurrent==='function'&&typeof ctx.withCurrent==='function'&&ctx.self&&['readState','adopt','confirm','cleanup'].every(k=>typeof ctx.self[k]==='function')&&typeof ctx.sessionToken==='string','MANAGER_CONTEXT');return native.run(ctx,heading)}}}
module.exports={manager};


},"native":function(module,exports,require){
'use strict';
const {must,finalOK}=require('./source');const {appEngine}=require('./app-engine');const {controller}=require('./controller');const {page}=require('./page');
function native(ctx){const fm=FileManager.local(),cloud=FileManager.iCloud(),entryFM=ctx.entry.storage==='icloud'?cloud:fm,doc=fm.documentsDirectory(),entryDoc=entryFM.documentsDirectory(),entryPaths=['MoneyWidget.js','MoneyWidget-Test.js'].map(n=>entryFM.joinPath(entryDoc,n));must(ctx.entry.path===entryFM.joinPath(entryDoc,'SAM.js'),'ENTRY_UNKNOWN');const root=fm.joinPath(doc,'SAM-R2');const inside=x=>{must(typeof x==='string'&&!x.split('/').some(s=>s==='.'||s==='..'),'PATH');if(entryPaths.includes(x)){must(x===entryPaths[ctx.channel==='test'?1:0],'APP_CHANNEL_WRITE_BOUNDARY');return x;}if(x===root||x===fm.joinPath(root,'l3-owner.json'))return x;const tail=x.startsWith(root+'/')?x.slice(root.length+1):null;const key='SAM-R2-lock-'+ctx.channel+'-moneywidget';if(x===fm.joinPath(doc,key+'.json')||x.startsWith(fm.joinPath(doc,key+'-'))&&x.endsWith('.tmp')&&/^[-a-zA-Z0-9]+\.tmp$/.test(x.slice(doc.length+1)))return x;must(tail!==null,'APP_WRITE_BOUNDARY');const a=tail.split('/');must(a[0]===ctx.channel&&(a.length===1||a[1]==='apps'&&(a.length===2||a[2]==='moneywidget'&&(a.length===3||a.length===4&&['owner.json','program.js','installed.json','data','pending.json','candidate.js','l3-prior.js','l3-prior.json'].includes(a[3])))),'APP_WRITE_BOUNDARY');return x};const storage=x=>entryPaths.includes(x)?entryFM:fm;
 const p={documents:doc,join:(a,b)=>fm.joinPath(a,b),entryPath:c=>entryPaths[c==='test'?1:0],otherEntryExists:()=>{const other=entryFM===fm?cloud:fm;return other.fileExists(other.joinPath(other.documentsDirectory(),ctx.channel==='test'?'MoneyWidget-Test.js':'MoneyWidget.js'))},exists:x=>storage(x).fileExists(x),isDir:x=>storage(x).isDirectory(x),list:x=>fm.listContents(x),read:x=>Array.from(storage(x).read(x).getBytes()),encode:s=>Array.from(Data.fromString(s).getBytes()),decode:b=>Data.fromBytes(b).toRawString('UTF-8'),nonce:()=>UUID.string().replace(/-/g,'').toLowerCase(),mkdir:x=>fm.createDirectory(inside(x),false),write:(x,b)=>{inside(x);must(!x.endsWith('/data'),'DATA_WRITE_FORBIDDEN');storage(x).write(x,Data.fromBytes(b))},copy:(a,b)=>{inside(a);inside(b);must(!b.endsWith('/data'),'DATA_WRITE_FORBIDDEN');fm.copy(a,b)},remove:x=>{inside(x);must(!x.endsWith('/data')&&!storage(x).isDirectory(x),'DATA_REMOVE_FORBIDDEN');storage(x).remove(x)},evaluate:(b,filename)=>{const m={filename,exports:{}};new Function('module','exports',p.decode(b))(m,m.exports);return m.exports},load:x=>importModule(inside(x)),schedule:(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()},request:async(u,a)=>{const r=new Request(u);r.headers={Accept:a,'User-Agent':'SAM-SELF-manager'};r.allowInsecureRequest=false;r.timeoutInterval=20;r.onRedirect=v=>finalOK(u,v.url,a)?v:null;const d=await r.load();return {status:r.response.statusCode,url:r.response.url,bytes:Array.from(d.getBytes())}},approve:(plan,op)=>op.approval(plan)};return p}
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


},"page":function(module,exports,require){
'use strict';
// All displayed data comes from local host. No network, navigation, arbitrary bridge or inline HTML injection.
function page(heading){return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline'"><style>:root{color-scheme:light dark;background:#f6f7f9;color:#18202b}@media(prefers-color-scheme:dark){:root{background:#161a21;color:#f5f6f8}}body{font:16px -apple-system,system-ui,sans-serif;margin:22px;max-width:660px;margin-inline:auto;padding:0 14px}h1{font-size:27px;margin:18px 0 3px}section{border:1px solid #8885;border-radius:16px;padding:16px;margin:16px 0}button{font:inherit;padding:11px 13px;min-height:44px;border-radius:12px;border:1px solid #8888;background:transparent;color:inherit;margin:4px;cursor:pointer}button:disabled{opacity:.45}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px monospace}#version,#appState{opacity:.8}#actions{display:flex;flex-wrap:wrap}</style></head><body><h1>${heading}</h1><p id="version">讀取本機…</p><section><h2>MoneyWidget</h2><p id="appState">尚未確認</p></section><section><h2>管理與更新</h2><p role="status" id="message">讀取本機</p><p role="status" id="maintenance" hidden></p><pre id="plan"></pre><div id="actions"></div></section><script>
window.addEventListener('error',()=>{document.getElementById('message').textContent='頁面初始化失敗；請關閉 SAM 後重新開啟。'});let model=null,pending=null,blocked=false;const labels={INSTALL:'安裝 MoneyWidget',UPDATE:'更新 MoneyWidget',REMOVE:'移除（保留資料）',SAM_UPDATE:'檢查 SAM 更新',REFRESH:'重新讀取',EXIT:'結束',CONFIRM:'確認操作',CANCEL:'取消',GUI_PROBE:'GUI 橋接測試'};const $=id=>document.getElementById(id);window.takeEvent=()=>{const e=pending;pending=null;return e};window.render=m=>{model=m;blocked=false;$('version').textContent='SAM '+m.manager.version+' · '+m.manager.channel;$('appState').textContent=m.app.status+(m.app.version?' '+m.app.version:'')+(m.app.error?' · '+m.app.error:'');$('message').textContent=m.message;$('maintenance').textContent=m.maintenance||'';$('maintenance').hidden=!m.maintenance;$('plan').textContent=m.plan?JSON.stringify(m.plan,null,2):'';if(m.manager.channel==='test'&&!$('guiLab')){const lab=document.createElement('details');lab.id='guiLab';lab.innerHTML='<summary>GUI 能力測試區（合成資料）</summary><p id="labStatic">靜態文字 / ABC 123 ✓</p><label>輸入測試 <input id="labInput" maxlength="30" value="ABC"></label><p id="labEcho">ABC</p><label>選單 <select id="labSelect"><option>甲</option><option>乙</option></select></label><label><input type="checkbox" id="labCheck"> 勾選測試</label><p>動態計數 <output id="labCount">0</output></p><button id="labIncrement" type="button">增加測試數值</button><button id="labAsync" type="button">非同步測試</button><progress id="labProgress" max="3" value="0"></progress><p id="labStatus" role="status">待測</p><div style="height:80px;overflow:auto;border:1px solid #888"><p>捲動起點</p><div style="height:100px"></div><p id="labEnd">捲動終點</p></div><p id="labAck">主機回應 0</p><p>請使用管理區 GUI 橋接測試；關閉重開後確認計數歸零。</p>';document.body.append(lab);$('labInput').oninput=()=>{$('labEcho').textContent=$('labInput').value};$('labIncrement').onclick=()=>{$('labCount').textContent=String(Number($('labCount').textContent)+1)};$('labAsync').onclick=()=>{const btn=$('labAsync');btn.disabled=true;let n=0;$('labProgress').value=0;$('labStatus').textContent='執行中';const tick=()=>{n++;$('labProgress').value=n;if(n<3)setTimeout(tick,300);else{$('labStatus').textContent='完成';btn.disabled=false}};setTimeout(tick,300)}}if($('guiLab')){$('labAck').textContent='主機回應 '+(m.labAck||0)}const b=$('actions');b.replaceChildren();for(const action of m.actions){const el=document.createElement('button');el.textContent=labels[action];el.dataset.action=action;el.onclick=()=>{if(blocked||!model.actions.includes(action))return;blocked=true;pending={session:model.session,nonce:model.nonce,sequence:model.sequence,action};b.querySelectorAll('button').forEach(x=>x.disabled=true)};b.append(el)}return $('version').textContent.startsWith('SAM ')&&$('message').textContent.length>0};
</script></body></html>`}
module.exports={page};


},"self-engine":function(module,exports,require){
'use strict';
const {must,eq,compare}=require('./source');
const {source,validate,exact}=require('./self-source');
const clone=x=>JSON.parse(JSON.stringify(x));
// Host owns the storage, markers, session revocation, and exclusive writes.
// Manager holds no writable path to the Manager or App roots in this module.
function selfEngine(p,ctx){
 const host=ctx.self;let busy=false,uncertain=false;
 must(host&&['readState','adopt','confirm','cleanup'].every(k=>typeof host[k]==='function')&&typeof ctx.sessionToken==='string'&&ctx.sessionToken.length>0,'SELF_CONTEXT');
 const sameIdentity=r=>r&&r.target&&r.target.version===ctx.identity.version&&r.target.buildCommit===ctx.identity.buildCommit&&r.target.channel===ctx.channel&&r.target.loaderAbi===ctx.loaderAbi&&typeof r.program==='string'&&typeof ctx.identity.filename==='string'&&ctx.identity.filename.endsWith('/'+r.program);
 const state=()=>{const s=clone(host.readState());must(s&&s.confirmed&&Object.prototype.hasOwnProperty.call(s,'pending')&&Object.prototype.hasOwnProperty.call(s,'cleanup'),'SELF_STATE');validate(s.confirmed.target,ctx.channel);if(s.pending)validate(s.pending.target,ctx.channel);if(s.cleanup)validate(s.cleanup.target,ctx.channel);must(sameIdentity(s.pending||s.confirmed),'SELF_SESSION');return s};
 const sync=r=>{must(r&&typeof r.then!=='function','SELF_SYNC_REQUIRED');return r};
 function ready(){ctx.assertCurrent();let s=state();if(s.pending){must(sameIdentity(s.pending),'SELF_PENDING_SESSION');const r=sync(host.confirm(s,ctx.sessionToken));must(r.status==='CONFIRMED','SELF_CONFIRM_UNKNOWN');const old=s;s=state();must(!s.pending&&eq(s.confirmed,old.pending)&&eq(s.cleanup,old.confirmed)&&sameIdentity(s.confirmed),'SELF_CONFIRM_READBACK')}
  if(s.cleanup){try{const r=sync(host.cleanup(s,ctx.sessionToken));must(r.status==='CLEANED','SELF_CLEANUP_PENDING');const n=state();must(!n.cleanup&&eq(n.confirmed,s.confirmed),'SELF_CLEANUP_READBACK')}catch(e){const n=state();must(!n.pending&&eq(n.confirmed,s.confirmed)&&(n.cleanup===null||eq(n.cleanup,s.cleanup)),'SELF_CLEANUP_UNKNOWN');return n.cleanup?{warning:'新版可用；舊版清理待重試。'}:{}}}return {};
 }
 async function perform(op){must(!busy&&!uncertain,'SELF_BUSY_OR_UNKNOWN');busy=true;try{op.check();ctx.assertCurrent();const old=state();must(!old.pending&&!old.cleanup,'SELF_TRANSACTION_PENDING');const token=p.nonce();must(typeof token==='string'&&token.length>0,'SELF_OPERATION_TOKEN');
 const target=await op.network(check=>source(p,ctx.channel,check).discover(old.confirmed.target));op.check();if(!target)return {status:'UNCHANGED'};must(compare(target.version,old.confirmed.target.version)>0,'SELF_VERSION');
 if(!await op.approval({kind:'SAM_UPDATE',baseline:old,target}))return {status:'CANCELLED'};op.check();ctx.assertCurrent();must(eq(state(),old),'SELF_BASELINE_CHANGED');
 const bytes=await op.network(check=>source(p,ctx.channel,check,async stage=>{check();await op.report(stage);check()}).verify(target));op.check();exact(bytes,target.asset);await op.beforeCommit();op.check();ctx.assertCurrent();must(eq(state(),old),'SELF_BASELINE_CHANGED');
 uncertain=true;const result=sync(host.adopt(old,target,bytes,token));must(result.status==='PENDING','SELF_COMMIT_UNKNOWN');uncertain=false;return {status:'PENDING',version:target.version};
 }finally{busy=false}}
 return {perform,ready,commitUncertain:()=>uncertain};
}
module.exports={selfEngine};

},"self-source":function(module,exports,require){
'use strict';
const {sha256Hex}=require('./hash');
const REPO='s10459020/SAM', ID=1483096369, API='https://api.github.com', ROOT=API+'/repos/'+REPO;
const ABI='sam-loader/v2', MANIFEST='sam-manager-l3-release/v2', MAX=1048576;
const {must,eq,canon,compare,finalOK,channel,hex,ver}=require('./source');
const pos=n=>Number.isSafeInteger(n)&&n>0;
const stem=c=>'sam-manager-l3-v2-'+c;
const apiAsset=id=>ROOT+'/releases/assets/'+id;
function assetRecord(x,name,max){must(x&&pos(x.id)&&x.name===name&&pos(x.bytes)&&x.bytes<=max&&hex(x.sha256,64),'ASSET');must(eq(x,{id:x.id,name,bytes:x.bytes,sha256:x.sha256}),'ASSET_SHAPE');return x}
function validate(t,c){must(channel(c)&&t&&t.component==='manager'&&t.packageId==='sam'&&t.channel===c&&t.repository===REPO&&t.repositoryId===ID&&t.loaderAbi===ABI&&ver(t.version)&&hex(t.buildCommit,40)&&t.tag===stem(c)+'-v'+t.version&&pos(t.releaseId),'TARGET_ID');assetRecord(t.asset,stem(c)+'.js',MAX);assetRecord(t.manifest,stem(c)+'.manifest.json',8192);must(t.asset.id!==t.manifest.id,'ASSET_ID');must(eq(t,{component:'manager',packageId:'sam',channel:c,repository:REPO,repositoryId:ID,loaderAbi:ABI,version:t.version,buildCommit:t.buildCommit,tag:t.tag,releaseId:t.releaseId,asset:t.asset,manifest:t.manifest}),'TARGET_SHAPE');return t}
function exact(b,a){must(Array.isArray(b)&&b.length===a.bytes&&b.every(x=>Number.isInteger(x)&&x>=0&&x<=255)&&sha256Hex(b)===a.sha256,'HASH');return b}
function source(p,c,check,report=async()=>{}){must(channel(c),'CHANNEL');
 async function req(u,accept,max){check();const r=await p.request(u,accept);check();must(r&&r.status===200&&finalOK(u,r.url,accept)&&Array.isArray(r.bytes)&&r.bytes.length<=max,'HTTP');return r.bytes}
 const get=async(u,max=MAX)=>JSON.parse(p.decode(await req(u,'application/vnd.github+json',max)));
 function asset(r,name,max){const a=r.assets.filter(x=>x.name===name);must(a.length===1,'ASSET_UNIQUE');const v=a[0];must(v.state==='uploaded'&&v.url===apiAsset(v.id)&&typeof v.digest==='string'&&v.digest.startsWith('sha256:'),'ASSET');return assetRecord({id:v.id,name,bytes:v.size,sha256:v.digest.slice(7)},name,max)}
 function target(r){must(r&&pos(r.id)&&r.draft===false&&r.prerelease===(c==='test')&&typeof r.published_at==='string'&&r.published_at.length&&Array.isArray(r.assets)&&typeof r.tag_name==='string'&&r.tag_name.startsWith(stem(c)+'-v'),'RELEASE');return validate({component:'manager',packageId:'sam',channel:c,repository:REPO,repositoryId:ID,loaderAbi:ABI,version:r.tag_name.slice((stem(c)+'-v').length),buildCommit:r.target_commitish,tag:r.tag_name,releaseId:r.id,asset:asset(r,stem(c)+'.js',MAX),manifest:asset(r,stem(c)+'.manifest.json',8192)},c)}
 async function verify(t){validate(t,c);await report('SOURCE');check();const [repo,release,ref]=await Promise.all([get(API+'/repositories/'+ID),get(ROOT+'/releases/'+t.releaseId),get(ROOT+'/git/ref/tags/'+t.tag,8192)]);must(repo.id===ID&&repo.full_name===REPO&&repo.private===false,'REPO');must(eq(target(release),t),'TARGET_DRIFT');must(ref.ref==='refs/tags/'+t.tag&&ref.object?.type==='commit'&&ref.object.sha===t.buildCommit,'TAG_REF');await report('MANIFEST');check();const m=JSON.parse(p.decode(exact(await req(apiAsset(t.manifest.id),'application/octet-stream',8192),t.manifest)));must(eq(m,{schema:MANIFEST,component:'manager',packageId:'sam',channel:c,version:t.version,buildCommit:t.buildCommit,releaseTag:t.tag,loaderAbi:ABI,platform:'scriptable-ios',asset:{name:t.asset.name,bytes:t.asset.bytes,sha256:t.asset.sha256}}),'MANIFEST');await report('DOWNLOAD');check();const bytes=await req(apiAsset(t.asset.id),'application/octet-stream',MAX);await report('HASH');check();return exact(bytes,t.asset)}
 async function discover(current){const repo=await get(API+'/repositories/'+ID);must(repo.id===ID&&repo.full_name===REPO&&repo.private===false,'REPO');let done=false,rs=[];for(let page=1;page<=10;page++){const a=await get(ROOT+'/releases?per_page=30&page='+page);must(Array.isArray(a)&&a.length<=30,'LIST');for(const r of a)if(r.draft===false&&r.prerelease===(c==='test')&&typeof r.tag_name==='string'&&r.tag_name.startsWith(stem(c)+'-v'))rs.push(target(r));if(a.length<30){done=true;break}}must(done,'LATEST_NOT_PROVEN');rs.sort((a,b)=>compare(b.version,a.version));if(!rs.length){must(!current,'NO_COMPATIBLE_RELEASE');return null;}must(new Set(rs.map(x=>x.version)).size===rs.length,'DUPLICATE_VERSION');const t=rs[0];if(current){const cmp=compare(t.version,current.version);must(cmp>=0,'DOWNGRADE');if(cmp===0){must(eq(t,current),'SAME_VERSION_DRIFT');return null}}return t}
 return {discover,verify}
}
module.exports={source,validate,exact,eq,canon,must,compare,finalOK,ABI,MANIFEST,ID,REPO,ROOT,stem,channel,hex,ver};


},"source":function(module,exports,require){
'use strict';
const must=(v,m)=>{if(!v)throw Error(m)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const ver=s=>typeof s==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s)&&s.length<=50&&s.split('.').every(x=>Number.isSafeInteger(+x));
const channel=c=>c==='official'||c==='test';
const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
const eq=(a,b)=>canon(a)===canon(b);
function compare(a,b){must(ver(a)&&ver(b),'VERSION');for(let i=0;i<3;i++){const x=+a.split('.')[i],y=+b.split('.')[i];if(x!==y)return x>y?1:-1}return 0}
const assetRedirect=u=>typeof u==='string'&&/^https:\/\/(release-assets\.githubusercontent\.com|objects\.githubusercontent\.com)\/[A-Za-z0-9%_./~?=&+,:@!-]+$/.test(u);
const finalOK=(initial,u,accept)=>u===initial||(accept==='application/octet-stream'&&assetRedirect(u));
module.exports={must,eq,canon,compare,finalOK,channel,hex,ver};


}};const cache={};function req(id){id=id.replace(/^\.\//, "");if(cache[id])return cache[id].exports;if(!modules[id])throw Error("MODULE_NOT_FOUND");const m={exports:{},filename:outer.filename};cache[id]=m;modules[id](m,m.exports,req);return m.exports;}
outer.exports=req("manager").manager({"component": "manager", "packageId": "sam", "channel": "official", "version": "0.0.1", "buildCommit": "4444444444444444444444444444444444444444", "loaderAbi": "sam-loader/v2"},outer.filename,"SAM 管理中心");
})(module);
