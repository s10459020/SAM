"use strict";
await (function(outer){const modules={"hash":function(module,exports,require){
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


},"loader":function(module,exports,require){

'use strict';
const {sha256Hex}=require('./hash');
const {transition}=require('./transition');const {retirementR2}=require('./r2-retirement');
const {source,validate,exact,eq,canon,must,ABI,channel,hex}=require('./self-source');
// L04: isolated Loader writes never touch legacy App/Manager roots.
const RESPONSE_MS=4000;
const NS='SAM-L3-loader-v2',LOCK=NS+'-lock.json',TMP=NS+'-lock-',MARK='sam-loader-confirmed/v2';
const safeName=n=>typeof n==='string'&&/^manager-(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-[a-f0-9]{64}-[a-f0-9]{32}\.js$/.test(n)&&n.length<190;
const deepFreeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(deepFreeze);Object.freeze(o)}return o};
const copy=o=>JSON.parse(JSON.stringify(o));
function createLoader(p,c){must(channel(c),'CHANNEL');const root=p.join(p.documents,NS),dir=p.join(root,c),at=n=>p.join(dir,n),lock=p.join(p.documents,LOCK),marker=at('current.json');let busy=false;const retirement=transition(p,c),r2=retirementR2(p,c);
 function list(d){if(!p.exists(d))return [];must(p.isDir(d),'UNKNOWN_DIRECTORY');return p.list(d)}
 function legacy(){const names=list(p.documents);return {managerPresent:names.includes('SAM-R2-manager'),managerLock:names.some(n=>n==='SAM-R2-lock-global-sam-manager.json'||/^SAM-R2-lock-global-sam-manager-.*\.tmp$/.test(n)),appRootPresent:names.includes('SAM-R2'),appLockPresent:names.some(n=>/^SAM-R2-lock-(official|test)-/.test(n))}}
 function guardLegacy(){must(!p.otherSamEntryExists?.(),'SAM_ENTRY_COLLISION');r2.assertSafe();if(p.exists(p.join(p.documents,'SAM-L3-loader-v1'))){try{retirement.assertRetired()}catch(e){throw Error('V1_APP_WRITER_UNPROVEN '+String(e.message))}}must(!list(p.documents).some(n=>n==='SAM-L3-loader-v1-lock.json'||/^SAM-L3-loader-v1-lock-.*\.tmp$/.test(n)),'V1_WRITER_UNPROVEN')}
 function guardEntry(){must(p.entryValid(),'ENTRY_DRIFT')}
 function lockNames(){return list(p.documents).filter(n=>n===LOCK||(n.startsWith(TMP)&&n.endsWith('.tmp')))}
 function locked(fn){guardEntry();must(lockNames().length===0,'BUSY_OR_INTERRUPTED');const token=p.nonce();must(hex(token,32),'NONCE');const tmp=p.join(p.documents,TMP+token+'.tmp');const mine=q=>p.exists(q)&&!p.isDir(q)&&p.readText(q)===token;const assert=()=>{must(mine(lock),'LOCK_LOST');guardEntry()};must(!p.exists(tmp),'TOKEN_COLLISION');try{p.writeText(tmp,token);must(mine(tmp),'LOCK_TEMP');p.copy(tmp,lock);assert();p.remove(tmp);const r=fn(assert);must(!r||typeof r.then!=='function','SYNC_COMMIT_ONLY');assert();return r}finally{ // Only exact owned tokens; torn/foreign tokens remain unknown.
   try{if(mine(tmp))p.remove(tmp)}finally{if(mine(lock))p.remove(lock)}
 }}
 function checkRoot(){must(list(root).every(n=>channel(n)&&p.isDir(p.join(root,n))),'UNKNOWN_ROOT')}
 function files(){checkRoot();const names=list(dir);must(names.every(n=>(n==='current.json'||safeName(n))&&!p.isDir(at(n))),'UNKNOWN_FILE');return names.sort()}
 function checkRecord(r,allowMissing=false){must(r&&eq(r,{target:r.target,program:r.program})&&safeName(r.program),'UNKNOWN_RECORD');validate(r.target,c);const base='manager-'+r.target.version+'-'+r.target.asset.sha256+'-';must(r.program.startsWith(base)&&hex(r.program.slice(base.length,-3),32),'RECORD_NAME');if(p.exists(at(r.program)))exact(p.read(at(r.program)),r.target.asset);else must(allowMissing,'PROGRAM_MISSING');return r}
 const owner={path:p.entry.path,storage:p.entry.storage,channel:c};
 function snapshot(extra=null){const names=files();if(!names.includes('current.json')){must(eq(names,extra?[extra]:[]),'UNKNOWN_INITIAL_STATE');return {owner,epoch:0,confirmed:null,pending:null,cleanup:null}}const raw=p.readText(marker);let r;try{r=JSON.parse(raw)}catch(e){throw Error('UNKNOWN_MARKER')};const {schema,owner:o,epoch,confirmed,pending,cleanup,checksum}=r;const body={schema,owner:o,epoch,confirmed,pending,cleanup};must(schema===MARK&&eq(o,owner)&&Number.isSafeInteger(epoch)&&epoch>0&&eq(r,{...body,checksum})&&raw===canon(r)&&checksum===sha256Hex(p.encode(canon(body))),'UNKNOWN_MARKER');checkRecord(confirmed);must(!(pending&&cleanup),'MULTIPLE_TRANSITIONS');if(pending){checkRecord(pending);must(require('./source').compare(pending.target.version,confirmed.target.version)>0,'PENDING_VERSION')}if(cleanup){checkRecord(cleanup,true);must(require('./source').compare(confirmed.target.version,cleanup.target.version)!==0,'CLEANUP_VERSION')}const known=['current.json',confirmed.program,...(pending?[pending.program]:[]),...(cleanup&&p.exists(at(cleanup.program))?[cleanup.program]:[]),...(extra?[extra]:[])].sort();must(eq(names,known),'UNKNOWN_ORPHAN');return {owner:o,epoch,confirmed,pending,cleanup}}
 function writeState(s){const body={schema:MARK,...s};p.writeText(marker,canon({...body,checksum:sha256Hex(p.encode(canon(body)))}));must(eq(snapshot(),s),'STATE_READBACK')}
 function identity(r){return {component:'manager',packageId:'sam',channel:c,version:r.target.version,buildCommit:r.target.buildCommit,loaderAbi:ABI,filename:at(r.program)}}
 function checkModule(r){checkRecord(r);const m=p.load(at(r.program)),id=identity(r),nonce=p.nonce();must(m&&typeof m.describe==='function'&&typeof m.health==='function'&&typeof m.run==='function','MANAGER_INTERFACE');const desc=m.describe(),h=m.health(deepFreeze({...id,nonce,readOnly:true}));must([desc,h].every(x=>x&&Object.entries(id).every(([k,v])=>x[k]===v))&&h.nonce===nonce&&h.healthy===true&&h.compatible===true&&h.readOnly===true,'MANAGER_HEALTH');checkRecord(r);return m}
 function ensure(d){if(!p.exists(d))p.mkdir(d);must(p.isDir(d),'UNKNOWN_DIRECTORY')}
 function guardV1(){must(!list(p.documents).some(n=>n==='SAM-L3-loader-v1-lock.json'||/^SAM-L3-loader-v1-lock-.*\.tmp$/.test(n)),'V1_WRITER_UNPROVEN')}
 function select(s){return s.pending||s.confirmed}
 function put(old,t,b,assert,initial){validate(t,c);exact(b,t.asset);must(eq(snapshot(),old),'BASELINE_CHANGED');must(initial?!old.confirmed:old.confirmed&&!old.pending&&!old.cleanup&&require('./source').compare(t.version,old.confirmed.target.version)>0,'VERSION_OR_TRANSITION');ensure(root);ensure(dir);const nonce=p.nonce();must(hex(nonce,32),'NONCE');const program='manager-'+t.version+'-'+t.asset.sha256+'-'+nonce+'.js',path=at(program);must(!p.exists(path),'FILE_COLLISION');let attempted=false;try{assert();p.write(path,b);const record={target:t,program};checkModule(record);assert();must(eq(snapshot(program),old),'BASELINE_CHANGED');const next={...old,epoch:old.epoch+1,confirmed:initial?record:old.confirmed,pending:initial?null:record};attempted=true;writeState(next);assert();return next}catch(e){if(!attempted&&p.exists(path)){assert();/* unique owned filename; preserve if bytes uncertain */if(eq(p.read(path),b))p.remove(path)}throw e}}
 function deadline(work){let alive=true,stop;const until=Date.now()+RESPONSE_MS;const check=()=>{must(alive&&Date.now()<until,'NETWORK_TIMEOUT')};return Promise.race([Promise.resolve().then(()=>work(check)).then(r=>{check();return r}),new Promise((_,rej)=>{stop=p.schedule(RESPONSE_MS,()=>{alive=false;rej(Error('NETWORK_TIMEOUT'))})})]).finally(()=>{alive=false;stop?.()})}
 async function seed(old){guardEntry();guardV1();const t=await deadline(check=>source(p,c,check).discover(null));if(!t)return {status:'NO_RELEASE'};if(!await p.approve(deepFreeze(copy(t)),null))return {status:'CANCELLED'};const b=await deadline(check=>source(p,c,check).verify(t));locked(assert=>{guardV1();put(old,t,b,assert,true)});return {status:'INSTALLED'}}
 async function launch(){must(!busy,'REENTRY');busy=true;try{guardEntry();guardV1();must(lockNames().length===0,'BUSY_OR_INTERRUPTED');let s=snapshot();if(!s.confirmed){const result=await seed(s);if(result.status!=='INSTALLED')return result;s=snapshot()}
 // Known R4 test retirement is explicitly approved, never inferred from restart.
 if(!s.pending){if(typeof p.approveR2Retirement==='function'){try{await r2.prepare()}catch(e){if(typeof p.logTransition==='function')p.logTransition(String(e.message))}}if(typeof p.approveV1Retirement==='function'){try{await retirement.prepare()}catch(e){if(typeof p.logTransition==='function')p.logTransition(String(e.message))}}guardV1();must(lockNames().length===0&&eq(snapshot(),s),'BASELINE_CHANGED')}
 // A host handoff can launch a pending version only after the previous run returned.
 for(;;){const r=select(s),m=checkModule(r);let live=true,adopted=false,sessionEpoch=s.epoch;const sessionToken=p.nonce();must(hex(sessionToken,32),'NONCE');
 const current=()=>{guardEntry();guardV1();const now=snapshot();must(live&&now.epoch===sessionEpoch&&eq(select(now),r),'STALE_SESSION');return now};
 const assertCurrent=()=>{must(lockNames().length===0,'BUSY_OR_INTERRUPTED');current();return true};
 const transaction=(expected,fn)=>locked(assert=>{const old=current();must(eq(old,expected),'BASELINE_CHANGED');assert();return fn(old,assert)});
 const withCurrent=fn=>{must(typeof fn==='function'&&fn.constructor?.name!=='AsyncFunction','SYNC_COMMIT_ONLY');guardLegacy();return locked(assert=>{const old=current();must(!old.pending,'PENDING_APP_WRITE');guardLegacy();assert();const result=fn();must(!result||typeof result.then!=='function','SYNC_COMMIT_ONLY');guardLegacy();current();return result})};
 const self={readState:()=>{assertCurrent();return deepFreeze(copy(current()))},adopt:(expected,t,b,op)=>{must(hex(op,32),'OPERATION_TOKEN');return transaction(expected,(old,assert)=>{put(old,t,b,assert,false);live=false;adopted=true;return {status:'PENDING'}})},confirm:(expected,token)=>{must(token===sessionToken,'SESSION_TOKEN');return transaction(expected,(old,assert)=>{must(old.pending&&eq(old.pending,r),'NOT_PENDING');assert();writeState({...old,epoch:old.epoch+1,confirmed:r,pending:null,cleanup:old.confirmed});sessionEpoch=old.epoch+1;return {status:'CONFIRMED'}})},cleanup:(expected,token)=>{must(token===sessionToken,'SESSION_TOKEN');return transaction(expected,(old,assert)=>{must(!old.pending&&old.cleanup&&old.cleanup.program!==r.program,'CLEANUP_STATE');const path=at(old.cleanup.program);assert();if(p.exists(path)){checkRecord(old.cleanup);p.remove(path)}assert();must(!p.exists(path),'CLEANUP_FAILED');writeState({...old,epoch:old.epoch+1,cleanup:null});sessionEpoch=old.epoch+1;return {status:'CLEANED'}})}};
 let result;try{result=await m.run(deepFreeze({loaderAbi:ABI,channel:c,identity:identity(r),entry:{...p.entry},legacy:legacy(),sessionToken,assertCurrent,withCurrent,assertAppWrite:()=>{assertCurrent();guardLegacy();return true},assertLegacyRetired:()=>{guardEntry();r2.assertSafe();return true},self,...(typeof p.presentation==='function'?{presentation:()=>{assertCurrent();return p.presentation()}}:{})}))}finally{live=false}must(result&&eq(result,{status:result.status})&&['EXIT','HANDOFF'].includes(result.status),'RUN_RESULT');if(result.status==='EXIT'){const end=snapshot();return {status:end.pending?'PENDING_UNCONFIRMED':'EXIT',version:r.target.version}};must(adopted,'UNAUTHORIZED_HANDOFF');must(lockNames().length===0,'BUSY_OR_INTERRUPTED');s=snapshot();must(s.pending&&!eq(s.pending,r),'HANDOFF_STATE');}
 // Each handoff is a distinct, strictly newer, explicitly triggered Manager transaction.
 // The host never initiates a remote update or repeats a version.
 }finally{busy=false}}
 // Explicit local recovery only for an exact, valid, unconfirmed candidate. No network or unknown repair.
 async function recover(){must(!busy,'REENTRY');busy=true;try{guardEntry();guardV1();must(lockNames().length===0,'BUSY_OR_INTERRUPTED');const old=snapshot();must(old.pending&&!old.cleanup,'NO_PENDING_RECOVERY');checkModule(old.confirmed);if(!await p.approveRecovery(deepFreeze(copy(old))))return {status:'CANCELLED'};locked(assert=>{guardV1();must(eq(snapshot(),old),'BASELINE_CHANGED');checkModule(old.confirmed);assert();writeState({...old,epoch:old.epoch+1,pending:null,cleanup:old.pending});assert()});return {status:'RECOVERED',version:old.confirmed.target.version}}finally{busy=false}}
 return {launch,recover,inspect:snapshot}
}
module.exports={createLoader,NS,LOCK,TMP};

},"native":function(module,exports,require){
'use strict';
const {createLoader}=require('./loader');const {sha256Hex}=require('./hash');const {must,finalOK}=require('./source');
// The host owns only a presentation lease, never the Manager HTML or events.
// A new session may reuse the same visible WebView after the prior lease ends.
function presentationHost(){let surface=null,leased=false;return ()=>{must(!leased,'PRESENTATION_BUSY');if(!surface||surface.closed)surface={view:new WebView(),closed:false,done:null};const owned=surface;leased=true;let live=true;return {view:owned.view,presented:!!owned.done,present:()=>{must(live,'PRESENTATION_RELEASED');if(!owned.done){owned.done=Promise.resolve().then(()=>owned.view.present(false)).then(v=>{owned.closed=true;return v},e=>{owned.closed=true;throw e})}return owned.done},release:()=>{if(live){live=false;leased=false}}}}}
function native(entry){const fm=FileManager.local(),cloud=FileManager.iCloud(),matches=[[fm,'local'],[cloud,'icloud']].filter(([f])=>entry===f.joinPath(f.documentsDirectory(),'SAM.js'));must(matches.length===1,'ENTRY_UNKNOWN');const [ef,storage]=matches[0];must(ef.fileExists(entry),'ENTRY_MISSING');const fingerprint=sha256Hex(Array.from(ef.read(entry).getBytes()));
 const other=ef===fm?cloud:fm;const p={otherSamEntryExists:()=>other.fileExists(other.joinPath(other.documentsDirectory(),'SAM.js')),logTransition:e=>{const msg='SAM transition (App writes may be blocked): '+e;if(/^(R2_|V1_)[A-Z0-9_]+$/.test(e))console.log(msg);else console.error(msg)},approveR2Retirement:async info=>{const a=new Alert();a.title='一次性停用歷史 R2 Manager';a.message='已辨識舊測試 Manager '+info.active+'。確認所有舊 SAM 已結束，永久阻止已知舊入口重新取得全域鎖；保留舊程式、交易紀錄及全部 App 資料。未知鎖不處理。';a.addAction('確認停用');a.addCancelAction('保留（App 暫不可寫）');return await a.presentAlert()===0},approveR2UuidRetirement:async info=>{const a=new Alert();a.title='確認歷史 R2 退役';a.message='已核對舊測試 Manager '+info.active+' 的程式與終止交易。只有在最後一次舊 SAM 執行之後已完整重啟 iPhone、且未再次啟動任何舊 SAM 時才可確認。系統無法自行查證舊程序存活。保留原 UUID、歷史程式與所有 App 資料；另存退役證明。';a.addAction('確認已重啟且未再執行舊版');a.addCancelAction('保留安全停止');return await a.presentAlert()===0},approveV1Retirement:async info=>{const a=new Alert();a.title='一次性停用舊版 SAM';a.message='舊測試 Manager '+info.active+' 已核對。請先確認已結束所有舊 SAM 執行。停用已知舊 R4 啟動路徑，保留舊程式與全部 App 資料；不再用舊 Loader。未知狀態不處理。';a.addAction('確認停用');a.addCancelAction('保留舊版（App 暫不可寫）');return await a.presentAlert()===0},presentation:presentationHost(),documents:fm.documentsDirectory(),entry:{path:entry,storage},entryValid:()=>ef.fileExists(entry)&&sha256Hex(Array.from(ef.read(entry).getBytes()))===fingerprint,
 join:(a,b)=>fm.joinPath(a,b),exists:x=>fm.fileExists(x),isDir:x=>fm.isDirectory(x),list:x=>fm.listContents(x),mkdir:x=>fm.createDirectory(x,false),read:x=>Array.from(fm.read(x).getBytes()),readText:x=>fm.readString(x),write:(x,b)=>fm.write(x,Data.fromBytes(b)),writeText:(x,s)=>fm.writeString(x,s),copy:(a,b)=>fm.copy(a,b),remove:x=>fm.remove(x),encode:s=>Array.from(Data.fromString(s).getBytes()),decode:b=>Data.fromBytes(b).toRawString('UTF-8'),load:x=>importModule(x),nonce:()=>UUID.string().replace(/-/g,'').toLowerCase(),schedule:(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()},
 request:async(u,accept)=>{const r=new Request(u);r.headers={'Accept':accept,'User-Agent':'SAM-SELF-bootstrap'};r.allowInsecureRequest=false;r.timeoutInterval=4;r.onRedirect=v=>finalOK(u,v.url,accept)?v:null;const d=await r.load();return {status:r.response.statusCode,url:r.response.url,bytes:Array.from(d.getBytes())}},
 approveRecovery:async(s)=>{const a=new Alert();a.title='恢復已確認 Manager';a.message=`待確認 ${s.pending.target.version} → 已確認 ${s.confirmed.target.version}；不碰 App 資料。`;a.addAction('恢復');a.addCancelAction('保留現況');return await a.presentAlert()===0},
 approve:async(t,old)=>{const a=new Alert();a.title='SAM 初次安裝';a.message=`${t.channel}\n${old||'未安裝'} → ${t.version}\n${t.repository}\nCommit ${t.buildCommit}\nRelease ${t.releaseId} / Asset ${t.asset.id}\nSHA-256 ${t.asset.sha256}`;a.addAction('確認');a.addCancelAction('取消');return await a.presentAlert()===0}};return p
}

async function main(entry){const a=new Alert();a.title='SAM';a.message='選擇版本通道';a.addAction('正式');a.addAction('測試');a.addCancelAction('離開');const i=await a.presentAlert();if(i<0)return;const host=createLoader(native(entry),i===0?'official':'test');let r;try{r=await host.launch()}catch(e){let pending=false;try{pending=!!host.inspect().pending}catch(_){}if(!pending)throw e;const restored=await host.recover();if(restored.status==='RECOVERED')r=await host.launch();else throw e}
 if(r.status==='PENDING_UNCONFIRMED'){const restored=await host.recover();if(restored.status==='RECOVERED')r=await host.launch();else return}if(r.status==='EXIT')return;const b=new Alert();b.title='SAM '+r.status;b.message=r.status==='NO_RELEASE'?'尚無合法相容自更種子。':'保留現有原件。';b.addAction('OK');await b.presentAlert()}
module.exports={native,main,presentationHost};

},"r2-retirement":function(module,exports,require){
'use strict';
// Permanent retirement fence for the one known R2 API1 anchor generation.
// It is NOT a stale-lock reset. Old anchor withAppLock refuses an existing dst;
// never replace or remove an unknown token. App data and historical slots are read-only.
const {must,eq,canon,hex}=require('./source');const {sha256Hex}=require('./hash');
const ROOT='SAM-R2-manager',LOCK='SAM-R2-lock-global-sam-manager.json',TMP='SAM-R2-lock-global-sam-manager-';
const PROOF='SAM-R2-retirement-proof-v1.json',STAGE='SAM-R2-retirement-proof-v1-stage-';
const COMMIT='12dfb9603100ff6193ac16cd625d720884966a9c';
const seed={component:'manager',packageId:'sam',channel:'test',version:'0.1.5',buildCommit:COMMIT,api:1,asset:{name:'sam-manager-test.js',bytes:70852,sha256:'6b7f6c240d14e992cb234c7c5c2227bf9a70a8076d8d6c81bfb80b157a54af62'}};
const published={...seed,version:'0.1.6',tag:'sam-manager-test-v0.1.6',repository:'s10459020/SAM',repositoryId:1483096369,releaseId:470986381,asset:{id:839941231,name:'sam-manager-test.js',bytes:70852,sha256:'ef670aef417002a227bbd72109a2267e345372ddb2cf8c64ece82321d43881d1'},manifest:{id:839941274,name:'sam-manager-test.manifest.json',bytes:514,sha256:'dc710d4c3226d734d32daafa9004c5cbd5b9035f57bff3e6abb1b5350577fee6'}};
function retirementR2(p,c){const root=p.join(p.documents,ROOT),lock=p.join(p.documents,LOCK),own={path:p.entry.path,storage:p.entry.storage,channel:'test'};
 const ls=x=>{must(p.isDir(x),'R2_ROOT_UNKNOWN');return p.list(x).sort()};const tempNames=()=>p.list(p.documents).filter(n=>n.startsWith(TMP)&&n.endsWith('.tmp'));const hash=b=>sha256Hex(b);const digest=x=>hash(p.encode(canon(x)));const entryOK=()=>must(p.entryValid()&&typeof p.otherSamEntryExists==='function'&&!p.otherSamEntryExists(),'R2_ENTRY_UNPROVEN');
 const knownTarget=t=>eq(t,seed)||eq(t,published);
 function evidence(){entryOK();must(eq(ls(root),['v1']),'R2_ROOT_UNKNOWN');const v=p.join(root,'v1');must(eq(ls(v),['test']),'R2_OTHER_OR_UNKNOWN_CHANNEL');const dir=p.join(v,'test'),names=ls(dir);must(names.every(n=>['A','B','owner.json','head0.json','head1.json','journal0.json','journal1.json'].includes(n))&&names.includes('owner.json')&&names.includes('A')&&names.includes('head0.json'),'R2_LAYOUT_UNKNOWN');const files=[];
  function bytes(rel,max){const f=p.join(dir,rel);must(p.exists(f)&&!p.isDir(f),'R2_FILE_UNKNOWN');const b=p.read(f);must(b.length>0&&b.length<=max,'R2_FILE_SIZE');files.push({path:rel,bytes:b.length,sha256:hash(b)});return b}
  function json(rel){const raw=p.decode(bytes(rel,262144)),x=JSON.parse(raw);must(JSON.stringify(x)===raw,'R2_RECORD_ENCODING');return x}
  must(eq(json('owner.json'),{schema:'sam-manager-owner/v1',channel:'test',anchorApi:1}),'R2_OWNER_UNKNOWN');const slots={};for(const s of ['A','B'])if(names.includes(s)){must(eq(ls(p.join(dir,s)),['installed.json','program.js']),'R2_SLOT_UNKNOWN');const t=json(s+'/installed.json'),b=bytes(s+'/program.js',131072);must(knownTarget(t)&&b.length===t.asset.bytes&&hash(b)===t.asset.sha256,'R2_SLOT_HASH');slots[s]=t}
  function records(kind){const rows=[0,1].filter(i=>names.includes(kind+i+'.json')).map(i=>{const r=json(kind+i+'.json'),{digest:d,...body}=r;must(eq(r,{schema:r.schema,channel:r.channel,generation:r.generation,previousDigest:r.previousDigest,payload:r.payload,digest:d})&&r.schema==='sam-manager-'+kind+'/v1'&&r.channel==='test'&&Number.isSafeInteger(r.generation)&&r.generation>=0&&r.generation%2===i&&d===digest(body),'R2_RECORD_UNKNOWN');return r}).sort((a,b)=>a.generation-b.generation);if(rows.length===1)must(rows[0].generation===0&&rows[0].previousDigest===null,'R2_RECORD_PEER');if(rows.length===2)must(rows[1].generation===rows[0].generation+1&&rows[1].previousDigest===rows[0].digest,'R2_RECORD_FORK');return rows}
  const heads=records('head'),head=heads.at(-1);must(head&&slots[head.payload.slot]&&eq(slots[head.payload.slot],head.payload.target),'R2_HEAD_UNKNOWN');const journals=records('journal'),journal=journals.at(-1);if(journal){const j=journal.payload;must(['DONE','FAILED','CANCELLED'].includes(j.phase),'R2_PENDING_TRANSACTION');must(j.queue&&j.queue.channel==='test'&&digest(j.queue)===j.approvalDigest&&j.oldHead&&knownTarget(j.nextTarget),'R2_JOURNAL_UNKNOWN');const old=eq(head,j.oldHead),next=head.payload.confirmedTx===j.txId&&head.payload.slot===j.slot&&eq(head.payload.target,j.nextTarget),confirmed=j.appOnly?old:next;must(j.phase==='DONE'?confirmed:j.phase==='CANCELLED'?old:(confirmed||old&&typeof j.error==='string'),'R2_JOURNAL_HEAD_DRIFT')}else must(head.payload.confirmedTx===null&&!slots.B,'R2_JOURNAL_UNKNOWN');
  return {owner:own,sourceCommit:COMMIT,files:files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0),active:head.payload.target.version};}
 const fence=info=>canon({schema:'sam-r2-retired-by-loader-v2/v1',...info});
 // Independent immutable receipt: not a lease, not OS liveness evidence. The
 // historic token is never replaced. Only the host's startup transition may
 // attest quiescence; neither Manager session nor V2 state is written here.
 const proof=p.join(p.documents,PROOF),uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
 function uuidEvidence(){must(c==='test','R2_UUID_TEST_ONLY');must(tempNames().length===0&&p.exists(root)&&p.exists(lock)&&!p.isDir(lock),'R2_UUID_STATE_UNKNOWN');const raw=p.readText(lock);must(uuid.test(raw)&&raw.length===36&&eq(p.read(lock),p.encode(raw)),'R2_MANAGER_LOCK_UNKNOWN');const info=evidence();must(tempNames().length===0&&p.exists(lock)&&!p.isDir(lock)&&p.readText(lock)===raw&&eq(p.read(lock),p.encode(raw)),'R2_UUID_DRIFT');entryOK();return {lockSha256:hash(p.encode(raw)),history:info};}
 const receipt=info=>canon({schema:'sam-r2-uuid-retirement/v1',attestation:'user-confirmed-reboot-after-last-legacy-run-and-no-relaunch',...info});
 function assertProof(){must(!p.isDir(proof),'R2_UUID_PROOF_UNKNOWN');const info=uuidEvidence(),value=receipt(info);must(p.readText(proof)===value&&eq(p.read(proof),p.encode(value)),'R2_UUID_PROOF_UNKNOWN');must(eq(uuidEvidence(),info),'R2_UUID_DRIFT');return 'RETIRED';}
 async function prepareProof(){const info=uuidEvidence();must(typeof p.approveR2UuidRetirement==='function','R2_MANAGER_LOCK_UNKNOWN');if(!await p.approveR2UuidRetirement({active:info.history.active,storage:info.history.owner.storage}))return 'DECLINED';must(eq(uuidEvidence(),info),'R2_UUID_DRIFT');if(p.exists(proof))return assertProof();const token=p.nonce();must(hex(token,32),'NONCE');const tmp=p.join(p.documents,STAGE+token+'.tmp'),value=receipt(info);must(!p.exists(tmp),'R2_UUID_STAGE_COLLISION');try{p.writeText(tmp,value);must(!p.isDir(tmp)&&p.readText(tmp)===value&&eq(p.read(tmp),p.encode(value)),'R2_UUID_STAGE_UNKNOWN');must(eq(uuidEvidence(),info),'R2_UUID_DRIFT');if(!p.exists(proof))p.copy(tmp,proof);return assertProof()}finally{if(p.exists(tmp)&&!p.isDir(tmp)&&p.readText(tmp)===value&&eq(p.read(tmp),p.encode(value)))p.remove(tmp)}}
 function assertSafe(){if(p.exists(proof))return assertProof();must(tempNames().length===0,'R2_MANAGER_TEMP_UNKNOWN');if(!p.exists(root)){must(!p.exists(lock),'R2_MANAGER_LOCK_UNKNOWN');return 'FRESH'};if(!p.exists(lock)){evidence();throw Error('R2_RETIREMENT_REQUIRED')}must(!p.isDir(lock),'R2_MANAGER_LOCK_UNKNOWN');const raw=p.readText(lock);must(raw.startsWith('{"active":'),'R2_MANAGER_LOCK_UNKNOWN');must(raw===fence(evidence()),'R2_RETIREMENT_UNKNOWN');return 'RETIRED'}
 async function prepare(){if(p.exists(proof))return assertSafe();if(p.exists(lock)&&!p.isDir(lock)&&uuid.test(p.readText(lock))&&typeof p.approveR2UuidRetirement==='function')return prepareProof();if(p.exists(lock)||!p.exists(root))return assertSafe();must(tempNames().length===0,'R2_MANAGER_TEMP_UNKNOWN');must(c==='test','R2_TRANSITION_TEST_ONLY');const info=evidence();must(typeof p.approveR2Retirement==='function','R2_RETIREMENT_REQUIRED');if(!await p.approveR2Retirement(info))return 'DECLINED';entryOK();must(!p.exists(lock)&&tempNames().length===0&&eq(evidence(),info),'R2_TRANSITION_DRIFT');const token=p.nonce();must(hex(token,32),'NONCE');const tmp=p.join(p.documents,TMP+token+'.tmp'),value=fence(info);must(!p.exists(tmp),'R2_TOKEN_COLLISION');try{p.writeText(tmp,value);must(p.readText(tmp)===value,'R2_FENCE_TEMP');must(!p.exists(lock)&&tempNames().every(n=>n===TMP+token+'.tmp')&&eq(evidence(),info),'R2_TRANSITION_DRIFT');p.copy(tmp,lock);must(p.readText(lock)===value,'R2_FENCE_READBACK');p.remove(tmp);assertSafe();return 'RETIRED'}finally{if(p.exists(tmp)&&!p.isDir(tmp)&&p.readText(tmp)===value)p.remove(tmp)}}
 return {prepare,assertSafe};}
module.exports={retirementR2,ROOT,LOCK,TMP,PROOF,STAGE,seed,published};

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


},"transition":function(module,exports,require){
'use strict';
// R4's checkRoot rejects every name other than a channel directory. A single
// exact retirement record fences the known v1 protocol without deleting its files.
// No claim of OS-wide sandbox/exclusivity: the native lock/entry conditions still need device evidence.
const {must,eq,canon,channel,hex,ver,compare}=require('./source');
const {sha256Hex}=require('./hash');
const V1='SAM-L3-loader-v1',MARK='retired-by-v2.json',LOCK=V1+'-lock.json',TMP=V1+'-lock-';
const pos=n=>Number.isSafeInteger(n)&&n>0;
function transition(p,channelRequested){const c='test';const root=p.join(p.documents,V1),retired=p.join(root,MARK),lock=p.join(p.documents,LOCK);const list=d=>{must(p.isDir(d),'V1_ROOT_UNKNOWN');return p.list(d).sort()};const locks=()=>p.list(p.documents).filter(n=>n===LOCK||n.startsWith(TMP)&&n.endsWith('.tmp'));
 const hash=b=>sha256Hex(b),own={path:p.entry.path,storage:p.entry.storage,channel:c};
 function eligible(){must(p.entryValid()&&typeof p.otherSamEntryExists==='function'&&!p.otherSamEntryExists(),'V1_ENTRY_UNPROVEN')}
 function original(){eligible();const names=list(root).filter(n=>n!==MARK);must(eq(names,[c]),'V1_OTHER_OR_UNKNOWN_CHANNEL');const dir=p.join(root,c),at=n=>p.join(dir,n),f=at('current.json');must(p.exists(f)&&!p.isDir(f),'V1_MARKER_UNKNOWN');const raw=p.readText(f),s=JSON.parse(raw),body={schema:'sam-loader-confirmed/v1',active:s.active,previous:s.previous};must(raw===canon(s)&&eq(s,{...body,checksum:hash(p.encode(canon(body)))})&&s.schema===body.schema,'V1_MARKER_UNKNOWN');
  function record(r){must(r&&eq(r,{target:r.target,program:r.program}),'V1_RECORD');const t=r.target;must(t&&t.component==='manager'&&t.packageId==='sam'&&t.channel===c&&t.repository==='s10459020/SAM'&&t.repositoryId===1483096369&&t.loaderAbi==='sam-loader/v1'&&ver(t.version)&&hex(t.buildCommit,40)&&t.tag==='sam-manager-l3-'+c+'-v'+t.version&&pos(t.releaseId),'V1_TARGET');const base='sam-manager-l3-'+c;for(const [a,n,max] of [[t.asset,base+'.js',1048576],[t.manifest,base+'.manifest.json',8192]])must(a&&eq(a,{id:a.id,name:a.name,bytes:a.bytes,sha256:a.sha256})&&pos(a.id)&&a.name===n&&pos(a.bytes)&&a.bytes<=max&&hex(a.sha256,64),'V1_ASSET');must(t.asset.id!==t.manifest.id&&eq(t,{component:'manager',packageId:'sam',channel:c,repository:'s10459020/SAM',repositoryId:1483096369,loaderAbi:'sam-loader/v1',version:t.version,buildCommit:t.buildCommit,tag:t.tag,releaseId:t.releaseId,asset:t.asset,manifest:t.manifest}),'V1_TARGET_SHAPE');const prefix='manager-'+t.version+'-'+t.asset.sha256+'-';must(typeof r.program==='string'&&r.program.startsWith(prefix)&&r.program.endsWith('.js')&&hex(r.program.slice(prefix.length,-3),32),'V1_NAME');const path=at(r.program);must(p.exists(path)&&!p.isDir(path),'V1_FILE_MISSING');const bytes=p.read(path);must(bytes.length===t.asset.bytes&&hash(bytes)===t.asset.sha256,'V1_HASH');return r.program}
  must(s.active?.target?.version==='0.2.3'&&s.active.target.buildCommit==='fb96a9a32c9a46c5d6d80144ea422244ff33d805'&&s.active.target.asset?.sha256==='d740df72f80c258e292fbef658e7f46597c22ce71dd0ed6e4f1b4f33842a6aab','V1_BASELINE_UNPROVEN');const files=['current.json',record(s.active)];if(s.previous!==null){must(compare(s.active.target.version,s.previous.target.version)>0,'V1_PREVIOUS');files.push(record(s.previous))}must(eq(list(dir),files.sort()),'V1_EXTRA_FILE');return {owner:own,markerHash:hash(p.encode(raw)),active:s.active.target.version,previous:s.previous?.target.version||null};}
 function recordFor(info){return canon({schema:'sam-v1-retirement/v1',...info})}
 function assertRetired(){if(!p.exists(root))return;const info=original();must(p.exists(retired)&&!p.isDir(retired)&&p.readText(retired)===recordFor(info),'V1_APP_WRITER_UNPROVEN')}
 async function prepare(){if(!p.exists(root))return 'FRESH';if(p.exists(retired)){assertRetired();return 'RETIRED'};must(channelRequested==='test','V1_TRANSITION_TEST_ONLY');must(typeof p.approveV1Retirement==='function','V1_APP_WRITER_UNPROVEN');must(locks().length===0,'V1_WRITER_UNPROVEN');const info=original();if(!await p.approveV1Retirement(info))return 'DECLINED';eligible();must(locks().length===0,'V1_WRITER_UNPROVEN');const token=p.nonce();must(hex(token,32),'NONCE');const temp=p.join(p.documents,TMP+token+'.tmp'),mine=x=>p.exists(x)&&!p.isDir(x)&&p.readText(x)===token;must(!p.exists(temp),'V1_LOCK_COLLISION');const guard=()=>{eligible();must(mine(lock)&&locks().every(n=>n===LOCK||n===TMP+token+'.tmp'),'V1_LOCK_LOST')};
  try{p.writeText(temp,token);must(mine(temp),'V1_LOCK_TEMP');p.copy(temp,lock);guard();p.remove(temp);guard();must(!p.exists(retired)&&eq(original(),info),'V1_TRANSITION_DRIFT');p.writeText(retired,recordFor(info));guard();assertRetired();return 'RETIRED'}finally{try{if(mine(temp))p.remove(temp)}finally{if(mine(lock))p.remove(lock)}}}
 return {prepare,assertRetired};}
module.exports={transition,V1,MARK};

}};const cache={};function req(id){id=id.replace(/^\.\//, "");if(cache[id])return cache[id].exports;if(!modules[id])throw Error("MODULE_NOT_FOUND");const m={exports:{},filename:outer.filename};cache[id]=m;modules[id](m,m.exports,req);return m.exports;}
return req("native").main(outer.filename).catch(async e=>{console.error(String(e));const a=new Alert();a.title="SAM SAFE_STOP";a.message=String(e.message)+"\n保留原件，不清鎖；必要時由官方安裝管道處理。";a.addAction("OK");await a.presentAlert()}).finally(()=>Script.complete());})(module);
