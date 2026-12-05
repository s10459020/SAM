"use strict";
// SAM-22 engineering candidate. API 1; package operations restricted to isolated test namespace.
const IDENTITY=Object.freeze({component:"updater",channel:"test",version:"0.1.2",buildCommit:"__BUILD_COMMIT__",api:1});
const must=(v,m)=>{if(!v)throw Error(m)};
const hex=(x,n)=>typeof x==="string"&&x.length===n&&/^[0-9a-f]+$/.test(x);
const id=x=>Number.isSafeInteger(x)&&x>0;
const ver=x=>typeof x==="string"&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(x)&&x.split(".").every(v=>Number.isSafeInteger(Number(v)));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function newer(a,b){const x=a.split(".").map(Number),y=b.split(".").map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false}
function describe(){return {...IDENTITY,filename:module.filename}}
function health(c){must(c&&c.component==="updater"&&c.channel==="test"&&c.api===1&&typeof c.nonce==="string"&&c.nonce&&c.expectedBuild===IDENTITY.buildCommit&&c.expectedVersion===IDENTITY.version,"UPDATER_HANDSHAKE");return {...describe(),nonce:c.nonce,healthy:true}}
function packageIntent(x){
 const keys=["component","channel","packageId","version","releaseId","assetId","sha256","bytes","api"];
 must(x&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k))&&["core","test-package","app"].includes(x.component)&&x.channel==="test"&&typeof x.packageId==="string"&&/^[a-z][a-z0-9-]{0,47}$/.test(x.packageId)&&(x.component==="core"?x.packageId==="sam-core":x.packageId!=="sam-core")&&ver(x.version)&&[x.releaseId,x.assetId,x.bytes].every(id)&&x.bytes<=131072&&hex(x.sha256,64)&&x.api===1,"PACKAGE_INTENT_REJECTED");
 return Object.freeze({...x});
}
const REPO="s10459020/SAM",API="https://api.github.com",PREFIX=API+"/repos/"+REPO,ROOT="SAM3-RoundA-test";
const assetUrl=i=>PREFIX+"/releases/assets/"+i;
const assetOK=(a,n,max)=>a&&a.name===n&&id(a.id)&&id(a.bytes)&&a.bytes<=max&&hex(a.sha256,64);
function target(x){
 const i=packageIntent(x.intent),stem="sam-"+i.component+"-"+i.packageId+"-test";
 must(Object.keys(x).sort().join(",")==="buildCommit,intent,manifest,repository,repositoryId,tag"&&x.repository===REPO&&x.repositoryId===1483096369&&hex(x.buildCommit,40)&&x.tag===stem+"-v"+i.version&&assetOK(x.manifest,stem+".manifest.json",8192)&&x.manifest.id!==i.assetId,"TARGET_REJECTED");
 return {intent:i,repository:REPO,repositoryId:1483096369,tag:x.tag,buildCommit:x.buildCommit,manifest:{...x.manifest}};
}
function stem(t){return "sam-"+t.intent.component+"-"+t.intent.packageId+"-test"}
function exact(p,b,a){must(Array.isArray(b)&&b.length===a.bytes&&p.hash(b)===a.sha256,"BYTES_HASH");return b}
async function req(p,url,accept,max){const r=await p.request(url,accept);must(r&&r.status===200&&typeof r.url==="string"&&/^https:\/\/(api\.github\.com|github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)(\/|$)/.test(r.url)&&Array.isArray(r.bytes)&&r.bytes.length<=max,"HTTP_OR_RESPONSE");return r.bytes}
const json=(p,b)=>JSON.parse(p.decode(b));
const get=async(p,u,max)=>json(p,await req(p,u,"application/vnd.github+json",max));
async function verifyRemote(p,t){
 const i=t.intent,repo=await get(p,API+"/repositories/1483096369",131072);
 must(repo.id===1483096369&&repo.full_name===REPO&&repo.private===false,"REPO");
 const r=await get(p,PREFIX+"/releases/"+i.releaseId,131072);
 must(r.id===i.releaseId&&r.tag_name===t.tag&&r.target_commitish===t.buildCommit&&r.draft===false&&r.prerelease===true&&typeof r.published_at==="string"&&Array.isArray(r.assets),"RELEASE");
 const ref=await get(p,PREFIX+"/git/ref/tags/"+t.tag,8192);
 must(ref.ref==="refs/tags/"+t.tag&&ref.object&&ref.object.type==="commit"&&ref.object.sha===t.buildCommit,"TAG");
 for(const a of [{id:i.assetId,name:stem(t)+".js",bytes:i.bytes,sha256:i.sha256},t.manifest]){
  const m=r.assets.filter(x=>x.name===a.name);
  must(m.length===1&&m[0].id===a.id&&m[0].state==="uploaded"&&m[0].size===a.bytes&&m[0].digest==="sha256:"+a.sha256&&m[0].url===assetUrl(a.id),"ASSET");
 }
 const m=json(p,exact(p,await req(p,assetUrl(t.manifest.id),"application/octet-stream",8192),t.manifest));
 must(m.schema==="sam-package-release/v1"&&m.component===i.component&&m.channel===i.channel&&m.packageId===i.packageId&&m.version===i.version&&m.buildCommit===t.buildCommit&&m.api===1&&m.updaterApi&&m.updaterApi.min===1&&m.updaterApi.maxExclusive===2&&m.asset&&m.asset.name===stem(t)+".js"&&m.asset.bytes===i.bytes&&m.asset.sha256===i.sha256,"MANIFEST");
}
function paths(p,t){
 const root=p.join(p.documents(),ROOT),owned=p.join(root,"packages"),slot=p.join(owned,t.intent.component+"--"+t.intent.packageId),j=n=>p.join(slot,n);
 return {root,owned,slot,owner:p.join(root,"owner.json"),code:j("program.js"),meta:j("installed.json"),journal:j("pending.json"),stage:j("candidate.js"),backup:j("recovery.js"),backupMeta:j("recovery.json")};
}
const read=(p,x)=>json(p,p.read(x));
function write(p,x,v){p.write(x,p.encode(JSON.stringify(v)));must(equal(read(p,x),v),"WRITE_READBACK")}
function owner(p,q){must(p.exists(q.owner)&&equal(read(p,q.owner),{owner:"sam18-round-a/v1"}),"ROOT_OWNER")}
function baseline(p,q){
 must(![q.journal,q.stage,q.backup,q.backupMeta].some(x=>p.exists(x)),"PENDING_SAFE_STOP");
 const a=p.exists(q.code),b=p.exists(q.meta);must(a===b,"UNKNOWN_BASELINE");
 if(!a)return null;
 const t=target(read(p,q.meta));exact(p,p.read(q.code),t.intent);return t;
}
function identity(t){return {component:t.intent.component,channel:"test",packageId:t.intent.packageId,version:t.intent.version,buildCommit:t.buildCommit,api:1}}
function loadCheck(p,q,t){
 exact(p,p.read(q.code),t.intent);
 const m=p.load(q.code),expected=identity(t),nonce=p.nonce();
 must(typeof m.describe==="function"&&typeof m.health==="function","MODULE_CONTRACT");
 const d=m.describe(),h=m.health({...expected,nonce});
 must([d,h].every(x=>x&&Object.entries(expected).every(([k,v])=>x[k]===v)&&x.filename===q.code)&&h.healthy===true&&h.nonce===nonce,"LOADED_IDENTITY");
}
let busy=false;
// Adapter is trusted updater-owned code, not supplied by remote package or user input.
async function install(p,input){
 must(!busy,"BUSY");busy=true;
 try{
  const t=target(input),q=paths(p,t);owner(p,q);
  const old=baseline(p,q);
  if(old)must(old.intent.component===t.intent.component&&old.intent.packageId===t.intent.packageId&&newer(t.intent.version,old.intent.version),"NOT_NEWER");
  await verifyRemote(p,t);
  if(await p.approve(t)!==true)return {status:"CANCELLED"};
  await verifyRemote(p,t);
  const bytes=exact(p,await req(p,assetUrl(t.intent.assetId),"application/octet-stream",131072),t.intent);
  p.compile(p.decode(bytes));owner(p,q);must(equal(baseline(p,q),old),"BASELINE_CHANGED");
  if(!p.exists(q.owned))p.mkdir(q.owned);
  if(!p.exists(q.slot))p.mkdir(q.slot);
  // Journal first. Every interrupted/ambiguous transaction stops, retains recovery materials.
  write(p,q.journal,{schema:"sam-package-pending/v1",old,next:t});
  p.write(q.stage,bytes);exact(p,p.read(q.stage),t.intent);
  if(old){p.copy(q.code,q.backup);p.copy(q.meta,q.backupMeta);exact(p,p.read(q.backup),old.intent);must(equal(read(p,q.backupMeta),old),"BACKUP_META")}
  p.write(q.code,p.read(q.stage));exact(p,p.read(q.code),t.intent);write(p,q.meta,t);
  // Confirmation deliberately deferred until a separate invocation (module cache).
  return {status:"STAGED",target:t};
 }finally{busy=false}
}
function confirm(p,input){
 must(!busy,"BUSY");busy=true;
 try{
  const t=target(input),q=paths(p,t);owner(p,q);
  must(p.exists(q.journal),"NO_PENDING");
  const j=read(p,q.journal);
  must(j.schema==="sam-package-pending/v1"&&equal(target(j.next),t)&&equal(target(read(p,q.meta)),t),"JOURNAL_MISMATCH");
  if(j.old){const old=target(j.old);must(old.intent.component===t.intent.component&&old.intent.packageId===t.intent.packageId&&newer(t.intent.version,old.intent.version),"BACKUP_IDENTITY");exact(p,p.read(q.backup),old.intent);must(equal(read(p,q.backupMeta),old),"BACKUP_META")}
  else must(!p.exists(q.backup)&&!p.exists(q.backupMeta),"UNEXPECTED_BACKUP");
  exact(p,p.read(q.stage),t.intent);loadCheck(p,q,t);
  // Any cleanup interruption is a safe stop on next entry, never blind rollback.
  for(const x of [q.stage,q.backup,q.backupMeta,q.journal])if(p.exists(x))p.remove(x);
  return {status:"CONFIRMED",target:t};
 }finally{busy=false}
}
async function run(c){
 const result=health(c),a=new Alert();a.title="SAM Updater "+IDENTITY.version;
 a.message="Isolated Test\n"+IDENTITY.buildCommit+"\n"+(c.confirmationOnly?"Loaded identity confirmed.":"Package engine candidate; Core integration pending.");
 a.addAction("OK");if(!c.confirmationOnly&&typeof c.discoverUpdater==="function")a.addAction("Check exact version");
 if(await a.presentAlert()!==1||c.confirmationOnly||typeof c.discoverUpdater!=="function")return result;
 const s=new Alert();s.title="Exact approved Test version";s.addTextField("Version","");s.addAction("Check");s.addCancelAction("Cancel");
 if(await s.presentAlert()!==0)return result;
 return {...result,nextUpdater:await c.discoverUpdater(s.textFieldValue(0).trim())};
}

