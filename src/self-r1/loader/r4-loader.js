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

},"source":function(module,exports,require){
'use strict';
const {sha256Hex}=require('./hash');
const REPO='s10459020/SAM', ID=1483096369, API='https://api.github.com', ROOT=API+'/repos/'+REPO;
const ABI='sam-loader/v1', MANIFEST='sam-manager-l3-release/v1', MAX=1048576;
const must=(v,m)=>{if(!v)throw Error(m)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const ver=s=>typeof s==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s)&&s.length<=50&&s.split('.').every(x=>Number.isSafeInteger(+x));
const channel=c=>c==='official'||c==='test';
const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
const eq=(a,b)=>canon(a)===canon(b);
const stem=c=>'sam-manager-l3-'+c;
function compare(a,b){must(ver(a)&&ver(b),'VERSION');for(let i=0;i<3;i++){const x=+a.split('.')[i],y=+b.split('.')[i];if(x!==y)return x>y?1:-1}return 0}
const apiAsset=id=>ROOT+'/releases/assets/'+id;
// Metadata requests must stay at their exact API endpoint. Asset redirects may only reach the two GitHub release CDN hosts.
const assetRedirect=u=>typeof u==='string'&&/^https:\/\/(release-assets\.githubusercontent\.com|objects\.githubusercontent\.com)\/[A-Za-z0-9%_./~?=&+,:@!-]+$/.test(u);
const finalOK=(initial,u,accept)=>u===initial||(accept==='application/octet-stream'&&assetRedirect(u));
function assetRecord(x,name,max){must(x&&pos(x.id)&&x.name===name&&pos(x.bytes)&&x.bytes<=max&&hex(x.sha256,64),'ASSET');must(eq(x,{id:x.id,name,bytes:x.bytes,sha256:x.sha256}),'ASSET_SHAPE');return x}
function validate(t,c){must(channel(c)&&t&&t.component==='manager'&&t.packageId==='sam'&&t.channel===c&&t.repository===REPO&&t.repositoryId===ID&&t.loaderAbi===ABI&&ver(t.version)&&hex(t.buildCommit,40)&&t.tag===stem(c)+'-v'+t.version&&pos(t.releaseId),'TARGET_ID');assetRecord(t.asset,stem(c)+'.js',MAX);assetRecord(t.manifest,stem(c)+'.manifest.json',8192);must(t.asset.id!==t.manifest.id,'ASSET_ID');must(eq(t,{component:'manager',packageId:'sam',channel:c,repository:REPO,repositoryId:ID,loaderAbi:ABI,version:t.version,buildCommit:t.buildCommit,tag:t.tag,releaseId:t.releaseId,asset:t.asset,manifest:t.manifest}),'TARGET_SHAPE');return t}
function exact(b,a){must(Array.isArray(b)&&b.length===a.bytes&&sha256Hex(b)===a.sha256,'HASH');return b}
function source(p,c,check,report=async()=>{}){must(channel(c),'CHANNEL');
 async function req(u,accept,max){check();const r=await p.request(u,accept);check();must(r&&r.status===200&&finalOK(u,r.url,accept)&&Array.isArray(r.bytes)&&r.bytes.length<=max,'HTTP');return r.bytes}
 const get=async(u,max=MAX)=>JSON.parse(p.decode(await req(u,'application/vnd.github+json',max)));
 function asset(r,name,max){const a=r.assets.filter(x=>x.name===name);must(a.length===1,'ASSET_UNIQUE');const v=a[0];must(v.state==='uploaded'&&v.url===apiAsset(v.id)&&typeof v.digest==='string'&&v.digest.startsWith('sha256:'),'ASSET');return assetRecord({id:v.id,name,bytes:v.size,sha256:v.digest.slice(7)},name,max)}
 function target(r){must(r&&pos(r.id)&&r.draft===false&&r.prerelease===(c==='test')&&typeof r.published_at==='string'&&r.published_at.length&&Array.isArray(r.assets)&&typeof r.tag_name==='string'&&r.tag_name.startsWith(stem(c)+'-v'),'RELEASE');return validate({component:'manager',packageId:'sam',channel:c,repository:REPO,repositoryId:ID,loaderAbi:ABI,version:r.tag_name.slice((stem(c)+'-v').length),buildCommit:r.target_commitish,tag:r.tag_name,releaseId:r.id,asset:asset(r,stem(c)+'.js',MAX),manifest:asset(r,stem(c)+'.manifest.json',8192)},c)}
 async function verify(t){validate(t,c);await report('SOURCE');check();const [repo,release,ref]=await Promise.all([get(API+'/repositories/'+ID),get(ROOT+'/releases/'+t.releaseId),get(ROOT+'/git/ref/tags/'+t.tag,8192)]);must(repo.id===ID&&repo.full_name===REPO&&repo.private===false,'REPO');must(eq(target(release),t),'TARGET_DRIFT');must(ref.ref==='refs/tags/'+t.tag&&ref.object?.type==='commit'&&ref.object.sha===t.buildCommit,'TAG_REF');await report('MANIFEST');check();const m=JSON.parse(p.decode(exact(await req(apiAsset(t.manifest.id),'application/octet-stream',8192),t.manifest)));must(eq(m,{schema:MANIFEST,component:'manager',packageId:'sam',channel:c,version:t.version,buildCommit:t.buildCommit,releaseTag:t.tag,loaderAbi:ABI,platform:'scriptable-ios',asset:{name:t.asset.name,bytes:t.asset.bytes,sha256:t.asset.sha256}}),'MANIFEST');await report('DOWNLOAD');check();const bytes=await req(apiAsset(t.asset.id),'application/octet-stream',MAX);await report('HASH');check();return exact(bytes,t.asset)}
 async function discover(current){let done=false,rs=[];for(let page=1;page<=10;page++){const a=await get(ROOT+'/releases?per_page=30&page='+page);must(Array.isArray(a)&&a.length<=30,'LIST');for(const r of a)if(r.draft===false&&r.prerelease===(c==='test')&&typeof r.tag_name==='string'&&r.tag_name.startsWith(stem(c)+'-v'))rs.push(target(r));if(a.length<30){done=true;break}}must(done,'LATEST_NOT_PROVEN');rs.sort((a,b)=>compare(b.version,a.version));if(!rs.length)return null;must(new Set(rs.map(x=>x.version)).size===rs.length,'DUPLICATE_VERSION');const t=rs[0];if(current){const cmp=compare(t.version,current.version);must(cmp>=0,'DOWNGRADE');if(cmp===0){must(eq(t,current),'SAME_VERSION_DRIFT');return null}}return t}
 return {discover,verify}
}
module.exports={source,validate,exact,eq,canon,must,compare,finalOK,ABI,MANIFEST,ID,REPO,ROOT,stem,channel,hex,ver};

},"loader":function(module,exports,require){
'use strict';
const {sha256Hex}=require('./hash');
const {source,validate,exact,eq,canon,must,ABI,channel,hex}=require('./source');
// L04: isolated Loader writes never touch legacy App/Manager roots.
const RESPONSE_MS=4000;
const NS='SAM-L3-loader-v1',LOCK=NS+'-lock.json',TMP=NS+'-lock-',MARK='sam-loader-confirmed/v1';
const safeName=n=>typeof n==='string'&&/^manager-(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-[a-f0-9]{64}-[a-f0-9]{32}\.js$/.test(n)&&n.length<190;
const deepFreeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(deepFreeze);Object.freeze(o)}return o};
const copy=o=>JSON.parse(JSON.stringify(o));
function createLoader(p,c){must(channel(c),'CHANNEL');const root=p.join(p.documents,NS),dir=p.join(root,c),at=n=>p.join(dir,n),lock=p.join(p.documents,LOCK),marker=at('current.json');let busy=false;
 function list(d){if(!p.exists(d))return [];must(p.isDir(d),'UNKNOWN_DIRECTORY');return p.list(d)}
 function legacy(){const names=list(p.documents);return {managerPresent:names.includes('SAM-R2-manager'),managerLock:names.some(n=>n==='SAM-R2-lock-global-sam-manager.json'||/^SAM-R2-lock-global-sam-manager-.*\.tmp$/.test(n)),appRootPresent:names.includes('SAM-R2'),appLockPresent:names.some(n=>/^SAM-R2-lock-(official|test)-/.test(n))}}
 function guardLegacy(){must(!legacy().managerLock,'LEGACY_MANAGER_BUSY')}
 function guardEntry(){must(p.entryValid(),'ENTRY_DRIFT')}
 function lockNames(){return list(p.documents).filter(n=>n===LOCK||(n.startsWith(TMP)&&n.endsWith('.tmp')))}
 function locked(fn){guardEntry();must(lockNames().length===0,'BUSY_OR_INTERRUPTED');const token=p.nonce();must(hex(token,32),'NONCE');const tmp=p.join(p.documents,TMP+token+'.tmp');const mine=q=>p.exists(q)&&!p.isDir(q)&&p.readText(q)===token;const assert=()=>{must(mine(lock),'LOCK_LOST');guardEntry()};must(!p.exists(tmp),'TOKEN_COLLISION');try{p.writeText(tmp,token);must(mine(tmp),'LOCK_TEMP');p.copy(tmp,lock);assert();p.remove(tmp);const r=fn(assert);must(!r||typeof r.then!=='function','SYNC_COMMIT_ONLY');assert();return r}finally{ // Only exact owned tokens; torn/foreign tokens remain unknown.
   try{if(mine(tmp))p.remove(tmp)}finally{if(mine(lock))p.remove(lock)}
 }}
 function checkRoot(){const rootNames=list(root);must(rootNames.every(n=>channel(n)&&p.isDir(p.join(root,n))),'UNKNOWN_ROOT')}
 function files(){checkRoot();const names=list(dir);must(names.every(n=>(n==='current.json'||safeName(n))&&!p.isDir(at(n))),'UNKNOWN_FILE');return names.sort()}
 function checkRecord(r){must(r&&eq(r,{target:r.target,program:r.program})&&safeName(r.program),'UNKNOWN_RECORD');validate(r.target,c);const base='manager-'+r.target.version+'-'+r.target.asset.sha256+'-';must(r.program.startsWith(base)&&hex(r.program.slice(base.length,-3),32),'RECORD_NAME');must(p.exists(at(r.program)),'PROGRAM_MISSING');exact(p.read(at(r.program)),r.target.asset);return r}
 function snapshot(){const names=files();if(!names.includes('current.json')){must(names.length===0,'UNKNOWN_INITIAL_STATE');return {active:null,previous:null,files:names}}const raw=p.readText(marker);let r;try{r=JSON.parse(raw)}catch(e){throw Error('UNKNOWN_MARKER')};must(r&&eq(r,{schema:MARK,active:r.active,previous:r.previous,checksum:r.checksum})&&r.schema===MARK&&raw===canon(r),'UNKNOWN_MARKER');const body={schema:MARK,active:r.active,previous:r.previous};must(r.checksum===sha256Hex(p.encode(canon(body))),'MARKER_HASH');checkRecord(r.active);if(r.previous!==null){checkRecord(r.previous);must(require('./source').compare(r.active.target.version,r.previous.target.version)>0,'PREVIOUS_VERSION')}return {active:r.active,previous:r.previous,files:names}}
 function identity(r){return {component:'manager',packageId:'sam',channel:c,version:r.target.version,buildCommit:r.target.buildCommit,loaderAbi:ABI,filename:at(r.program)}}
 function checkModule(r){exact(p.read(at(r.program)),r.target.asset);const m=p.load(at(r.program));const id=identity(r),nonce=p.nonce();must(m&&typeof m.describe==='function'&&typeof m.health==='function'&&typeof m.run==='function','MANAGER_INTERFACE');const desc=m.describe();const h=m.health(deepFreeze({...id,nonce,readOnly:true}));must([desc,h].every(x=>x&&Object.entries(id).every(([k,v])=>x[k]===v))&&h.nonce===nonce&&h.healthy===true&&h.compatible===true&&h.readOnly===true,'MANAGER_HEALTH');exact(p.read(at(r.program)),r.target.asset);return m}
 function ensure(d){if(!p.exists(d))p.mkdir(d);must(p.isDir(d),'UNKNOWN_DIRECTORY')}
 // A single selection marker; no fallback selection, no journal, no resume. The prior exact program survives adoption.
 function adopt(old,t,b){return locked(assert=>{assert();must(eq(snapshot(),old),'BASELINE_CHANGED');ensure(root);ensure(dir);const nonce=p.nonce();must(hex(nonce,32),'NONCE');const program='manager-'+t.version+'-'+t.asset.sha256+'-'+nonce+'.js',path=at(program);must(!p.exists(path),'FILE_COLLISION');let markerAttempted=false;try{p.write(path,b);exact(p.read(path),t.asset);const record={target:t,program};checkModule(record);assert();must(eq(files(),[...old.files,program].sort()),'BASELINE_CHANGED');if(old.active){const s=snapshot();must(eq({...s,files:s.files.filter(n=>n!==program)},old),'BASELINE_CHANGED')}else must(!p.exists(marker),'BASELINE_CHANGED');const body={schema:MARK,active:record,previous:old.active};markerAttempted=true;p.writeText(marker,canon({...body,checksum:sha256Hex(p.encode(canon(body)))}));const next=snapshot();must(eq(next.active,record)&&eq(next.previous,old.active),'ADOPTION_READBACK');assert();if(old.previous){assert();p.remove(at(old.previous.program))}return record}catch(e){ // Discard only the unique file of this failed invocation before any selection write. Never auto-repair a marker.
  if(!markerAttempted&&p.exists(path)){assert();p.remove(path)}throw e
 }})}
 function deadline(work){let alive=true,stop;const until=Date.now()+RESPONSE_MS;const check=()=>{must(alive,'CANCELLED_OR_TIMEOUT');must(Date.now()<until,'NETWORK_TIMEOUT')};const timeout=new Promise((_,rej)=>{stop=p.schedule(RESPONSE_MS,()=>{alive=false;rej(Error('NETWORK_TIMEOUT'))})});return Promise.race([Promise.resolve().then(()=>work(check)).then(r=>{check();return r}),timeout]).finally(()=>{alive=false;stop()})}
 async function update(old){guardEntry();must(lockNames().length===0,'BUSY_OR_INTERRUPTED');const t=await deadline(check=>source(p,c,check).discover(old.active?.target));if(!t)return {status:old.active?'UNCHANGED':'NO_RELEASE'};if(!await p.approve(deepFreeze(copy(t)),old.active?.target.version||null))return {status:'CANCELLED'};
 const install=async(report=async()=>{},checkUI=()=>{})=>{const b=await deadline(check=>source(p,c,()=>{check();checkUI()},report).verify(t));await report('COMMIT');checkUI();const r=adopt(old,t,b);return {status:'UPDATED',version:r.target.version}};
 return p.withProgress?await p.withProgress(install):await install()}

 function current(r){guardEntry();must(eq(snapshot().active,r),'STALE_SESSION');return true}
 async function launch({updateOnly=false}={}){must(!busy,'REENTRY');busy=true;try{guardEntry();must(lockNames().length===0,'BUSY_OR_INTERRUPTED');let s=snapshot();if(updateOnly)return await update(s);if(!s.active){const result=await update(s);if(result.status!=='UPDATED')return result;s=snapshot()}const r=s.active,m=checkModule(r);current(r);let live=true;const assertCurrent=()=>{must(live,'STALE_SESSION');must(lockNames().length===0,'BUSY_OR_INTERRUPTED');return current(r)};
 const withCurrent=fn=>{must(live&&typeof fn==='function','STALE_SESSION');must(fn.constructor?.name!=='AsyncFunction','SYNC_COMMIT_ONLY');guardLegacy();return locked(assert=>{must(live,'STALE_SESSION');guardLegacy();current(r);assert();const result=fn();must(!result||typeof result.then!=='function','SYNC_COMMIT_ONLY');guardLegacy();current(r);return result})};
 let request;try{const ctx=deepFreeze({loaderAbi:ABI,channel:c,identity:identity(r),entry:{...p.entry},legacy:legacy(),assertCurrent,withCurrent});request=await m.run(ctx)}finally{live=false}must(request&&['EXIT','REQUEST_SAM_UPDATE'].includes(request.status)&&eq(request,{status:request.status}),'RUN_RESULT');if(request.status==='EXIT')return {status:'EXIT',version:r.target.version};must(lockNames().length===0,'BUSY_OR_INTERRUPTED');current(r);const baseline=snapshot();must(eq(baseline.active,r),'STALE_SESSION');return await update(baseline) // Reopen to load the confirmed version; no update loop.
 }finally{busy=false}}
 return {launch,inspect:snapshot}
}
module.exports={createLoader,NS,LOCK,TMP};

},"native":function(module,exports,require){
'use strict';
const {createLoader}=require('./loader');
const {sha256Hex}=require('./hash');
const {must,finalOK}=require('./source');

// Local-only progress: phase evidence, not fabricated byte percentages.
// WebView.present resolves on dismissal. The user closes it before the next native UI.
const labels={SOURCE:'核對版本與來源',MANIFEST:'下載並驗證版本清單',DOWNLOAD:'下載 SAM 程式',HASH:'驗證程式大小與 SHA-256',COMMIT:'寫入、健康檢查及確認版本'};
function progressHTML(){return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline'"><style>:root{color-scheme:light dark;background:#f4f5f7;color:#18202b}body{font:17px -apple-system,system-ui,sans-serif;margin:24px}li{padding:9px 0}progress{width:100%;height:12px}small{opacity:.8}@media(prefers-color-scheme:dark){:root{background:#171a20;color:#f4f5f7}}</style></head><body><h1>SAM 安裝／更新</h1><progress id="bar" aria-label="處理中"></progress><p id="status" role="status">準備核對來源…</p><ol id="steps"></ol><small>顯示實際階段，不代表下載百分比。提交前關閉可停止；提交中請勿關閉或清鎖。</small><script>const labels=${JSON.stringify(labels)},keys=Object.keys(labels),statusEl=document.getElementById('status'),steps=document.getElementById('steps'),bar=document.getElementById('bar');window.stage=(key,message)=>{const n=keys.indexOf(key);statusEl.textContent=message||labels[key];steps.replaceChildren();for(let i=0;i<keys.length;i++){const li=document.createElement('li');li.textContent=(key==='DONE'||i<n?'✓ ':i===n?'▶ ':'○ ')+labels[keys[i]];steps.append(li)}if(key==='DONE'){bar.max=keys.length;bar.value=keys.length}else if(key==='ERROR'){bar.hidden=true}else{bar.removeAttribute('value')}return true};</script></body></html>`}
function bounded(p,work){let stop;return Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{stop=p.schedule(4000,()=>reject(Error('UI_TIMEOUT')))})]).finally(()=>stop?.())}
async function withProgress(p,work){const w=new WebView();let closed=false,presentError=null,done;let signal;const stopped=new Promise(r=>signal=r);const close=()=>{closed=true;signal()};const check=()=>{if(presentError)throw presentError;must(!closed,'INSTALL_CANCELLED')};
 await bounded(p,async()=>{await w.loadHTML(progressHTML());must(await w.evaluateJavaScript("typeof window.stage==='function'",false)===true,'PROGRESS_PAGE_NOT_READY')});
 done=Promise.resolve(w.present(false)).then(close,e=>{presentError=e;close()});
 // Let the native presentation settle before the first bridge call; no network or write before a verified initial render.
 let stopDelay;try{await Promise.race([new Promise(r=>{stopDelay=p.schedule(300,r)}),stopped])}finally{stopDelay?.()}
 const show=async(key,message)=>{check();const ok=await Promise.race([bounded(p,()=>w.evaluateJavaScript('window.stage('+JSON.stringify(key)+','+JSON.stringify(message||'')+')',false)),stopped]);if(key!=='DONE'&&key!=='ERROR')check();if(!closed)must(ok===true,'PROGRESS_RENDER')};
 let result;
 try{check();await show('SOURCE','準備核對版本與來源');result=await work(show,check)}catch(e){if(!closed){try{await show('ERROR',String(e.message)+'；未確認新版本。請關閉此頁。')}catch(ui){console.error('PROGRESS_ERROR_RENDER '+String(ui))}await done}if(e.message==='INSTALL_CANCELLED')return {status:'CANCELLED'};throw e}
 // Confirmed adoption cannot be rolled back by a late dismissal or render failure.
 if(!closed){try{await show('DONE','SAM '+result.version+' 已確認安裝。請關閉此頁繼續。')}catch(e){console.error('PROGRESS_AFTER_COMMIT '+String(e));result={...result,progressWarning:'PROGRESS_AFTER_COMMIT'}}await done}return result
}

