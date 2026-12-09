const SAM_ENTRY_ID="d04ed6ae898d13e0facfedd37bbbd855fa1559aa504b4c7687a2b5cd0043883d";
const modules={"./sha256":(module,exports,require)=>{
'use strict';
// SHA-256 over exact byte arrays, no Node dependency.
const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const R=(x,n)=>(x>>>n)|(x<<(32-n));
function sha256(bytes){const a=Array.from(bytes);if(a.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('BYTES');const len=a.length*8;a.push(128);while(a.length%64!==56)a.push(0);const hi=Math.floor(len/4294967296),lo=len>>>0;for(const word of [hi,lo])for(let s=24;s>=0;s-=8)a.push((word>>>s)&255);const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Int32Array(64);for(let j=0;j<a.length;j+=64){for(let i=0;i<16;i++){const k=j+i*4;w[i]=a[k]<<24|a[k+1]<<16|a[k+2]<<8|a[k+3]}for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(R(x,7)^R(x,18)^(x>>>3))+w[i-7]+(R(y,17)^R(y,19)^(y>>>10)))|0}let [A,B,C,D,E,F,G,H]=h;for(let i=0;i<64;i++){const t1=(H+(R(E,6)^R(E,11)^R(E,25))+((E&F)^(~E&G))+K[i]+w[i])|0,t2=((R(A,2)^R(A,13)^R(A,22))+((A&B)^(A&C)^(B&C)))|0;H=G;G=F;F=E;E=(D+t1)|0;D=C;C=B;B=A;A=(t1+t2)|0}for(const [i,x] of [A,B,C,D,E,F,G,H].entries())h[i]=(h[i]+x)|0}return h.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('')}
module.exports={sha256};

},"./source":(module,exports,require)=>{
'use strict';
const {sha256}=require('./sha256');
const URL='https://s10459020.github.io/SAM/catalog.json', CONTRACT='scriptable-script/v1', OWNER='s10459020', MAX=262144;
const need=(x,m)=>{if(!x)throw Error(m)},hex=(x,n)=>typeof x==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(x),pos=x=>Number.isSafeInteger(x)&&x>0;
const version=x=>typeof x==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(x)&&x.split('.').every(n=>Number.isSafeInteger(+n));
const cmp=(a,b)=>{const A=a.split('.').map(Number),B=b.split('.').map(Number);for(let i=0;i<3;i++)if(A[i]!==B[i])return Math.sign(A[i]-B[i]);return 0};
const canon=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canon).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
const eq=(a,b)=>canon(a)===canon(b), CDN=/^https:\/\/(release-assets\.githubusercontent\.com|objects\.githubusercontent\.com)\//;
function validateCatalog(c,ch){need(c?.schema==='sam-catalog/v1'&&['test','official'].includes(ch)&&Array.isArray(c.apps)&&c.apps.length<=100,'CATALOG');const ids=new Set(),files=new Set(),repos=new Set();for(const a of c.apps){need(a&&/^[a-z][a-z0-9-]{0,63}$/.test(a.id)&&typeof a.name==='string'&&a.name.length>0&&a.name.length<=80&&/^[A-Za-z][A-Za-z0-9_-]{0,63}\.js$/.test(a.file)&&/^s10459020\/[A-Za-z0-9_-]{1,100}$/.test(a.repo)&&pos(a.repoId)&&a.contract===CONTRACT&&Array.isArray(a.channels)&&a.channels.length>0&&new Set(a.channels).size===a.channels.length&&a.channels.every(x=>['test','official'].includes(x)),'CATALOG_ENTRY');need(!ids.has(a.id)&&!files.has(a.file.toLowerCase())&&!repos.has(a.repoId),'CATALOG_DUPLICATE');ids.add(a.id);files.add(a.file.toLowerCase());repos.add(a.repoId)}const a=c.apps.find(x=>x.id==='sam');need(a?.file==='SAM.js'&&a.repo===OWNER+'/SAM'&&a.repoId===1483096369&&a.channels.includes(ch),'SAM_ROOT');return c.apps.filter(x=>x.channels.includes(ch));}
function nativeTransport({Request,Data}){return {decode:b=>Data.fromBytes(Array.from(b)).toRawString(),hash:sha256,async request(url,binary){const r=new Request(url);r.headers=binary?{'Accept':'application/octet-stream','Cache-Control':'no-cache'}:{'Accept':'application/json','Cache-Control':'no-cache','X-GitHub-Api-Version':'2022-11-28'};r.timeoutInterval=25;r.onRedirect=n=>binary&&CDN.test(n.url)?n:null;const b=await r.load();return {status:r.response?.statusCode,url:r.response?.url,bytes:b?.getBytes()}}}}
function source(transport,ch){async function bytes(url,binary,max){const r=await transport.request(url,binary);need(r&&r.status===200&&(r.url===url||binary&&CDN.test(r.url))&&r.bytes&&pos(r.bytes.length)&&r.bytes.length<=max,'HTTP');return r.bytes}const get=async(u,max=1048576)=>JSON.parse(transport.decode(await bytes(u,false,max)));const catalog=async()=>validateCatalog(await get(URL,65536),ch);
 const api=a=>'https://api.github.com/repos/'+a.repo,stem=a=>a.id+'-scriptable-'+ch,download=(a,tag,name)=>'https://github.com/'+a.repo+'/releases/download/'+tag+'/'+name;
 async function repo(a){const r=await get('https://api.github.com/repositories/'+a.repoId);need(r.id===a.repoId&&r.full_name===a.repo&&r.private===false,'REPO')}
 function asset(a,r,name,max){const v=r.assets.filter(x=>x.name===name);need(v.length===1,'ASSET_UNIQUE');const x=v[0];need(pos(x.id)&&x.url===api(a)+'/releases/assets/'+x.id&&x.browser_download_url===download(a,r.tag_name,name)&&x.state==='uploaded'&&pos(x.size)&&x.size<=max&&typeof x.digest==='string'&&x.digest.startsWith('sha256:')&&hex(x.digest.slice(7),64),'ASSET');return {id:x.id,name,bytes:x.size,sha256:x.digest.slice(7)}}
 function parse(a,r){need(pos(r.id)&&r.draft===false&&r.prerelease===(ch==='test')&&typeof r.published_at==='string'&&r.published_at.length&&r.tag_name.startsWith(stem(a)+'-v')&&hex(r.target_commitish,40)&&Array.isArray(r.assets),'RELEASE');const v=r.tag_name.slice((stem(a)+'-v').length);need(version(v),'VERSION');const script=asset(a,r,a.file,MAX),manifest=asset(a,r,'manifest.json',8192);need(script.id!==manifest.id,'ASSET_ID');return {appId:a.id,file:a.file,repo:a.repo,repoId:a.repoId,channel:ch,contract:CONTRACT,version:v,commit:r.target_commitish,tag:r.tag_name,releaseId:r.id,script,manifest}}
 async function latest(a){await repo(a);const all=[];let done=false;for(let p=1;p<=10;p++){const rs=await get(api(a)+'/releases?per_page=30&page='+p);need(Array.isArray(rs)&&rs.length<=30,'LIST');for(const r of rs)if(r.draft!==true&&typeof r.tag_name==='string'&&r.tag_name.startsWith(stem(a)+'-v'))all.push(parse(a,r));if(rs.length<30){done=true;break}}need(done&&new Set(all.map(t=>t.version)).size===all.length,'LIST');all.sort((a,b)=>cmp(b.version,a.version));return all[0]??null}
 async function fetch(a,t){await repo(a);const r=parse(a,await get(api(a)+'/releases/'+t.releaseId));need(eq(r,t),'TARGET_DRIFT');const ref=await get(api(a)+'/git/ref/tags/'+t.tag,8192);need(ref.ref==='refs/tags/'+t.tag&&ref.object?.type==='commit'&&ref.object.sha===t.commit,'TAG');const exact=async(x,max)=>{const b=await bytes(download(a,t.tag,x.name),true,max);need(b.length===x.bytes&&transport.hash(b)===x.sha256,'HASH');return b};const m=JSON.parse(transport.decode(await exact(t.manifest,8192)));need(eq(m,{schema:CONTRACT,appId:a.id,file:a.file,channel:ch,version:t.version,commit:t.commit,bytes:t.script.bytes,sha256:t.script.sha256}),'MANIFEST');return await exact(t.script,MAX)}
 return {catalog,latest,fetch};}