/* SAM-22 native adapter: fixed local namespace; only the updater owns I/O. */
function nativePlatform(){
 const fm=FileManager.local(),root=fm.joinPath(fm.documentsDirectory(),ROOT),owned=fm.joinPath(root,"packages");
 const allowed=u=>typeof u==="string"&&/^https:\/\/(api\.github\.com|github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)(\/|$)/.test(u);
 const writable=x=>{must(x===owned||(x.startsWith(owned+"/")&&/^[a-z]+(?:-[a-z]+)*--[a-z][a-z0-9-]{0,47}(?:\/(?:program\.js|installed\.json|pending\.json|candidate\.js|recovery\.js|recovery\.json))?$/.test(x.slice(owned.length+1))),"WRITE_BOUNDARY");return x};
 const read=x=>Array.from(Data.fromFile(x).getBytes());
 return Object.freeze({
 documents:()=>fm.documentsDirectory(),join:(a,b)=>fm.joinPath(a,b),exists:x=>fm.fileExists(x),read,
 write:(x,b)=>fm.write(writable(x),Data.fromBytes(b)),mkdir:x=>fm.createDirectory(writable(x),false),
 copy:(a,b)=>fm.copy(writable(a),writable(b)),remove:x=>fm.remove(writable(x)),
 encode:s=>Array.from(Data.fromString(s).getBytes()),decode:b=>Data.fromBytes(b).toRawString("UTF-8"),
 hash:sha256Hex,compile:s=>new Function("module","exports",s),load:x=>importModule(writable(x)),nonce:()=>Date.now()+":"+Math.random(),
 request:async(url,accept)=>{must(allowed(url),"UNTRUSTED_URL");const r=new Request(url);r.headers={"User-Agent":"SAM22","Accept":accept,"X-GitHub-Api-Version":"2026-03-10"};r.allowInsecureRequest=false;r.timeoutInterval=30;r.onRedirect=v=>allowed(v.url)?v:null;const d=await r.load();return {status:r.response.statusCode,url:r.response.url,bytes:Array.from(d.getBytes())}},
 approve:async t=>{const a=new Alert();a.title="Approve exact isolated Test package";a.message=JSON.stringify(t,null,2);a.addAction("Approve");a.addCancelAction("Cancel");return await a.presentAlert()===0}
 });
}
function installNative(t){return install(nativePlatform(),t)}
function confirmNative(t){return confirm(nativePlatform(),t)}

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



module.exports=Object.freeze({describe,health,run,packageIntent,install,confirm,installNative,confirmNative});