function native(entry){const fm=FileManager.local(),cloud=FileManager.iCloud(),matches=[[fm,'local'],[cloud,'icloud']].filter(([f])=>entry===f.joinPath(f.documentsDirectory(),'SAM.js'));must(matches.length===1,'ENTRY_UNKNOWN');const [ef,storage]=matches[0];must(ef.fileExists(entry),'ENTRY_MISSING');const fingerprint=sha256Hex(Array.from(ef.read(entry).getBytes()));
 const p={documents:fm.documentsDirectory(),entry:{path:entry,storage},entryValid:()=>ef.fileExists(entry)&&sha256Hex(Array.from(ef.read(entry).getBytes()))===fingerprint,
 join:(a,b)=>fm.joinPath(a,b),exists:x=>fm.fileExists(x),isDir:x=>fm.isDirectory(x),list:x=>fm.listContents(x),mkdir:x=>fm.createDirectory(x,false),read:x=>Array.from(fm.read(x).getBytes()),readText:x=>fm.readString(x),write:(x,b)=>fm.write(x,Data.fromBytes(b)),writeText:(x,s)=>fm.writeString(x,s),copy:(a,b)=>fm.copy(a,b),remove:x=>fm.remove(x),encode:s=>Array.from(Data.fromString(s).getBytes()),decode:b=>Data.fromBytes(b).toRawString('UTF-8'),load:x=>importModule(x),nonce:()=>UUID.string().replace(/-/g,'').toLowerCase(),schedule:(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()},
 request:async(u,accept)=>{const r=new Request(u);r.headers={'Accept':accept,'User-Agent':'SAM-L3-loader'};r.allowInsecureRequest=false;r.timeoutInterval=4;r.onRedirect=v=>finalOK(u,v.url,accept)?v:null;const d=await r.load();return {status:r.response.statusCode,url:r.response.url,bytes:Array.from(d.getBytes())}},
 withProgress:work=>withProgress(p,work),approve:async(t,old)=>{const a=new Alert();a.title=old?'SAM 更新':'SAM 初次安裝';a.message=`${t.channel}\n${old||'未安裝'} → ${t.version}\n${t.repository}\nCommit ${t.buildCommit}\nRelease ${t.releaseId} / Asset ${t.asset.id}\nSHA-256 ${t.asset.sha256}`;a.addAction('確認');a.addCancelAction('取消');return await a.presentAlert()===0}};return p
}
async function main(entry){const a=new Alert();a.title='SAM';a.message='選擇版本通道。正式通道優先；檢查來源最多等待四秒。若測試版曾黑畫面，可直接檢查測試 SAM 更新。';a.addAction('正式');a.addAction('測試');a.addAction('檢查測試 SAM 更新');a.addCancelAction('離開');const i=await a.presentAlert();if(i<0)return;const p=native(entry),ch=i===0?'official':'test',r=await createLoader(p,ch).launch({updateOnly:i===2});if(r.status==='EXIT')return;const b=new Alert();b.title='SAM '+r.status;b.message=r.status==='UPDATED'?'已確認新版 '+r.version+'，請重新開啟 SAM。'+(r.progressWarning?' 更新進度畫面回饋異常。':''):r.status==='NO_RELEASE'?'此通道尚無相容的 SAM 發行版本。':'未修改已確認版本。';b.addAction('OK');await b.presentAlert()}
module.exports={native,main,withProgress,progressHTML};

}};const cache={};function req(id){id=id.replace(/^\.\//, "");if(cache[id])return cache[id].exports;if(!modules[id])throw Error("MODULE_NOT_FOUND");const m={exports:{},filename:outer.filename};cache[id]=m;modules[id](m,m.exports,req);return m.exports;}
return req("native").main(outer.filename).catch(async e=>{console.error(String(e));const a=new Alert();a.title="SAM SAFE_STOP";a.message=(e.message==="NETWORK_TIMEOUT"?"NETWORK_TIMEOUT：網路未能及時回應，未切換版本，請重試。":String(e.message))+"\n保留原件，不清鎖；必要時由官方安裝管道處理。";a.addAction("OK");await a.presentAlert()}).finally(()=>Script.complete());
})(module);
