const SAM_ENTRY_ID="51867fb0c3f232654051ac4bc2888ab59cb3df02d776a1ac9d88a7dad63e404f";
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

},"./ui":(module,exports,require)=>{
'use strict';
// One surface across handoffs. No unrelated GUI lab, raw diagnostic data or
// financial operations in the Manager. A verified first render is the witness.
const UI_ORIGIN='https://sam-l11-ui.invalid';
const HTML="<!doctype html><html lang=\"zh-Hant\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline'\"><style>:root{color-scheme:light dark;--bg:#fff;--fg:#1c1c1e;--muted:#68686e;--line:#e5e5ea;--soft:#f2f3f5;--blue:#1767c2;--warn:#a33b29}@media(prefers-color-scheme:dark){:root{--bg:#151517;--fg:#f5f5f7;--muted:#b0b0b6;--line:#3a3a3c;--soft:#27272a;--blue:#8cbfff;--warn:#ff999e}}*{box-sizing:border-box}body{font:16px -apple-system,system-ui,sans-serif;margin:0 auto;padding:24px 20px;max-width:600px;background:var(--bg);color:var(--fg)}header{display:flex;align-items:center;gap:8px;justify-content:space-between}h2{font-size:28px;margin:0}small{color:var(--muted);font-size:12px}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:10px 0}#message:empty{display:none}button{border:0;background:var(--soft);color:var(--fg);font:inherit;min-height:44px;padding:8px 12px;border-radius:10px;cursor:pointer}button:disabled{opacity:.4}button.primary{color:var(--blue);font-weight:600}button.plain{background:transparent;color:var(--blue)}.entry{border-top:1px solid var(--line);padding:14px 0}.row{display:flex;gap:8px;align-items:center}.info{flex:1;min-width:0;overflow-wrap:anywhere}.info strong,.info small{display:block}.info small{margin-top:4px}.warn{color:var(--warn)}details{margin-top:6px}summary{color:var(--muted);cursor:pointer;list-style:none;text-align:right;min-height:36px;line-height:36px}summary::-webkit-details-marker{display:none}.secondary{display:flex;gap:8px;flex-wrap:wrap}.secondary button{flex:1}.generic button{display:block;width:100%;margin:8px 0}.note{font-size:12px;color:var(--muted);margin:8px 0 18px}</style><body><header><h2 id=\"title\"></h2><div id=\"top\"></div></header><p id=\"message\"></p><div id=\"actions\"></div><script>let event=\"\",stamp=\"\";const $=id=>document.getElementById(id);function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}function button(key,label,short,cls){const b=el('button',short||label,cls);b.setAttribute('aria-label',label);b.onclick=()=>{if(!event){event=stamp+\":\"+key;for(const x of document.querySelectorAll('button'))x.disabled=true}};return b}window.render=f=>{event=\"\";stamp=f.id;$('title').textContent=f.title;const a=$('actions'),top=$('top'),msg=$('message');a.replaceChildren();top.replaceChildren();a.className=f.menu?'':'generic';msg.textContent=f.menu?'':f.message;if(!f.menu){for(const [key,label] of f.actions)a.append(button(key,label));return 'RENDERED:'+stamp}const m=f.menu;const check=f.actions.find(x=>x[0]==='check');if(check)top.append(button(...check,'↻','plain'));a.append(el('p','v'+m.version+' · Test · 僅供合成帳本驗收','note'));if(m.remoteState!=='已檢查'&&m.remoteState!=='尚未檢查')a.append(el('p',m.remoteState,'warn'));const used=new Set(['check']);for(const item of m.rows){const section=el('section',undefined,'entry'),row=el('div',undefined,'row'),info=el('div',undefined,'info');info.append(el('strong',item.name),el('small',item.status,item.warning?'warn':''));row.append(info);const actions=f.actions.filter(x=>['deploy-','open-','remove-'].some(prefix=>x[0]===prefix+item.id));for(const x of actions)used.add(x[0]);const deploy=actions.find(x=>x[0].startsWith('deploy-')),open=actions.find(x=>x[0].startsWith('open-')),primary=deploy&&!deploy[1].startsWith('重新安裝')?deploy:open;const short=x=>x[1].split(' ')[0];if(primary)row.append(button(...primary,short(primary),'primary'));section.append(row);const more=actions.filter(x=>x!==primary);if(more.length){const d=el('details'),s=el('summary','更多 ⋯'),b=el('div',undefined,'secondary');for(const x of more)b.append(button(...x,x[0].startsWith('remove-')?'移除（保留資料）':short(x)));d.append(s,b);section.append(d)}a.append(section)}for(const x of f.actions.filter(x=>!used.has(x[0])))a.append(button(...x));if(!m.rows.length)a.append(el('p','點擊右上角檢查更新。','note'));return 'RENDERED:'+stamp};window.take=()=>{const e=event;event=\"\";return e};</script></body></html>";
function createNativeUI({WebView,schedule,}){
 let w=null,live=true,presentation=null,failed=null,seq=0;
 const sleep=ms=>new Promise(r=>schedule(ms,r));
 const open=()=>live&&!failed;
 const bounded=async fn=>{let stop;try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{stop=schedule(5000,()=>reject(Error('UI_TIMEOUT')))})])}finally{stop?.()}};
 async function prepare(){if(w)return open();w=new WebView();w.shouldAllowRequest=x=>{const u=typeof x==='string'?x:x?.url;return u===UI_ORIGIN||u===UI_ORIGIN+'/'||u==='about:blank'};await bounded(()=>w.loadHTML(HTML,UI_ORIGIN+'/'));if(!open())return false;presentation=Promise.resolve(w.present(false)).then(()=>{live=false},e=>{failed=e;live=false});await sleep(250);return open()}
 async function frame(title,message,actions,menu){if(!await prepare()||!open())return null;const id=String(++seq);const data={id,title,message:String(message),actions,...(menu?{menu}:{})};const result=await bounded(()=>w.evaluateJavaScript('window.render('+JSON.stringify(data).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+')',false));if(!open())return null;if(result!=='RENDERED:'+id)throw Error('UI_RENDER_WITNESS');return {id,actions}}
 async function choose(f){if(!f)return null;while(open()){const v=await bounded(()=>w.evaluateJavaScript('window.take()',false));if(!open())return null;if(typeof v!=='string')throw Error('UI_EVENT_TYPE');if(v){const [id,key,...extra]=v.split(':');if(id===f.id&&!extra.length&&f.actions.some(x=>x[0]===key))return key}await sleep(150)}return null}
 return {open,frame,choose,async finish(){if(presentation)await presentation}};
}
module.exports={createNativeUI,HTML};

},"./installer":(module,exports,require)=>{
'use strict';
const {runtime}=require('./runtime'),{temporaryRuntime}=require('./temporary-installer'),{eq}=require('./source'),{createNativeUI}=require('./ui');const need=(x,m)=>{if(!x)throw Error(m)};
async function install(e,ch){need(e.config?.runsInApp&&!e.config?.runsInWidget,'INSTALLER_APP_ONLY');const temporary=!e.module.filename.endsWith('/SAM.js');const {dep,remote,guard,cleanup,name}=temporary?temporaryRuntime(e,ch):runtime({...e,installing:true},ch);
 const ui=createNativeUI({WebView:e.WebView,schedule:(ms,fn)=>{const t=e.Timer.schedule(ms,false,fn);return ()=>t.invalidate()}});const frame=(message,actions=[])=>ui.frame('SAM Installer｜Test',message,actions),result=async message=>ui.choose(await frame(message,[['ok','完成']]));
 try{await frame('正在檢查可信 Catalog 與發布來源…\n關閉頁面即可取消，尚未寫入任何程式。');if(!ui.open())return;
 const list=await remote.catalog();if(!ui.open())return;const a=list.find(x=>x.id==='sam');need(a,'SAM_ROOT');if(temporary)need(!list.some(x=>x.file.toLowerCase()===name.toLowerCase()),'INSTALLER_NAME_RESERVED');const local=dep.status(a);if(temporary)need(local.state!=='unknown','TEST_TARGET_UNVERIFIED');if(local.state==='pending')need(local.recoverable,'INTENT_UNKNOWN');const t=local.state==='pending'?local.target:await remote.latest(a);if(!ui.open())return;need(t,'NO_RELEASE');
 const repair=local.state==='pending'&&local.repairable;const msg=(local.state==='pending'?'恢復':'安裝')+' SAM '+t.version+'\n'+t.repo+'｜Test\n'+(repair?'目前程式與交易紀錄不一致。已驗證候選及原件備份；請確認其他 SAM/App/Widget 均停止，明確同意以固定候選修復程式（不變更帳本）。':(temporary?'安裝完整 SAM.js，驗證後刪除一次性腳本；保留其他 App 與資料。':'將一次性 Installer 替換為完整 SAM.js，保留所有 App 與資料。'))+'\n勿使用真實財務資料。';
 if(await ui.choose(await frame(msg,[['yes','確認'],['no','取消']]))!=='yes'||!ui.open()){if(ui.open())await result('已取消，未寫入程式。');return}
 await frame('正在重新核對固定來源與下載程式…\n關閉頁面可取消。');if(!ui.open())return;const current=(await remote.catalog()).find(x=>x.id==='sam');if(!ui.open())return;need(current&&eq(current,a),'CATALOG_CHANGED');if(local.state!=='pending'){const latest=await remote.latest(current);if(!ui.open())return;need(latest&&eq(latest,t),'RELEASE_CHANGED')}
 const bytes=await remote.fetch(current,t);if(!ui.open())return;await frame('已驗證完整性，準備提交固定程式。');if(!ui.open())return;guard();dep.deploy(a,t,bytes,{confirmed:true,expectedSnapshot:local.snapshot,...(repair?{repairObserved:local.observed}:{})});if(temporary)cleanup(a,t);if(ui.open())await result('安裝完成：SAM '+t.version+'。'+(temporary?'一次性腳本已清除，請開啟 SAM。':'請關閉 Installer，重新開啟 SAM。'));
 }catch(err){if(ui.open())await result('停止：'+err.message+'。如交易未完成，請先核對實際狀態，勿盲目重送。')}finally{await ui.finish()}}
module.exports={install};

}};
const cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}
const env={module,FileManager,Data,Request,Alert,WebView,Timer,Safari,Script,config,entryId:SAM_ENTRY_ID};await require("./installer").install(env,"test").catch(async e=>{const a=new Alert();a.title="安全停止";a.message=String(e.message);a.addAction("關閉");await a.presentAlert()}).finally(()=>Script.complete());
