// SAM-20 isolated repair Bootstrap; bind only after exact public readback.
"use strict";
const SAM20 = (() => {
  const ANCHOR = null; // __REPAIR_ANCHOR__
  const LEGACY = {"repositoryId":1483096369,"repository":"s10459020/SAM","component":"updater","channel":"test","version":"0.1.0","api":1,"buildCommit":"c86847fe7375358953fd0e848cde6124d746b713","releaseId":469928078,"releaseTag":"sam-updater-test-v0.1.0","core":{"id":834794714,"name":"sam-updater-test.js","bytes":1110,"sha256":"79231b2b623853c9b149efcc6d63762c517a2661f5fc89f053addb86ef4eb3f3"},"manifest":{"id":834794751,"name":"sam-updater-test.manifest.json","bytes":440,"sha256":"70bc128b0cc80f3ced7d18dcb6968888243d84008a115a315734f77d040bd60c"}}; // SAM-18 approved anchor
  const REPO_ID=1483096369, REPO="s10459020/SAM", API="https://api.github.com", API_VERSION="2026-03-10";
  const ROOT="SAM3-RoundA-test", OWNER="sam18-round-a/v1";
  const CORE_NAME="sam-updater-test.js", MANIFEST_NAME="sam-updater-test.manifest.json";
  const fail=(msg)=>{throw Error(msg);}, must=(ok,msg)=>{if(!ok)fail(msg);};
  const isHex=(v,n)=>typeof v==="string"&&new RegExp("^[0-9a-f]{"+n+"}$").test(v);
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const assetUrl=id=>API+"/repos/"+REPO+"/releases/assets/"+id;
  const idOk=id=>Number.isSafeInteger(id)&&id>0;
  function validAsset(a,name,max){return a&&idOk(a.id)&&a.name===name&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=max&&isHex(a.sha256,64);}
  function checkAnchor(a){
    must(a&&a.repositoryId===REPO_ID&&a.repository===REPO&&a.component==="updater"&&a.channel==="test"&&typeof a.version==="string"&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(a.version)&&a.version.split(".").every(x=>Number.isSafeInteger(Number(x)))&&a.api===1&&isHex(a.buildCommit,40)&&idOk(a.releaseId)&&a.releaseTag==="sam-updater-test-v"+a.version&&validAsset(a.core,CORE_NAME,128*1024)&&validAsset(a.manifest,MANIFEST_NAME,8192)&&a.core.id!==a.manifest.id,"UNBOUND_OR_INVALID_ANCHOR");
    return a;
  }
  function newer(a,b){
    const x=a.version.split(".").map(Number),y=b.version.split(".").map(Number);
    for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i];}
    return false;
  }
  function paths(p){
    const root=p.join(p.documents(),ROOT),j=n=>p.join(root,n);
    return {root,owner:j("owner.json"),program:j("updater.js"),metadata:j("installed.json"),pending:j("pending.json"),stage:j("candidate.js"),backup:j("updater.recovery.js"),backupMeta:j("installed.recovery.json")};
  }
  function identity(a){return {component:"updater",channel:"test",version:a.version,buildCommit:a.buildCommit,api:a.api};}
  function assertIdentity(got,a,path){must(got&&Object.entries(identity(a)).every(([k,v])=>got[k]===v)&&got.filename===path,"LOADED_IDENTITY_MISMATCH");}
  function exactBytes(p,bytes,asset){must(Array.isArray(bytes)&&bytes.length===asset.bytes&&p.hash(bytes)===asset.sha256,"ASSET_BYTES_OR_HASH_MISMATCH");return bytes;}
  function parse(p,bytes){return JSON.parse(p.decode(bytes));}
  function json(p,path){return parse(p,p.read(path));}
  function writeJson(p,path,value){p.write(path,p.encode(JSON.stringify(value)));must(equal(json(p,path),value),"METADATA_WRITE_MISMATCH");}
  function exists(p,paths){return paths.some(path=>p.exists(path));}
  function status(p,a,q){
    if(!p.exists(q.root))return "missing";
    must(p.exists(q.owner)&&equal(json(p,q.owner),{owner:OWNER}),"UNOWNED_ROOT");
    if(!p.exists(q.metadata))return p.exists(q.program)?"unknown":"missing";
    let m;try{m=json(p,q.metadata);}catch(_){return "unknown";}
    if(!equal(m,a))return "unknown";
    if(!p.exists(q.program))return "missing";
    try{exactBytes(p,p.read(q.program),a.core);return "valid";}catch(_){return "damaged";}
  }
  function allowedUrl(url){
    return typeof url==="string"&&/^https:\/\/(api\.github\.com|github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)(?:\/|$)/i.test(url);
  }
  async function request(p,url,accept,max){
    must(allowedUrl(url),"UNTRUSTED_URL");
    const r=await p.request(url,{"Accept":accept,"X-GitHub-Api-Version":API_VERSION});
    must(r&&r.status===200,"HTTP_"+(r?r.status:"NO_RESPONSE"));
    must(allowedUrl(r.url)&&Array.isArray(r.bytes)&&r.bytes.length<=max,"INVALID_RESPONSE");
    return r.bytes;
  }
  const metaAccept="application/vnd.github+json",binaryAccept="application/octet-stream";
  async function getJson(p,url,max){return parse(p,await request(p,url,metaAccept,max));}
  function verifyManifest(m,a){
    must(m&&m.schema==="sam-updater-release/v1"&&m.component==="updater"&&m.channel==="test"&&m.version===a.version&&m.buildCommit===a.buildCommit&&m.api===a.api&&m.releaseTag===a.releaseTag&&m.bootstrapApi&&m.bootstrapApi.min===1&&m.bootstrapApi.maxExclusive===2&&m.asset&&m.asset.name===a.core.name&&m.asset.bytes===a.core.bytes&&m.asset.sha256===a.core.sha256,"MANIFEST_MISMATCH");
  }
  function versionOk(v){return typeof v==="string"&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v)&&v.split(".").every(x=>Number.isSafeInteger(Number(x)));}
  async function verifyRepo(p){
    const repo=await getJson(p,API+"/repositories/"+REPO_ID,128*1024);
    must(repo.id===REPO_ID&&repo.full_name===REPO&&repo.private===false,"REPOSITORY_MISMATCH");
  }
  async function verifyTag(p,a){
    const ref=await getJson(p,API+"/repos/"+REPO+"/git/ref/tags/"+a.releaseTag,8192);
    must(ref.ref==="refs/tags/"+a.releaseTag&&ref.object&&ref.object.type==="commit"&&ref.object.sha===a.buildCommit,"TAG_COMMIT_MISMATCH");
  }
  async function discover(p,v,base){
    must(versionOk(v)&&newer({version:v},base),"UPDATER_NOT_NEWER");
    await verifyRepo(p);
    const tag="sam-updater-test-v"+v;
    const r=await getJson(p,API+"/repos/"+REPO+"/releases/tags/"+tag,128*1024);
    must(r.tag_name===tag&&r.draft===false&&r.prerelease===true&&typeof r.published_at==="string"&&Array.isArray(r.assets),"RELEASE_MISMATCH");
    function asset(name){const list=r.assets.filter(x=>x.name===name);must(list.length===1,"AMBIGUOUS_ASSET");const x=list[0];must(x.state==="uploaded"&&x.url===assetUrl(x.id)&&typeof x.digest==="string"&&x.digest.startsWith("sha256:"),"ASSET_IDENTITY_MISMATCH");return {id:x.id,name,bytes:x.size,sha256:x.digest.slice(7)};}
    const target=checkAnchor({repositoryId:REPO_ID,repository:REPO,component:"updater",channel:"test",version:v,api:1,buildCommit:r.target_commitish,releaseId:r.id,releaseTag:tag,core:asset(CORE_NAME),manifest:asset(MANIFEST_NAME)});
    await verifyTag(p,target);
    return target;
  }
  function describeTarget(a){return a.version+"\nBuild "+a.buildCommit+"\nRelease #"+a.releaseId+"\nJS asset #"+a.core.id+" / "+a.core.bytes+" bytes\n"+a.core.sha256+"\nManifest #"+a.manifest.id+" / "+a.manifest.bytes+" bytes\n"+a.manifest.sha256;}
  async function update(p,a,q,target){
    checkAnchor(target);must(newer(target,a),"UPDATER_NOT_NEWER");
    must(target.releaseId!==a.releaseId&&target.core.id!==a.core.id&&target.manifest.id!==a.manifest.id,"UPDATER_ID_REUSED");
    const base=snapshot(p,q);
    if(!await p.confirm("Approve exact Updater update",a.version+" → "+describeTarget(target)))return {status:"cancelled"};
    const code=await fetchExact(p,target);
    must(status(p,a,q)==="valid","BASELINE_CHANGED");
    const staged=stage(p,target,q,code,base);
    await p.notify("Updater staged","Reopen the same isolated Bootstrap to confirm.");return staged;
  }
  async function fetchExact(p,a){
    await verifyRepo(p);
    const r=await getJson(p,API+"/repos/"+REPO+"/releases/"+a.releaseId,128*1024);
    must(r.id===a.releaseId&&r.tag_name===a.releaseTag&&r.target_commitish===a.buildCommit&&r.draft===false&&r.prerelease===true&&typeof r.published_at==="string"&&Array.isArray(r.assets),"RELEASE_MISMATCH");
    for(const asset of [a.core,a.manifest]){
      const matches=r.assets.filter(x=>x.name===asset.name);
      must(matches.length===1,"AMBIGUOUS_ASSET");
      const x=matches[0];must(x.id===asset.id&&x.state==="uploaded"&&x.size===asset.bytes&&x.digest==="sha256:"+asset.sha256&&x.url===assetUrl(asset.id),"ASSET_IDENTITY_MISMATCH");
    }
    await verifyTag(p,a);
    const manifest=exactBytes(p,await request(p,assetUrl(a.manifest.id),binaryAccept,8192),a.manifest);
    verifyManifest(parse(p,manifest),a);
    const code=exactBytes(p,await request(p,assetUrl(a.core.id),binaryAccept,128*1024),a.core);
    p.compile(p.decode(code));
    return code;
  }
  function sameSnapshot(p,q,snap){
    const now=[q.program,q.metadata].map(path=>p.exists(path)?p.hash(p.read(path)):null);
    must(equal(now,snap),"BASELINE_CHANGED");
  }
  function snapshot(p,q){return [q.program,q.metadata].map(path=>p.exists(path)?p.hash(p.read(path)):null);}
  function stage(p,a,q,code,base){
    must(!exists(p,[q.pending,q.stage,q.backup,q.backupMeta]),"PENDING_OR_ORPHANED_MATERIAL");
    sameSnapshot(p,q,base);
    if(!p.exists(q.root)){p.mkdir(q.root);writeJson(p,q.owner,{owner:OWNER});}
    must(equal(json(p,q.owner),{owner:OWNER}),"UNOWNED_ROOT");
    // The journal precedes any replacement. Interrupted transactions stop conservatively.
    writeJson(p,q.pending,{schema:OWNER,anchor:a,previous:base});
    if(base[0]!==null){p.copy(q.program,q.backup);must(p.hash(p.read(q.backup))===base[0],"BACKUP_MISMATCH");}
    if(base[1]!==null){p.copy(q.metadata,q.backupMeta);must(p.hash(p.read(q.backupMeta))===base[1],"BACKUP_METADATA_MISMATCH");}
    p.write(q.stage,code);exactBytes(p,p.read(q.stage),a.core);
    sameSnapshot(p,q,base);
    if(p.exists(q.program))p.remove(q.program);
    p.move(q.stage,q.program);exactBytes(p,p.read(q.program),a.core);
    writeJson(p,q.metadata,a);
    return {status:"staged"};
  }
  async function runLocal(p,a,q,pending){
    const bytes=exactBytes(p,p.read(q.program),a.core);
    p.compile(p.decode(bytes));
    const m=p.load(q.program);
    must(m&&typeof m.describe==="function"&&typeof m.health==="function"&&typeof m.run==="function","ENTRY_CONTRACT");
    assertIdentity(m.describe(),a,q.program);
    const ctx=Object.freeze({...identity(a),expectedBuild:a.buildCommit,expectedVersion:a.version,nonce:p.nonce(),confirmationOnly:!!pending,discoverUpdater:pending?undefined:v=>discover(p,v,a)});
    function confirm(h){assertIdentity(h,a,q.program);must(h.healthy===true&&h.nonce===ctx.nonce,"HEALTH_MISMATCH");}
    confirm(await m.health(ctx));
    const result=await m.run(ctx);
    confirm(result);
    exactBytes(p,p.read(q.program),a.core);
    must(equal(json(p,q.metadata),a),"BASELINE_CHANGED");
    if(pending){
      must(equal(json(p,q.pending),pending)&&!p.exists(q.stage),"PENDING_CHANGED");
      // Only confirmed healthy identity may release this transaction's verified backups.
      for(const [i,path] of [q.backup,q.backupMeta].entries()){
        if(pending.previous[i]!==null){must(p.exists(path)&&p.hash(p.read(path))===pending.previous[i],"RECOVERY_MATERIAL_MISMATCH");}
        else must(!p.exists(path),"UNEXPECTED_RECOVERY_MATERIAL");
      }
      for(const path of [q.backup,q.backupMeta])if(p.exists(path))p.remove(path);
      p.remove(q.pending);
    }
    return {status:"ran",version:a.version,buildCommit:a.buildCommit,request:result.nextUpdater||null};
  }
  async function main(p,anchor=ANCHOR){
    try{
      const rescue=checkAnchor(anchor),q=paths(p);
      must(rescue.version==="0.1.1","REPAIR_ANCHOR_REQUIRED");
      // Previously approved installed metadata is the local trust record. The
      // embedded rescue anchor does not pin normal launches to its version.
      let a=rescue;
      if(p.exists(q.root)){
        must(p.exists(q.owner)&&equal(json(p,q.owner),{owner:OWNER}),"UNOWNED_ROOT");
        must(p.exists(q.metadata),"MISSING_TRUST_RECORD_PRESERVED");
        a=checkAnchor(json(p,q.metadata));
        must(!newer(LEGACY,a),"UNKNOWN_LEGACY_BASELINE");
        if(a.version===LEGACY.version)must(equal(a,LEGACY),"UNKNOWN_LEGACY_BASELINE");
        if(a.version===rescue.version)must(equal(a,rescue),"UNKNOWN_REPAIR_BASELINE");
      }
      const current=status(p,a,q);
      if(p.exists(q.pending)){
        const j=json(p,q.pending);
        must(j&&j.schema===OWNER&&equal(j.anchor,a)&&Array.isArray(j.previous)&&j.previous.length===2&&j.previous.every(v=>v===null||isHex(v,64))&&current==="valid"&&!p.exists(q.stage),"INTERRUPTED_TRANSACTION_PRESERVED");
        const result=await runLocal(p,a,q,j);
        // A pending confirmation may not also request another version.
        return {status:result.status,version:result.version,buildCommit:result.buildCommit};
      }
      must(!exists(p,[q.stage,q.backup,q.backupMeta]),"ORPHANED_MATERIAL_PRESERVED");
      if(current==="valid"){
        // An explicit fallback invocation bypasses potentially broken updater UI, never bypasses byte/metadata trust.
        if(p.mode==="update"){
          const v=await p.selectVersion(a.version);if(v===null)return {status:"cancelled"};
          return await update(p,a,q,await discover(p,v,a));
        }
        // Existing A install: exact bound one-time repair, no remote discovery.
        if(equal(a,LEGACY))return await update(p,a,q,rescue);
        const result=await runLocal(p,a,q,null);
        if(result.request)return await update(p,a,q,result.request);
        return {status:result.status,version:result.version,buildCommit:result.buildCommit};
      }
      must(current!=="unknown","UNKNOWN_BASELINE_PRESERVED");
      // Current exact installed trust record, never silently downgrade. Unknown metadata stops.
      const base=snapshot(p,q);
      if(!await p.confirm("SAM Updater recovery","Isolated Test only\n"+describeTarget(a)+"\n"+current+"\nGet this exact Updater?"))return {status:"cancelled"};
      const code=await fetchExact(p,a);
      // Before writing, re-check owner/identity and unchanged baseline.
      must(status(p,a,q)===current,"BASELINE_CHANGED");
      const result=stage(p,a,q,code,base);
      await p.notify("Updater staged","Reopen this isolated Bootstrap to confirm actual module identity. No old SAM files were changed.");
      return result;
    }catch(e){await p.notify("SAM Updater stopped safely",String(e));return {status:"safe-stop",reason:String(e)};}
  }
  function native(){
    const fm=FileManager.local();
    const bytes=path=>Data.fromFile(path).getBytes();
    return {mode:typeof args!=="undefined"&&args.queryParameters&&args.queryParameters.samAction==="update"?"update":"normal",selectVersion:async(current)=>{const a=new Alert();a.title="Exact Updater version";a.message="Current "+current+". Enter the exact approved Test version.";a.addTextField("0.1.2","");a.addAction("Check");a.addCancelAction("Cancel");return await a.presentAlert()===0?a.textFieldValue(0).trim():null;},documents:()=>fm.documentsDirectory(),join:(a,b)=>fm.joinPath(a,b),exists:path=>fm.fileExists(path),
      read:bytes,write:(path,b)=>fm.write(path,Data.fromBytes(b)),encode:s=>Data.fromString(s).getBytes(),decode:b=>Data.fromBytes(b).toRawString("UTF-8"),
      hash:sha256Hex,mkdir:path=>fm.createDirectory(path,false),copy:(a,b)=>fm.copy(a,b),move:(a,b)=>fm.move(a,b),remove:path=>fm.remove(path),
      compile:s=>new Function("module","exports",s),load:path=>importModule(path),nonce:()=>Date.now()+":"+Math.random(),
      request:async(url,headers)=>{const req=new Request(url);req.headers={"User-Agent":"SAM20-RoundA",...headers};req.allowInsecureRequest=false;req.timeoutInterval=30;
        req.onRedirect=r=>allowedUrl(r.url)?r:null;const d=await req.load();return {status:req.response.statusCode,url:req.response.url,bytes:d.getBytes()};},
      confirm:async(t,m)=>{const a=new Alert();a.title=t;a.message=m;a.addAction("Approve exact Updater");a.addCancelAction("Cancel");return await a.presentAlert()===0;},
      notify:async(t,m)=>{const a=new Alert();a.title=t;a.message=m;a.addAction("OK");await a.presentAlert();}};
  }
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


  return Object.freeze({main,paths,checkAnchor,allowedUrl,native,discover,legacy:LEGACY});
})();
if(typeof Script!=="undefined"&&typeof FileManager!=="undefined"){
  await SAM20.main(SAM20.native());Script.complete();
}
