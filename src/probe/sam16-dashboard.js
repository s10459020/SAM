// SAM-16 test facility only. Existing SAM-05 fixtures and transaction engine are retained.
// The release directory is a display hint, never an installation trust decision.
const PAGE_SIZE=10;
const TEST_POLICY=SAMUpdate.CONFIG.environments.test;
const RELEASE_API=SAMUpdate.CONFIG.apiBase+"/repos/"+SAMUpdate.CONFIG.repositoryFullName+"/releases";
function catalogItem(release){
  must(release&&release.draft===false&&release.prerelease===true&&Number.isSafeInteger(release.id)&&release.id>0,"not a published Test release");
  const match=/^sam-core-test-v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(release.tag_name||"");
  must(match,"non-numeric Test tag");SAMUpdate.compareVersions(match[1],match[1]);
  const asset=SAMUpdate.findAsset(release,TEST_POLICY.assetName),manifestAsset=SAMUpdate.findAsset(release,TEST_POLICY.manifestName);
  for(const [a,max] of [[asset,SAMUpdate.CONFIG.maxCoreBytes],[manifestAsset,SAMUpdate.CONFIG.maxJsonBytes]]){
    must(Number.isSafeInteger(a.size)&&a.size>0&&a.size<=max,"invalid asset size");
    SAMUpdate.normalizeDigest(a.digest);
  }
  return {version:match[1],release,asset,manifestAsset};
}
const assetKey=a=>[a.id,a.name,a.size,SAMUpdate.normalizeDigest(a.digest),a.url];
const catalogKey=c=>JSON.stringify([c.version,c.release.id,c.release.tag_name,assetKey(c.asset),assetKey(c.manifestAsset)]);
function installedMatches(item,m){
  return m.repositoryId===SAMUpdate.CONFIG.repositoryId&&m.releaseId===item.release.id&&m.releaseTag===item.release.tag_name&&m.assetId===item.asset.id&&m.assetName===item.asset.name&&m.bytes===item.asset.size&&m.sha256===SAMUpdate.normalizeDigest(item.asset.digest);
}
async function createCatalog(platform){
  const repository=await SAMUpdate.requestJson(platform,SAMUpdate.CONFIG.apiBase+"/repositories/"+SAMUpdate.CONFIG.repositoryId);
  must(repository.id===SAMUpdate.CONFIG.repositoryId&&repository.full_name===SAMUpdate.CONFIG.repositoryFullName&&repository.private===false,"repository identity or visibility mismatch");
  async function page(number){
    must(Number.isSafeInteger(number)&&number>=1&&number<=10000,"page out of range");
    const raw=await SAMUpdate.requestJson(platform,RELEASE_API+"?per_page="+PAGE_SIZE+"&page="+number);
    must(Array.isArray(raw)&&raw.length<=PAGE_SIZE,"invalid page");
    const entries=[],rejected=[];
    for(const r of raw){
      try{entries.push(catalogItem(r));}catch(e){rejected.push({tag:r?.tag_name||null,reason:String(e)});}
    }
    entries.sort((a,b)=>SAMUpdate.compareVersions(b.version,a.version));
    must(new Set(entries.map(x=>x.version)).size===entries.length,"duplicate version in page");
    return {number,entries,rejected,mayHaveOlder:raw.length===PAGE_SIZE};
  }
  async function verify(item,m){
    const fresh=await SAMUpdate.requestJson(platform,RELEASE_API+"/"+item.release.id);
    const candidate=catalogItem(fresh);
    must(catalogKey(candidate)===catalogKey(item),"selected remote identity changed; select again");
    if(candidate.version===m.version)must(installedMatches(candidate,m),"same-version asset conflict");
    const full=await SAMUpdate.inspectRelease(platform,"test",TEST_POLICY,repository,fresh);
    must(full.manifest.version===candidate.version,"tag and manifest version mismatch");
    return full;
  }
  async function exact(m){
    const raw=await SAMUpdate.requestJson(platform,RELEASE_API+"/"+m.releaseId);
    const item=catalogItem(raw);
    must(item.version===m.version&&installedMatches(item,m),"exact installed asset unavailable or changed");
    const full=await SAMUpdate.inspectRelease(platform,"test",TEST_POLICY,repository,raw);
    must(full.manifest.version===m.version,"exact manifest version mismatch");
    return full;
  }
  return {page,verify,exact};
}
// Display one bounded page at a time. No manifest or Core request while browsing.
async function selectAdjacent(catalog,m,ask){
  let page=await catalog.page(1),index=page.entries.findIndex(x=>x.version===m.version);
  if(index<0)index=0;
  while(true){
    const item=page.entries[index]||null;
    const same=page.entries.find(x=>x.version===m.version);
    if(same)must(installedMatches(same,m),"same-version asset conflict");
    const actions=[];
    if(item)actions.push(["use","Use "+item.version]);
    if(index>0)actions.push(["newer","↑ Newer"]);
    else if(page.number>1)actions.push(["new-page","↑ Previous page"]);
    if(index+1<page.entries.length)actions.push(["older","↓ Older"]);
    else if(page.mayHaveOlder)actions.push(["old-page","↓ Next page"]);
    // Exact reinstall is separate from selection. Works even if installed is outside this page.
    actions.push(["reinstall","Reinstall current "+m.version]);
    const n=await ask("Test versions","Installed "+m.version+"\nTarget "+(item?.version||"none")+"\nPage "+page.number+" · metadata only, compatibility unverified"+(same?"":"\nInstalled version is not on this page")+"\n"+page.rejected.length+" non-eligible entries on page.",actions.map(x=>x[1]));
    if(n<0||!actions[n])return null;
    const action=actions[n][0];
    if(action==="use")return {item,mode:"select"};
    if(action==="reinstall")return {mode:"reinstall"};
    if(action==="newer")index--;
    if(action==="older")index++;
    if(action==="new-page"){page=await catalog.page(page.number-1);index=Math.max(0,page.entries.length-1);}
    if(action==="old-page"){page=await catalog.page(page.number+1);index=0;}
  }
}
function noPending(platform,current){
  const p=current.paths;
  must(![p.journal,p.stage,p.backup,p.backupMetadata,p.journal+".next",p.metadata+".next"].some(x=>platform.exists(x)),"pending transaction; reenter Bootstrap");
}
async function manageLazyUpdate(platform,mode,ask){
  const current=SAMUpdate.inspectInstalled(platform,"test");
  must(current.status==="valid","Use Bootstrap rescue.");
  noPending(platform,current);
  const m=current.metadata;
  must(["select","reinstall","update"].includes(mode),"unknown update mode");
  const catalog=await createCatalog(platform);
  let chosen;
  if(mode==="reinstall")chosen=await catalog.exact(m);
  else if(mode==="select"){
    const selection=await selectAdjacent(catalog,m,ask);
    if(!selection)return {status:"cancelled"};
    mode=selection.mode;
    chosen=mode==="reinstall"?await catalog.exact(m):await catalog.verify(selection.item,m);
  }else{
    // Check only the newest visible candidate on the first page; never silently
    // skip an invalid candidate or claim global latest for out-of-order releases.
    const page=await catalog.page(1),item=page.entries[0];
    must(item,"no Test candidate on first page");
    const same=page.entries.find(x=>x.version===m.version);
    if(same)must(installedMatches(same,m),"same-version asset conflict");
    chosen=await catalog.verify(item,m);
  }
  const a=chosen.asset,v=chosen.manifest,order=SAMUpdate.compareVersions(v.version,m.version),exact=installedMatches(chosen,m);
  must(order!==0||exact,"same-version asset conflict");
  must(v.dataSchema===m.dataSchema,"incompatible data schema");
  must(mode!=="update"||order>=0,"use explicit selection to downgrade");
  must(mode!=="reinstall"||(order===0&&exact),"reinstall requires exact current asset");
  if(order===0&&mode!=="reinstall")return {status:"unchanged"};
  if(!await platform.confirm("Approve exact Test Core?",SAMUpdate.confirmationText(chosen,current)))return {status:"cancelled"};
  const download=await SAMUpdate.downloadAsset(platform,a,SAMUpdate.CONFIG.maxCoreBytes);
  must(download.sha256===v.asset.sha256,"manifest digest mismatch");
  SAMUpdate.compileOnly(platform,download.bytes);
  const fresh=SAMUpdate.inspectInstalled(platform,"test");
  must(fresh.status==="valid"&&JSON.stringify(fresh.metadata)===JSON.stringify(m),"current Core changed; restart");
  noPending(platform,fresh);
  const installed=SAMUpdate.installCandidate(platform,{...chosen,bytes:download.bytes,sha256:download.sha256});
  return {status:"installed",version:installed.metadata.version};
}
// Dashboard: keep run selection in a disposable UI pointer, not in evidence or App state.
// Existing entries, fixtures and caseTools are copied verbatim from SAM-05.
const APP_CASES=new Set(["P01","P02","P04","P05","P06","P07","P08","P09","P10","P13","P14","P15","P16"]);
const LOCAL_CASES=new Set(["P01","P02","P03","P10","P11","P12","P13","P14","P15","P16"]);
const SIM_CASES=new Set(["P03","P08","P10","P11","P12","P13","P16"]);
function catalogAllows(caseId,manager,id){
  return !(caseId==="P14"&&((manager==="M1"&&id===APP_IDS[1])||(manager==="M3"&&id===APP_IDS[0])));
}
function dashboardActions(caseId,manager,hasOwnedA,hasRunRoot=true){
  const a=[["case","Choose case"],["version","SAM version ↑ / ↓"]];
  if(hasRunRoot)a.splice(1,0,["runs","Open existing run"]);
  if(!caseId){a.unshift(["start","Start P01"]);a.push(["env","Environment evidence"]);return a;}
  if(CASES.indexOf(caseId)>0)a.unshift(["prev","← Previous case"]);
  if(CASES.indexOf(caseId)<CASES.length-1)a.unshift(["next","Next case →"]);
  if(APP_CASES.has(caseId)){
    for(const [i,id] of APP_IDS.entries())a.push(catalogAllows(caseId,manager,id)?["install"+i,"Install / update "+(i?"B":"A")]:["blocked"+i,"Verify "+(i?"B":"A")+" unavailable in "+manager]);
  }
  if(LOCAL_CASES.has(caseId))a.push(["local","Run local diagnostic fixtures"]);
  if(SIM_CASES.has(caseId))a.push(["sim","Run synthetic comparison"]);
  if(caseId==="P01")a.push(["env","Environment evidence"]);
  if(caseId==="P06")a.push(["missing","Temporarily remove Test manager Core"]);
  if((caseId==="P14"||caseId==="P15")&&hasOwnedA)a.push(["keep","Remove A keep data"]);
  if(caseId==="P15"&&hasOwnedA)a.push(["clear","Remove A clear data"]);
  a.push(["evidence","Show / copy evidence"],["new","New run for this case"],["cleanup","Cleanup this run"]);
  return a;
}
async function runDashboard(context,io){
  const fm=io.fm,root=fm.joinPath(fm.joinPath(fm.documentsDirectory(),"SAM"),"test");
  must(context&&context.environment==="test"&&context.environmentRoot===root,"Test only");
  const p=createProbe(fm,root,io.probeOptions),pointer=fm.joinPath(p.base,"ui-session.json");
  const ask=io.ask,tell=io.tell;
  const runs=()=>fm.fileExists(p.base)?fm.listContents(p.base).filter(validToken).map(r=>{try{return p.owned(r).m}catch(_){return null}}).filter(Boolean).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))):[];
  let r=null;
  try{const value=JSON.parse(fm.readString(pointer));p.owned(value.runId);r=value.runId;}catch(_){}
  function remember(run){
    r=run;
    // A corrupt or failed UI pointer must not destroy a run. It can be reselected.
    try{if(run){p.owned(run);fm.writeString(pointer,JSON.stringify({runId:run}));}else if(fm.fileExists(pointer))fm.remove(pointer);}catch(_){}
  }
  async function enterCase(caseId){
    const candidates=runs().filter(x=>x.caseId===caseId);
    if(candidates.length===1){remember(candidates[0].runId);return;}
    if(candidates.length===0){remember(p.create(caseId));return;}
    const i=await ask(caseId,"Select existing run or create a separate fixture",["New run",...candidates.map(x=>x.runId)]);
    if(i===0)remember(p.create(caseId));else if(i>0&&candidates[i-1])remember(candidates[i-1].runId);
  }
  while(true){
    try{
      const m=r?p.owned(r).m:null,caseId=m?.caseId||null;
      const actions=dashboardActions(caseId,PROBE_INFO.manager,!!m?.entries[APP_IDS[0]],fm.fileExists(p.base));
      let message=PROBE_INFO.version+" · Test only"+(m?"\n"+caseId+" · "+r:"\nNo active run");
      if(m&&APP_CASES.has(caseId)){
        // Lightweight local file status; no event-log scan, no remote query, and
        // file presence is not treated as Scriptable script registration.
        const statuses=APP_IDS.map((id,i)=>{
          const q=p.paths(r,id),file=fm.joinPath(q.path,"program.js");
          if(!m.entries[id])return (i?"B":"A")+": not installed";
          if(!fm.fileExists(q.entry)||!fm.fileExists(file))return (i?"B":"A")+": entry/program missing";
          const body=fm.readString(file),v=VERSIONS.find(v=>body===makeRuntime(id,v));
          return (i?"B":"A")+": "+(v||"unrecognized fixture")+" (files)";
        });
        message+="\n"+statuses.join(" · ");
      }
      const i=await ask("SAM Probe "+PROBE_INFO.manager,message,actions.map(x=>x[1]));
      if(i<0||!actions[i])return;
      const action=actions[i][0];
      if(action==="start"){await enterCase("P01");continue;}
      if(action==="case"){const n=await ask("Choose case","Each case keeps its own synthetic data",CASES);if(CASES[n])await enterCase(CASES[n]);continue;}
      if(action==="prev"||action==="next"){await enterCase(CASES[CASES.indexOf(caseId)+(action==="next"?1:-1)]);continue;}
      if(action==="runs"){const all=runs();if(!all.length){await tell("No runs","Choose a case first.");continue;}const n=await ask("Existing runs","Select exact run",all.map(x=>x.caseId+" "+x.runId));if(all[n])remember(all[n].runId);continue;}
      if(action==="env"){await tell("P01 environment",JSON.stringify(io.probeOptions.environment(),null,2));continue;}
      if(action==="version"){
        const result=await manageLazyUpdate(io.updatePlatform(),"select",ask);
        if(result.status==="installed"){await tell("Manager staged",result.version+"\nRerun existing SAM to confirm; the active run is retained.");return;}
        if(result.status!=="cancelled")await tell("Manager update",JSON.stringify(result));
        continue;
      }
      must(r&&m,"No active run");
      if(action==="new"){const c=await ask("New run for "+caseId,"Existing run is retained.",["Create separate run"]);if(c===0)remember(p.create(caseId));continue;}
      if(action.startsWith("blocked")){
        const id=APP_IDS[Number(action.slice(-1))];
        must(!catalogAllows(caseId,PROBE_INFO.manager,id),"catalog unexpectedly permits target");
        const dir=fm.joinPath(p.owned(r).path,"diagnostics-"+token());
        must(!fm.fileExists(dir),"diagnostic collision");fm.createDirectory(dir,true);
        fm.writeString(fm.joinPath(dir,"result.json"),JSON.stringify({caseId,runId:r,manager:PROBE_INFO.manager,scope:"catalog rejection before installation",appId:id,status:"rejected",time:new Date().toISOString()}));
        await tell("Catalog rejected","Not in this fixture manager catalog. No install or removal performed.");continue;
      }
      if(action.startsWith("install")){
        const id=APP_IDS[Number(action.slice(-1))];must(catalogAllows(caseId,PROBE_INFO.manager,id),"catalog rejects target");
        const q=p.paths(r,id),existing=["state.json","program.js"].some(x=>fm.fileExists(fm.joinPath(q.path,x)));
        let version=VERSIONS[0];
        if(existing){const n=await ask("Fixture version "+id,"Select compatible fixture",VERSIONS);if(!VERSIONS[n])continue;version=VERSIONS[n];}
        const result=p.install(r,id,version);
        await tell("Installed fixture",JSON.stringify({id,version,entry:result.entry,before:result.before,after:result.after,entryUnchanged:result.entryUnchanged},null,2));continue;
      }
      if(action==="local"){const result=p.caseTools(r);await tell("Local diagnostics",JSON.stringify(result).slice(0,1200));continue;}
      if(action==="sim"){const result=simulated(caseId),file=fm.joinPath(p.owned(r).path,"simulation-"+token()+".json");must(!fm.fileExists(file),"simulation collision");fm.writeString(file,JSON.stringify(result,null,2));await tell("Simulation only",JSON.stringify(result).slice(0,1200));continue;}
      if(action==="evidence"){
        const report=p.report(r);
        const redact=value=>typeof value==="string"?io.redact(value):Array.isArray(value)?value.map(redact):value&&typeof value==="object"?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,redact(v)])):value;
        const summary=JSON.stringify(redact(report),null,2);
        io.copy(summary);await tell("Evidence copied","Synthetic only. Review private path components before sharing.\n"+summary.slice(0,1200));continue;
      }
      if(action==="missing"){
        must(caseId==="P06","Only P06");
        const c=await ask("Temporarily remove Test Core","Operate A/B independently; restore via existing Bootstrap rescue.",["Confirm"]);
        if(c===0){const adapter=io.updatePlatform(),current=SAMUpdate.inspectInstalled(adapter,"test");must(current.status==="valid"&&current.metadata.version===PROBE_INFO.version,"not confirmed probe core");noPending(adapter,current);adapter.remove(current.paths.core);await tell("Test Core removed","Restore exact approved version after the independent test.");return;}
        continue;
      }
      if(["keep","clear","cleanup"].includes(action)){
        const c=await ask("Confirm isolated removal",action==="cleanup"?"Delete only this owned run after saving all evidence.":action==="clear"?"Clear A current synthetic data.":"Remove A program and keep state.",["Confirm"]);
        if(c===0){if(action==="cleanup"){p.cleanup(r);remember(null);}else p.remove(r,APP_IDS[0],action==="clear");await tell("Done","Synthetic scope only.");}
      }
    }catch(error){await tell("Safe stop",String(error)+"\nActive run retained. Save evidence before further affected operations.");return;}
  }
}
async function run(context){
  const fm=FileManager.local(),hash=s=>SAMUpdate.sha256Hex(Data.fromString(s).getBytes());
  const environment=()=>{const data={device:Device.model(),iOS:Device.systemVersion(),battery:Device.batteryLevel(),script:Script.name(),moduleFilename:module.filename,localDocuments:fm.documentsDirectory(),localLibrary:fm.libraryDirectory(),scriptable:"unknown",iCloud:"unknown"};try{const cloud=FileManager.iCloud();data.cloudDocuments=cloud.documentsDirectory();data.cloudLibrary=cloud.libraryDirectory()}catch(e){data.cloudError=String(e)}return data};
  // Do not initialize iCloud or enumerate evidence just to show the dashboard.
  let redactRoots=null;
  const redact=s=>{
    if(redactRoots===null){let cloudRoots=[];try{const cloud=FileManager.iCloud();cloudRoots=[cloud.documentsDirectory(),cloud.libraryDirectory()]}catch(_){}redactRoots=[[fm.documentsDirectory(),"<local-documents>"],[fm.libraryDirectory(),"<local-library>"],...cloudRoots.map(x=>[x,"<icloud-root>"])].filter(([x])=>typeof x==="string"&&x.length>0).sort((a,b)=>b[0].length-a[0].length);}
    return redactRoots.reduce((v,[x,y])=>v.split(x).join(y),s);
  };
  return runDashboard(context,{fm,probeOptions:{importer:importModule,keychain:Keychain,environment,hash},ask:choose,tell:notify,redact,copy:s=>Pasteboard.copyString(s),updatePlatform:()=>SAMUpdate.createScriptablePlatform()});
}
module.exports=Object.freeze({info:PROBE_INFO,run,createProbe,initial,migrate,validateState,applyEvent,makeRuntime,entrySource,simulated,CASES,createCatalog,selectAdjacent,manageLazyUpdate,dashboardActions,runDashboard});