module.exports={source,nativeTransport,validateCatalog,cmp,version,eq,URL,CONTRACT};

},"./script-body":(module,exports,require)=>{
'use strict';
// Only recognize the platform's three ASCII icon metadata comment lines.
// No arbitrary comment removal, trimming, newline conversion or executable changes.
const ICON=/^\/\/ Variables used by Scriptable\.\r?\n\/\/ These must be at the very top of the file\. Do not edit\.\r?\n\/\/ icon-color: [a-z0-9-]{1,64}; icon-glyph: (?:[a-z0-9-]{1,64}|sf:(?=[a-z0-9.-]{1,96};)[a-z0-9-]+(?:\.[a-z0-9-]+)*);\r?\n(?:\r?\n)?/;
function body(raw){return raw.replace(ICON,'')}
function verify(raw,id,name,hashText){const code=body(raw),prefix='const '+name+'="',marker=prefix+id+'";\n';if(!code.startsWith(marker))throw Error(name.replace('_ENTRY_ID','')+'_EXECUTION_CHANGED:'+(code.startsWith(prefix)?'MARKER_ID':'MARKER_MISSING'));const observed=hashText(prefix+'0'.repeat(64)+'";\n'+code.slice(marker.length));if(observed!==id)throw Error(name.replace('_ENTRY_ID','')+'_EXECUTION_CHANGED:BODY_DIGEST:'+observed.slice(0,12));return code}
module.exports={body,verify};

},"./deploy":(module,exports,require)=>{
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
 // Receipt ownership may ignore only the recognized icon-comment prefix; all transaction snapshots and writes still use raw bytes.
 function receiptMatches(b,r){if(b===null||!r?.script)return false;if(r.script.bytes===b.length&&r.script.sha256===digest(b))return true;try{const raw=io.decode(b);if(digest(io.encode(raw))!==digest(b))return false;const plain=body(raw);if(plain===raw)return false;const bytes=io.encode(plain);return r.script.bytes===bytes.length&&r.script.sha256===digest(bytes)}catch{return false}}
 const validIntent=(v,a)=>v&&v.schema==='sam-deploy-intent/v2'&&owned(v.target,a)&&v.target.channel===channel&&version(v.target.version)&&v.target.script?.sha256===v.next&&hex(v.next)&&(v.old===null||hex(v.old));
 function snapshot(a){const p=check(a);return {entry:digest(read(p)),backup:digest(read(p+'.backup')),stage:digest(read(p+'.stage')),receipt:digest(read(p+'.receipt')),intent:digest(read(p+'.intent'))}}
 function status(a){const p=check(a),b=read(p),r=json(p+'.receipt'),observedSnapshot=snapshot(a);if(io.exists(p+'.intent')){const pending=json(p+'.intent'),valid=validIntent(pending,a),observed=digest(b);return {snapshot:observedSnapshot,state:'pending',recoverable:valid,version:valid?pending.target.version:undefined,target:valid?pending.target:null,observed,repairable:valid&&channel==='test'&&observed!==pending.old&&observed!==pending.next&&digest(read(p+'.stage'))===pending.next&&(pending.old===null?!io.exists(p+'.backup'):digest(read(p+'.backup'))===pending.old)}}
  if(b===null)return {snapshot:observedSnapshot,state:'absent'};if(owned(r,a)&&r.channel===channel&&version(r.version)&&receiptMatches(b,r))return {snapshot:observedSnapshot,state:'known',version:r.version,target:r};return {snapshot:observedSnapshot,state:'unknown'}}
 let busy=false;
 function guarded(fn){need(!busy,'BUSY');busy=true;try{return fn()}finally{busy=false}}
 function deploy(a,t,b,{confirmed=false,repairObserved=undefined,expectedSnapshot=undefined}={}){if(!confirmed)return 'CANCELLED';return guarded(()=>{
  need(owned(t,a)&&t.channel===channel&&version(t.version)&&b.length>0&&b.length<=262144&&b.length===t.script?.bytes&&hex(t.script?.sha256)&&digest(b)===t.script.sha256,'NEW_PACKAGE');const code=io.decode(b);need(digest(io.encode(code))===digest(b),'SCRIPT_ENCODING');compile(code);
  if(expectedSnapshot!==undefined)need(eq(snapshot(a),expectedSnapshot),'CONFIRMATION_STALE');
  const p=check(a),backup=p+'.backup',stage=p+'.stage',receipt=p+'.receipt',intent=p+'.intent',next=digest(b),prior=json(receipt),old=read(p),observed=digest(old),pending=json(intent);
  if(io.exists(receipt)){
   if(prior===null){need(channel==='test'&&validIntent(pending,a)&&eq(pending.target,t)&&observed===next&&(pending.old===null?!io.exists(backup):digest(read(backup))===pending.old),'RECEIPT_UNKNOWN')}
   else{need(owned(prior,a)&&version(prior.version)&&hex(prior.script?.sha256),'RECEIPT_UNKNOWN');need(prior.channel===channel,'CHANNEL_CONFLICT');need(cmp(t.version,prior.version)>=0,'DOWNGRADE');if(prior.version===t.version)need(eq(prior,t),'REMOTE_DRIFT')}
  }
  let retained=observed;
  if(io.exists(intent)){
   need(validIntent(pending,a),'INTENT_UNKNOWN');need(eq(pending.target,t)&&pending.next===next,'RECOVERY_TARGET');retained=pending.old;
   // Known original or known candidate can be resumed. Unexpected bytes may be a torn write OR another writer.
   // Only known same-transaction output plus retained original is eligible for automatic continuation.
   if(observed!==retained&&observed!==next){need(channel==='test'&&repairObserved!==undefined&&repairObserved===observed,'RECOVERY_REQUIRED');need(digest(read(stage))===next,'STAGE_CHANGED');need(retained===null?!io.exists(backup):digest(read(backup))===retained,'BACKUP_REQUIRED')}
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
  put(stage,b);const transaction={schema:'sam-deploy-intent/v2',target:t,old:retained,next};obj(intent,transaction);
  check(a);need(eq(json(intent),transaction),'INTENT_CHANGED');need(digest(read(p))===observed,'CHANGED');need(digest(read(stage))===next,'STAGE_CHANGED');if(retained!==null)need(digest(read(backup))===retained,'BACKUP_CHANGED');
  try{if(observed!==next){io.replace(stage,p);need(digest(read(p))===next,'READBACK')}else rm(stage);
   need(digest(read(p))===next,'READBACK');if(retained!==null)need(digest(read(backup))===retained,'BACKUP_CHANGED');need(eq(json(intent),transaction),'INTENT_CHANGED');obj(receipt,t);need(digest(read(p))===next,'READBACK');rm(intent);return 'DEPLOYED';
  }catch(e){throw Error('DEPLOYMENT_UNKNOWN:'+String(e.message||e))}
 })}
 function remove(a,confirmed,expectedSnapshot){if(!confirmed)return 'CANCELLED';return guarded(()=>{need(a.id!=='sam','REMOVE_SAM');if(expectedSnapshot!==undefined)need(eq(snapshot(a),expectedSnapshot),'CONFIRMATION_STALE');const p=check(a);need(!io.exists(p+'.intent'),'RECOVERY_REQUIRED');const r=json(p+'.receipt');if(io.exists(p+'.receipt')){need(owned(r,a)&&r.channel===channel,'CHANNEL_CONFLICT')}else need(!io.exists(p+'.backup')&&!io.exists(p+'.stage'),'UNOWNED_SIDECAR');rm(p);for(const x of ['.receipt','.backup','.stage'])rm(p+x);return 'REMOVED'})}
 return {status,deploy,remove};}
function nativeIO(fm,dir,Data){const p=n=>fm.joinPath(dir,n),bytes=n=>{const d=fm.read(p(n));need(d,'READ');return d};return {exists:n=>fm.fileExists(p(n)),isFile:n=>!fm.isDirectory(p(n)),read:n=>bytes(n).getBytes(),write:(n,b)=>fm.write(p(n),Data.fromBytes(Array.from(b))),replace:(a,b)=>{const d=bytes(a),expected=sha256(d.getBytes());fm.write(p(b),d);need(sha256(bytes(b).getBytes())===expected,'REPLACE_READBACK');fm.remove(p(a));need(!fm.fileExists(p(a)),'STAGE_CLEANUP')},remove:n=>fm.remove(p(n)),decode:b=>Data.fromBytes(Array.from(b)).toRawString(),encode:s=>Data.fromString(s).getBytes(),existsCase:n=>fm.listContents(dir).some(x=>x.toLowerCase()===n.toLowerCase()),caseConflict:n=>fm.listContents(dir).some(x=>x!==n&&x.toLowerCase()===n.toLowerCase())}}
module.exports={deployment,nativeIO};

},"./runtime":(module,exports,require)=>{
'use strict';
const {source,nativeTransport}=require('./source'),{deployment,nativeIO}=require('./deploy'),{sha256}=require('./sha256'),{verify}=require('./script-body');
const need=(x,m)=>{if(!x)throw Error(m)},ASYNC=Object.getPrototypeOf(async function(){}).constructor;
function runtime(e,ch){const {FileManager,Data,module,Request}=e;const roots=[FileManager.local(),FileManager.iCloud()];const matches=roots.filter(f=>f.joinPath(f.documentsDirectory(),'SAM.js')===module.filename&&f.fileExists(module.filename));need(matches.length===1,'SAM_PATH');const fm=matches[0],dir=fm.documentsDirectory();const other=roots.find(f=>f.documentsDirectory()!==dir);need(other,'ROOT_ID');const checkRoot=()=>{const names=fm.listContents(dir);need(fm.fileExists(module.filename)&&!fm.isDirectory(module.filename)&&names.includes('SAM.js')&&!names.some(n=>n!=='SAM.js'&&n.toLowerCase()==='sam.js'),'SAM_PATH');need(!other.listContents(other.documentsDirectory()).some(n=>['sam.js','sam.js.backup','sam.js.stage','sam.js.receipt','sam.js.intent'].includes(n.toLowerCase())),'ROOT_CONFLICT')};checkRoot();const baseDep=deployment({io:nativeIO(fm,dir,Data),other:nativeIO(other,other.documentsDirectory(),Data),channel:ch,compile:code=>new ASYNC(code)});const entry=fm.read(module.filename);need(entry,'SAM_READ');const entryId=e.entryId;need(typeof entryId==='string'&&/^[a-f0-9]{64}$/.test(entryId),'SAM_EXECUTION_ID');const code=entry.toRawString();const bytes=entry.getBytes();need(sha256(Data.fromString(code).getBytes())===sha256(bytes),'SAM_ENTRY_ENCODING');verify(code,entryId,'SAM_ENTRY_ID',x=>sha256(Data.fromString(x).getBytes()));const start=sha256(bytes);const guard=()=>{checkRoot();const now=fm.read(module.filename);need(now&&sha256(now.getBytes())===start,'SAM_ENTRY_CHANGED')};const allowed=(a,installer=false)=>{guard();const x=baseDep.status(a);return x.state==='known'||x.state==='absent'||x.state==='pending'&&x.recoverable||installer&&a.id==='sam'&&a.file==='SAM.js'&&x.state==='unknown'&&x.snapshot.entry===start};const dep={status:a=>baseDep.status(a),canDeploy:a=>allowed(a,e.installing===true),deploy(a,t,b,o){need(allowed(a,e.installing===true),'TEST_TARGET_UNVERIFIED');return baseDep.deploy(a,t,b,o)},remove(a,confirmed,snapshot){guard();need(baseDep.status(a).state==='known','TEST_TARGET_UNVERIFIED');return baseDep.remove(a,confirmed,snapshot)}};return {dep,remote:source(nativeTransport({Request,Data}),ch),fm,guard};}
async function alert(e,title,message,confirm=false){const a=new e.Alert();a.title=title;a.message=message;a.addAction(confirm?'確認':'完成');if(confirm)a.addCancelAction('取消');return await a.presentAlert()===0}
module.exports={runtime,alert};

},"./temporary-installer":(module,exports,require)=>{
'use strict';
// Temporary installer: the product filename is fixed; the executing installer filename is not.
const {source,nativeTransport,eq}=require('./source'),{deployment,nativeIO}=require('./deploy'),{sha256}=require('./sha256'),{verify}=require('./script-body');
const need=(x,m)=>{if(!x)throw Error(m)},ASYNC=Object.getPrototypeOf(async function(){}).constructor;
function temporaryRuntime(e,ch){
 const {FileManager,Data,module,Request}=e,self=module.filename;
 need(typeof self==='string'&&self.startsWith('/')&&self.endsWith('.js'),'INSTALLER_PATH');
 const name=self.slice(self.lastIndexOf('/')+1);need(name.length>3&&!/[\/\\\x00-\x1f]/.test(name)&&name.toLowerCase()!=='sam.js','INSTALLER_NAME');
 const roots=[FileManager.local(),FileManager.iCloud()],dirs=roots.map(f=>f.documentsDirectory());
 need(dirs.every(d=>typeof d==='string'&&d.startsWith('/')&&d!=='/')&&dirs[0]!==dirs[1],'ROOT_ID');
 const matches=roots.filter((f,i)=>f.joinPath(dirs[i],name)===self&&f.fileExists(self)&&!f.isDirectory(self));need(matches.length===1,'INSTALLER_PATH');
 const fm=matches[0],dir=fm.documentsDirectory(),other=roots.find(f=>f!==fm),otherDir=other.documentsDirectory();
 const entry=fm.read(self);need(entry,'INSTALLER_READ');const original=sha256(entry.getBytes()),code=entry.toRawString();
 need(sha256(Data.fromString(code).getBytes())===original,'INSTALLER_ENCODING');
 verify(code,e.entryId,'SAM_ENTRY_ID',x=>sha256(Data.fromString(x).getBytes()));
 const guard=()=>{need(fm.listContents(dir).includes(name)&&!fm.listContents(dir).some(n=>n!==name&&n.toLowerCase()===name.toLowerCase())&&!other.listContents(otherDir).some(n=>n.toLowerCase()===name.toLowerCase()),'INSTALLER_PATH_CONFLICT');need(fm.fileExists(self)&&!fm.isDirectory(self)&&sha256(fm.read(self).getBytes())===original,'INSTALLER_CHANGED')};
 guard();
 const base=deployment({io:nativeIO(fm,dir,Data),other:nativeIO(other,otherDir,Data),channel:ch,compile:s=>new ASYNC(s)});
 const dep={status:a=>{guard();need(a.id==='sam'&&a.file==='SAM.js','INSTALLER_TARGET');return base.status(a)},deploy(a,t,b,o){const x=this.status(a);need(x.state==='absent'||x.state==='known'||x.state==='pending'&&x.recoverable,'TEST_TARGET_UNVERIFIED');return base.deploy(a,t,b,o)}};
 const cleanup=(a,t)=>{guard();const s=base.status(a);need(s.state==='known'&&eq(s.target,t),'INSTALLER_TARGET_NOT_VERIFIED');fm.remove(self);need(!fm.fileExists(self),'INSTALLER_SELF_REMAINS')};
 return {dep,remote:source(nativeTransport({Request,Data}),ch),guard,cleanup,name};
}
module.exports={temporaryRuntime};

},"./setup-reset":(module,exports,require)=>{
'use strict';
const VERSION='1.0.0';
const need=(v,m)=>{if(!v)throw Error(m)};
const validName=n=>typeof n==='string'&&n.length>0&&n!=='.'&&n!=='..'&&!/[\/\\\x00-\x1f]/.test(n);
const path=p=>{need(typeof p==='string'&&p.startsWith('/')&&p!=='/'&&!/[\\\x00-\x1f]/.test(p),'INVALID_PATH');const v=p.replace(/\/+$/,'');need(v&&v.slice(1).split('/').every(validName),'INVALID_PATH');return v};
const inside=(p,r)=>p===r||p.startsWith(r+'/');
function scan(FileManager,filename){
 const self=path(filename),roots=[],errors=[],targets=[],seen=new Set();
 function add(fm,method,label){try{const p=path(fm[method]());need(fm.fileExists(p)&&fm.isDirectory(p),'無法存取');if(!roots.some(r=>r.p===p))roots.push({fm,p,label})}catch(e){errors.push(label+'：'+String(e.message||e))}}
 try{const fm=FileManager.local();for(const [m,l] of [['documentsDirectory','本機程式'],['libraryDirectory','本機資料'],['temporaryDirectory','暫存'],['cacheDirectory','快取']])add(fm,m,l)}catch(e){errors.push('本機：'+String(e.message||e))}
 try{add(FileManager.iCloud(),'documentsDirectory','iCloud 程式與資料')}catch(e){errors.push('iCloud：'+String(e.message||e))}
 const selfRoot=roots.find(r=>inside(self,r.p)&&self!==r.p);
 let selfFound=false;
 if(!selfRoot)errors.push('無法確認目前執行的 Setup 位置');
 function walk(r,dir){let names;try{names=r.fm.listContents(dir);need(Array.isArray(names),'LIST');}catch(e){errors.push(r.label+' / '+dir+'：'+String(e.message||e));return}
 for(const n of names.slice().sort()){if(!validName(n)){errors.push(r.label+'：無效檔名');continue}
 let p;try{p=path(r.fm.joinPath(dir,n));need(p===dir+'/'+n,'PATH_BOUNDARY')}catch(e){errors.push(r.label+'：'+String(e.message||e));continue}
 if(p===self){try{need(r.fm.fileExists(p)&&!r.fm.isDirectory(p),'SELF_NOT_FILE');selfFound=true}catch(e){errors.push(r.label+'：'+String(e.message||e))}continue}
 if(roots.some(x=>x.p===p))continue;
 if(self.startsWith(p+'/')||roots.some(x=>x.p.startsWith(p+'/'))){walk(r,p);continue}
 if(seen.has(p))continue;seen.add(p);targets.push({fm:r.fm,p,parent:dir,n,label:r.label+' / '+p.slice(r.p.length+1)})
 }}
 for(const r of roots)walk(r,r.p);
 if(!selfFound)errors.push('找不到目前執行的 Setup；不執行刪除');
 return {roots,targets,errors,self,selfFound}
}
const signature=s=>JSON.stringify({roots:s.roots.map(r=>r.p).sort(),targets:s.targets.map(t=>t.p).sort(),errors:s.errors.slice().sort(),self:s.self,selfFound:s.selfFound});
function execute(FileManager,filename,approved){
 const now=scan(FileManager,filename),removed=[],failed=[];
 const result=(status,a)=>({version:VERSION,status,removed,failed,remaining:a.targets.map(t=>t.label),errors:a.errors,retained:'目前執行的 Setup',notInspected:['Keychain','系統設定及未開放的應用程式資料']});
 if(!now.selfFound||signature(now)!==signature(approved))return result('STOPPED_CHANGED',now);
 for(const t of now.targets){try{need(t.p!==now.self&&!inside(now.self,t.p)&&!now.roots.some(r=>inside(r.p,t.p)),'PROTECTED');need(now.roots.some(r=>inside(t.p,r.p)&&t.p!==r.p),'BOUNDARY');if(t.fm.listContents(t.parent).includes(t.n))t.fm.remove(t.p);need(!t.fm.listContents(t.parent).includes(t.n),'仍存在');removed.push(t.label)}catch(e){failed.push(t.label+'：'+String(e.message||e))}}
 const after=scan(FileManager,filename);return result(failed.length||after.targets.length||after.errors.length?'PARTIAL':'CLEAN_FILES',after)
}

function selfRecord(F,filename){
 const self=path(filename),name=self.slice(self.lastIndexOf('/')+1),matches=[],seen=new Set();
 need(name.endsWith('.js'),'SELF_FILENAME');
 for(const get of [()=>F.local(),()=>F.iCloud()]){try{const fm=get(),root=path(fm.documentsDirectory());if(seen.has(root))continue;seen.add(root);if(fm.joinPath(root,name)===self&&fm.fileExists(self)&&!fm.isDirectory(self))matches.push({fm,self})}catch(e){}}
 need(matches.length===1,'請先儲存新腳本（不需更名），再執行。');
 const rec=matches[0],bytes=Array.from(rec.fm.read(self).getBytes());need(bytes.length>0,'SELF_READ');
 return {...rec,bytes}
}
function sameSelf(r){try{if(!r.fm.fileExists(r.self)||r.fm.isDirectory(r.self))return false;const b=Array.from(r.fm.read(r.self).getBytes());return b.length===r.bytes.length&&b.every((x,i)=>x===r.bytes[i])}catch(e){return false}}

module.exports={scan,execute,selfRecord,sameSelf,signature};

},"./setup":(module,exports,require)=>{
'use strict';
const {source,nativeTransport,eq}=require('./source'),{runtime}=require('./runtime'),{temporaryRuntime}=require('./temporary-installer'),{scan,execute,selfRecord,sameSelf,signature}=require('./setup-reset'),{verify}=require('./script-body'),{sha256}=require('./sha256');
const need=(x,m)=>{if(!x)throw Error(m)},ASYNC=Object.getPrototypeOf(async function(){}).constructor;
const HOME='https://s10459020.github.io/SAM/';
function self(e){const r=selfRecord(e.FileManager,e.module.filename),code=e.Data.fromBytes(r.bytes).toRawString();need(sha256(e.Data.fromString(code).getBytes())===sha256(r.bytes),'SELF_ENCODING');verify(code,e.entryId,'SAM_ENTRY_ID',s=>sha256(e.Data.fromString(s).getBytes()));return r}
async function message(e,title,text,action='完成'){const a=new e.Alert();a.title=title;a.message=text;a.addAction(action);await a.presentAlert()}
async function confirm(e,title,text,destructive=false){const a=new e.Alert();a.title=title;a.message=text;if(destructive)a.addDestructiveAction('確認清空');else a.addAction('確認');a.addCancelAction('取消');return await a.presentAlert()===0}
async function main(e){
 need(e.config?.runsInApp&&!e.config?.runsInWidget,'請在 Scriptable 內執行');
 need(!e.args?.queryParameters?.action,'不支援外部指定操作');
 const rec=self(e),F=e.FileManager,filename=e.module.filename,canonical=filename.endsWith('/SAM.js');
 const a=new e.Alert();a.title='Scriptable Setup';a.message='選擇操作。安裝不會清除帳本；清空會永久刪除其他 Scriptable 專案及 iCloud 檔案。';a.addAction('安裝／更新 SAM');a.addDestructiveAction('清空並重裝 SAM');a.addDestructiveAction('清空 Scriptable');a.addCancelAction('取消');const choice=await a.presentAlert();if(![0,1,2].includes(choice))return 'CANCELLED';
 const wipe=choice!==0,install=choice!==2,plan=wipe?scan(F,filename):null;
 if(wipe)need(plan.selfFound&&!plan.errors.length,'無法完整檢查本機及 iCloud；未清除任何檔案。');
 // Resolve and verify all installation bytes before authorizing destructive cleanup.
 const rt=()=>canonical?runtime({...e,installing:true},'test'):temporaryRuntime(e,'test');
 let r=install&&!wipe?rt():null,remote=r?.remote||(install?source(nativeTransport(e),'test'):null),app,target,bytes,prior;
 if(install){const list=await remote.catalog();app=list.find(x=>x.id==='sam');need(app,'SAM_ROOT');if(!canonical)need(!list.some(x=>x.file.toLowerCase()===filename.slice(filename.lastIndexOf('/')+1).toLowerCase()),'INSTALLER_NAME_RESERVED');prior=r?r.dep.status(app):null;if(prior){need(prior.state!=='unknown'||canonical,'TEST_TARGET_UNVERIFIED');if(prior.state==='pending')need(prior.recoverable,'INTENT_UNKNOWN')}
 target=prior?.state==='pending'?prior.target:await remote.latest(app);need(target,'NO_RELEASE');bytes=await remote.fetch(app,target);new ASYNC(e.Data.fromBytes(Array.from(bytes)).toRawString());}
 const detail=wipe?'永久刪除所有可存取的 Scriptable 程式及資料（'+plan.targets.length+' 個檔案／目錄），包含其他專案及 iCloud。先備份並停止其他執行。'+(install?'\n已驗證 SAM '+target.version+' 安裝原件；清空成功才安裝。':''):'安裝 SAM '+target.version+'（Test），保留其他程式與資料。';
 if(!await confirm(e,wipe?'確認清空':'安裝 SAM',detail,wipe))return 'CANCELLED';
 need(sameSelf(rec),'SELF_CHANGED');
 if(wipe){const current=scan(F,filename);need(signature(current)===signature(plan)&&!current.errors.length,'RESET_SCOPE_CHANGED');const result=execute(F,filename,plan);need(result.status==='CLEAN_FILES','清除未完整；保留 Setup，未安裝。');}
 if(!install){need(sameSelf(rec),'SELF_CHANGED');const last=scan(F,filename);need(last.selfFound&&!last.errors.length&&!last.targets.length,'RESET_REMAINDER');rec.fm.remove(rec.self);need(!rec.fm.fileExists(rec.self),'SELF_REMOVE_UNCONFIRMED');e.Safari.open(HOME);return 'CLEAN_FILES'}
 if(wipe)r=rt();
 const state=r.dep.status(app);
 if(!wipe)need(eq(state.snapshot,prior.snapshot),'CONFIRMATION_STALE');
 if(wipe)need(state.state==='absent'||canonical&&state.state==='unknown','RESET_TARGET_CHANGED');
 r.guard();r.dep.deploy(app,target,bytes,{confirmed:true,expectedSnapshot:state.snapshot,...(state.state==='pending'&&state.repairable?{repairObserved:state.observed}:{})});
 if(!canonical)r.cleanup(app,target);else{const done=r.dep.status(app);need(done.state==='known'&&eq(done.target,target),'SAM_READBACK')}
 await message(e,'安裝完成','SAM '+target.version+' 已驗證。請開啟 SAM；一次性工具已完成。','開啟 SAM');
 try{e.Safari.open('scriptable:///run/SAM')}catch(err){await message(e,'安裝完成','請從 Scriptable 清單開啟 SAM。')}
 return 'INSTALLED';
}
module.exports={main};

}};
const cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}
const e={module,FileManager,Data,Request,Alert,Script,Safari,config,args,entryId:SAM_ENTRY_ID};try{await require("./setup").main(e)}catch(err){const a=new Alert();a.title="Setup 停止";a.message=String(err.message||err)+"\n請核對現況後再執行；未驗證成功不主動刪除 Setup。";a.addAction("關閉");await a.presentAlert()}finally{Script.complete()}
