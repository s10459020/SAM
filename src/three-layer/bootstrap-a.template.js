// SAM-18 A: isolated Test Bootstrap TEMPLATE. Unbound template cannot install or run.
"use strict";
const SAM18 = (() => {
  const ANCHOR = null; // __ANCHOR_BINDING__ — bind only after approved public readback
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
  async function fetchExact(p,a){
    const repo=await getJson(p,API+"/repositories/"+REPO_ID,128*1024);
    must(repo.id===REPO_ID&&repo.full_name===REPO&&repo.private===false,"REPOSITORY_MISMATCH");
    const r=await getJson(p,API+"/repos/"+REPO+"/releases/"+a.releaseId,128*1024);
    must(r.id===a.releaseId&&r.tag_name===a.releaseTag&&r.target_commitish===a.buildCommit&&r.draft===false&&r.prerelease===true&&typeof r.published_at==="string"&&Array.isArray(r.assets),"RELEASE_MISMATCH");
    for(const asset of [a.core,a.manifest]){
      const matches=r.assets.filter(x=>x.name===asset.name);
      must(matches.length===1,"AMBIGUOUS_ASSET");
      const x=matches[0];must(x.id===asset.id&&x.state==="uploaded"&&x.size===asset.bytes&&x.digest==="sha256:"+asset.sha256&&x.url===assetUrl(asset.id),"ASSET_IDENTITY_MISMATCH");
    }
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
    const ctx=Object.freeze({...identity(a),expectedBuild:a.buildCommit,expectedVersion:a.version,nonce:p.nonce()});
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
      // Previously approved installed metadata is the local trust record. The
      // embedded rescue anchor does not pin normal launches to its version.
      let a=rescue;
      if(p.exists(q.root)){
        must(p.exists(q.owner)&&equal(json(p,q.owner),{owner:OWNER}),"UNOWNED_ROOT");
        if(p.exists(q.metadata))a=checkAnchor(json(p,q.metadata));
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
        const result=await runLocal(p,a,q,null);
        // Reserved protocol for the next round. The only Round A Updater
        // never produces this request. No second executable is built here.
        if(result.request){
          const target=checkAnchor(result.request);
          must(newer(target,a),"UPDATER_NOT_NEWER");
          must(target.releaseId!==a.releaseId&&target.core.id!==a.core.id&&target.manifest.id!==a.manifest.id,"UPDATER_ID_REUSED");
          const base=snapshot(p,q);
          if(!await p.confirm("Approve exact Updater update",a.version+" → "+target.version+"\nRelease #"+target.releaseId+"\nAsset #"+target.core.id+"\n"+target.core.sha256))return {status:"cancelled"};
          const code=await fetchExact(p,target);
          must(status(p,a,q)==="valid","BASELINE_CHANGED");
          const staged=stage(p,target,q,code,base);
          await p.notify("Updater staged","Reopen the isolated Bootstrap to confirm.");
          return staged;
        }
        return {status:result.status,version:result.version,buildCommit:result.buildCommit};
      }
      must(current!=="unknown","UNKNOWN_BASELINE_PRESERVED");
      must(equal(a,rescue),"NON_ANCHOR_REPAIR_REQUIRES_EXACT_APPROVAL");
      const base=snapshot(p,q);
      if(!await p.confirm("SAM Updater recovery","Isolated Test only\n"+a.version+"\nRelease #"+a.releaseId+"\nAsset #"+a.core.id+"\n"+a.core.sha256+"\n"+current+"\nGet this exact Updater?"))return {status:"cancelled"};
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
    return {documents:()=>fm.documentsDirectory(),join:(a,b)=>fm.joinPath(a,b),exists:path=>fm.fileExists(path),
      read:bytes,write:(path,b)=>fm.write(path,Data.fromBytes(b)),encode:s=>Data.fromString(s).getBytes(),decode:b=>Data.fromBytes(b).toRawString("UTF-8"),
      hash:sha256Hex,mkdir:path=>fm.createDirectory(path,false),copy:(a,b)=>fm.copy(a,b),move:(a,b)=>fm.move(a,b),remove:path=>fm.remove(path),
      compile:s=>new Function("module","exports",s),load:path=>importModule(path),nonce:()=>Date.now()+":"+Math.random(),
      request:async(url,headers)=>{const req=new Request(url);req.headers={"User-Agent":"SAM18-RoundA",...headers};req.allowInsecureRequest=false;req.timeoutInterval=30;
        req.onRedirect=r=>allowedUrl(r.url)?r:null;const d=await req.load();return {status:req.response.statusCode,url:req.response.url,bytes:d.getBytes()};},
      confirm:async(t,m)=>{const a=new Alert();a.title=t;a.message=m;a.addAction("Approve exact Updater");a.addCancelAction("Cancel");return await a.presentAlert()===0;},
      notify:async(t,m)=>{const a=new Alert();a.title=t;a.message=m;a.addAction("OK");await a.presentAlert();}};
  }
  // __HASH_IMPLEMENTATION__ is injected at build time from the fixed, tested baseline.
  return Object.freeze({main,paths,checkAnchor,allowedUrl,native});
})();
if(typeof Script!=="undefined"&&typeof FileManager!=="undefined"){
  await SAM18.main(SAM18.native());Script.complete();
}
