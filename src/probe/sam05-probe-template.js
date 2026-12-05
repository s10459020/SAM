// SAM-05 original synthetic probes; no personal data, no network in App fixtures.
// Build prepends the previously verified SAM-14 update engine.
const PROBE_INFO = Object.freeze({version:"__PROBE_VERSION__",manager:"__MANAGER__",managerVersion:"__MANAGER_VERSION__",spec:"1.0.0"});
const APP_IDS = ["sam.probe.a","sam.probe.b"];
const VERSIONS = ["0.1.0","0.2.0","0.3.0"];
const CASES = Array.from({length:16},(_,i)=>"P"+String(i+1).padStart(2,"0"));
function must(ok,msg){if(!ok)throw Error(msg)}
function token(){return Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12)}
function validToken(s){return typeof s==="string"&&/^[a-z0-9-]{6,50}$/.test(s)}
function initial(id){must(APP_IDS.includes(id),"appId");return {schema:1,count:id===APP_IDS[0]?0:100,opIds:[]}}
function validateState(x){must(x&&[1,2].includes(x.schema)&&Number.isSafeInteger(x.count)&&Array.isArray(x.opIds)&&x.opIds.every(validToken)&&new Set(x.opIds).size===x.opIds.length,"invalid state");return x}
function migrate(x,version,id){validateState(x);must(APP_IDS.includes(id)&&VERSIONS.includes(version),"invalid identity");const schema=id===APP_IDS[0]&&version==="0.3.0"?2:1;must(x.schema<=schema,"incompatible downgrade");return {...x,schema,opIds:[...x.opIds]}}
function delta(id,version,action){if(action==="inc-v1")return 1;if(id===APP_IDS[0]&&action==="dec-v1")return -1;if(action==="retired-v1"&&version!=="0.3.0")return 1;throw Error("retired or unknown action")}
function applyEvent(state,id,version,action,opId){must(validToken(opId),"bad opId");const x=migrate(state,version,id);if(x.opIds.includes(opId))return {state:x,status:"duplicate"};const count=x.count+delta(id,version,action);must(Number.isSafeInteger(count),"overflow");return {state:{...x,count,opIds:[...x.opIds,opId]},status:"committed"}}
function makeRuntime(id,version){
  // Separate program identity, fixed module target. Actual Entry performs I/O.
  return "module.exports = "+JSON.stringify({appId:id,version,schema:id===APP_IDS[0]&&version==="0.3.0"?2:1})+";\nmodule.exports.moduleFilename=module.filename||null;\n";
}
function entryMain(params){
  // This function is serialized as a self-contained Scriptable entry fixture.
  const fm=FileManager.local(),root=params.root,id=params.id,runId=params.runId;
  const j=(a,b)=>fm.joinPath(a,b),p=n=>j(root,n),now=()=>new Date().toISOString();
  const uid=()=>Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12);
  const invocation=uid(),start=now(),statePath=p("state.json"),program=p("program.js");
  const logDir=p("events"), eventPath=j(logDir,invocation+".json");
  const record={spec:"1.0.0",caseId:params.caseId,runId,appId:id,invocation,start,requests:0,mode:config.runsInWidget?"widget":config.runsInApp?"app":"other",family:config.widgetFamily||null,parameter:args.widgetParameter||null,action:typeof args.widgetAction==="undefined"?null:args.widgetAction,entry:Script.name(),moduleFilename:module.filename,device:Device.model(),iOS:Device.systemVersion(),battery:Device.batteryLevel(),scriptable:"unknown",status:"observed"};
  const read=()=>JSON.parse(fm.readString(statePath));
  const check=s=>{if(!s||![1,2].includes(s.schema)||!Number.isSafeInteger(s.count)||!Array.isArray(s.opIds))throw Error("invalid state");return s};
  const writeLog=()=>{record.end=now();if(!fm.fileExists(logDir))fm.createDirectory(logDir,true);if(fm.fileExists(eventPath))throw Error("log collision");fm.writeString(eventPath,JSON.stringify(record,null,2))};
  const wait=ms=>new Promise(resolve=>Timer.schedule(ms,false,resolve));
  const trace=(phase,extra={})=>{const f=j(logDir,invocation+"-"+phase+".json");if(!fm.fileExists(logDir))fm.createDirectory(logDir,true);if(fm.fileExists(f))throw Error("trace collision");fm.writeString(f,JSON.stringify({spec:"1.0.0",runId,caseId:params.caseId,appId:id,invocation,phase,time:now(),...extra}))};
  async function action(a,delay=0,retryId=null){
    const opId=retryId||invocation;record.opId=opId;record.input=a;record.phase="read";if(fm.fileExists(p("stop.json"))){record.status="rejected-stop";return check(read())}
    const base=check(read());record.before=base;trace("read",{opId,base,version:runtime.version});
    if(!["inc-v1","dec-v1","retired-v1"].includes(a)||(a==="dec-v1"&&id!=="sam.probe.a")||(a==="retired-v1"&&runtime.version==="0.3.0")){record.status="rejected";return base}
    if(base.schema!==runtime.schema){record.status="rejected-schema";return base}
    if(base.opIds.includes(opId)){record.status="duplicate";return base}
    if(delay)await wait(delay);
    // Deliberately observational compare/re-read; never claim CAS or exclusion.
    const current=check(read());
    const currentProgram=fm.readString(program);
    if(currentProgram!==programBytes||JSON.stringify(current)!==JSON.stringify(base)){record.status="rejected-stale";return current}
    const next={...base,count:base.count+(a==="dec-v1"?-1:1),opIds:[...base.opIds,opId]};
    if(!Number.isSafeInteger(next.count)){record.status="rejected-overflow";return base}
    const staged=p("state-"+invocation+".next");
    if(fm.fileExists(staged))throw Error("stage collision");
    fm.writeString(staged,JSON.stringify(next));
    record.phase="staged";trace("staged",{opId,next});
    if(JSON.stringify(check(read()))!==JSON.stringify(base)||fm.readString(program)!==programBytes){record.status="rejected-stale";fm.remove(staged);return read()}
    // Synthetic only: keep immutable backup per invocation, never claim atomic replacement.
    const backup=p("state-"+invocation+".before");
    fm.copy(statePath,backup);fm.remove(statePath);fm.move(staged,statePath);
    record.phase="committed";const observed=check(read());trace("committed",{opId,observed});record.after=observed;
    record.status=JSON.stringify(observed)===JSON.stringify(next)?"committed":"unknown";if(record.status==="unknown"){if(!fm.fileExists(p("stop.json")))fm.writeString(p("stop.json"),JSON.stringify({reason:"post-commit mismatch",invocation}));}
    return observed;
  }
  let runtime,programBytes;
  async function show(){
    try{
      const expected=j(j(j(j(fm.documentsDirectory(),"SAM"),"test"),"probe-runs"),runId);
      if(root!==j(expected,id)||!["sam.probe.a","sam.probe.b"].includes(id)||!fm.fileExists(j(expected,"owned.json")))throw Error("outside owned synthetic root");
      programBytes=fm.readString(program);const allowed=["0.1.0","0.2.0","0.3.0"].map(version=>"module.exports = "+JSON.stringify({appId:id,version,schema:id==="sam.probe.a"&&version==="0.3.0"?2:1})+";\nmodule.exports.moduleFilename=module.filename||null;\n");if(!allowed.includes(programBytes))throw Error("untrusted fixture bytes");runtime=importModule(program);
      if(runtime.appId!==id||!["0.1.0","0.2.0","0.3.0"].includes(runtime.version))throw Error("wrong runtime");
      record.version=runtime.version;record.schema=runtime.schema;record.programBytes=programBytes.length;record.modulePath=program;record.loadedModuleFilename=runtime.moduleFilename;record.programSource=programBytes;
      let state=check(read());record.before=state;
      if(config.runsInWidget){
        const a=args.widgetAction;
        if(a!=null){const act=typeof a==="string"?a:a.id;if(params.caseId==="P16"){record.status="rejected-conservative";record.input=act;}else if(params.caseId==="P04"&&["wait-1","wait-3","wait-5"].includes(act)){record.phase="bounded-widget-wait";record.input=act;await wait(Number(act.slice(-1))*1000);record.status="completed";}else if(act==="delay-v1"&&["P10","P13"].includes(params.caseId))state=await action("inc-v1",5000);else state=await action(act);}
        const w=new ListWidget();w.addText(id+" · "+runtime.version);w.addText(String(state.count));w.addText(args.widgetParameter||"no parameter");
        w.addText("Probe only");w.refreshAfterDate=new Date(Date.now()+60000);
        // Runtime feature detection. Unsupported native interaction is evidence, not URL fallback.
        const stack=w.addStack();
        const add=(label,actionId)=>{
          if(typeof stack.addButton==="function"){stack.addButton(label,{id:actionId});return true}
          if(typeof w.addButton==="function"){w.addButton(label,{id:actionId});return true}
          return false;
        };
        record.nativeButton=add("+1","inc-v1");if(typeof w.addRefreshButton==="function")w.addRefreshButton("Refresh");if(id==="sam.probe.a")add("-1","dec-v1");
        if(runtime.version==="0.1.0")add("old","retired-v1");if(["P10","P13"].includes(params.caseId))add("Delay +1","delay-v1");if(params.caseId==="P04"){add("1s","wait-1");add("3s","wait-3");add("5s","wait-5");}
        if(!record.nativeButton)w.addText("Native button unavailable");
        record.refreshAfter=w.refreshAfterDate.toISOString();Script.setWidget(w);
      }else{
        const a=new Alert();a.title=id+" "+runtime.version;a.message="Count "+state.count;
        const choices=["inc-v1","dec-v1","retired-v1","unknown","delayed inc 5s","wait 1s","wait 3s","wait 5s","retry fixed op","observe only"];
        choices.forEach(x=>a.addAction(x));a.addCancelAction("Cancel");const n=await a.presentSheet();
        if(n>=0&&n<4){if(params.caseId==="P16"){record.status="rejected-conservative";record.input=choices[n]}else state=await action(choices[n]);}
        if(n===4){if(params.caseId==="P16")record.status="rejected-conservative";else state=await action("inc-v1",5000);}
        if(n>=5&&n<=7){record.phase="bounded wait";await wait([1000,3000,5000][n-5]);record.status="completed";}
        if(n===8){if(params.caseId==="P16")record.status="rejected-conservative";else state=await action("inc-v1",0,"retry-fixed-"+runId);}
        const out=new Alert();out.title=record.status;out.message=JSON.stringify({before:record.before,after:state,opId:record.opId});out.addAction("OK");await out.presentAlert();
      }
      record.after=state;
    }catch(e){record.status="error";record.error=String(e);if(record.phase==="staged"||record.phase==="committed"){try{if(!fm.fileExists(p("stop.json")))fm.writeString(p("stop.json"),JSON.stringify({reason:"interrupted synthetic write",invocation}))}catch(_){}}if(config.runsInWidget){const w=new ListWidget();w.addText("Probe stopped safely");Script.setWidget(w)}else{const a=new Alert();a.title="Probe stopped";a.message=String(e);a.addAction("OK");await a.presentAlert()}}
    finally{try{writeLog()}catch(e){console.log("Evidence write failed: "+String(e))}Script.complete()}
  }
  return show();
}
function entrySource(runId,caseId,id,root){must(validToken(runId)&&CASES.includes(caseId)&&APP_IDS.includes(id),"invalid entry");return "// Variables used by Scriptable.\n// icon-color: deep-blue; icon-glyph: flask;\nawait ("+entryMain.toString()+")("+JSON.stringify({root,id,runId,caseId})+");\n"}
function createProbe(fm,testRoot,options={}){
 const join=(...p)=>p.reduce((a,b)=>fm.joinPath(a,b));
 const base=join(testRoot,"probe-runs"),local=options.entryRoot||fm.documentsDirectory();
 const exists=p=>fm.fileExists(p);
 const read=p=>JSON.parse(fm.readString(p));
 const write=(p,x)=>fm.writeString(p,JSON.stringify(x,null,2)+"\n");
 const mkdir=p=>{if(!exists(p))fm.createDirectory(p,true)};
 const exact=(r)=>{must(validToken(r),"invalid run");return join(base,r)};
 const owned=r=>{const path=exact(r),m=read(join(path,"owned.json"));must(m.runId===r&&m.spec==="1.0.0"&&CASES.includes(m.caseId),"unowned run");return {path,m}};
 const paths=(r,id)=>{must(APP_IDS.includes(id),"invalid app");const {path,m}=owned(r);return {path:join(path,id),entry:join(local,"SAMProbe-"+r+"-"+id.slice(-1)+".js"),m}};
 const create=(caseId,r=token())=>{must(CASES.includes(caseId),"invalid case");const path=exact(r);must(!exists(path),"run collision");mkdir(base);mkdir(path);write(join(path,"owned.json"),{spec:"1.0.0",runId:r,caseId,entries:{},createdAt:new Date().toISOString(),manager:PROBE_INFO.manager});return r};
 function install(r,id,version="0.1.0"){
   must(VERSIONS.includes(version),"invalid version");const {path,entry,m}=paths(r,id);const root=exact(r),own=join(root,"owned.json"),body=entrySource(r,m.caseId,id,path);
   // Never read an unknown existing script to identify it; only known owned entry bytes.
   if(exists(entry)){must(m.entries[id]===body,"unowned entry collision");must(fm.readString(entry)===body,"owned entry changed")}
   else {must(!m.entries[id]||m.entries[id]===body,"ownership mismatch")}
   mkdir(path);mkdir(join(path,"events"));const st=join(path,"state.json"),pg=join(path,"program.js");
   const before=exists(st)?validateState(read(st)):initial(id),after=migrate(before,version,id);must(!exists(join(path,"stop.json")),"synthetic app stopped; save evidence before new run");
   const staged=join(path,"program.next.js"),backup=join(path,"program.before.js"),stagedState=join(path,"state.next.json"),oldState=join(path,"state.before.json"),journal=join(path,"transaction.json");
   must(![staged,backup,stagedState,oldState,journal].some(exists),"pending transaction; stop");
   const code=makeRuntime(id,version);
   fm.writeString(staged,code);write(stagedState,after);must(fm.readString(staged)===code&&JSON.stringify(read(stagedState))===JSON.stringify(after),"stage mismatch");
   write(journal,{version,phase:"staged",before,oldProgram:exists(pg)});
   if(exists(pg))fm.copy(pg,backup);if(exists(st))fm.copy(st,oldState);
   if(exists(pg))fm.remove(pg);fm.move(staged,pg);
   if(exists(st))fm.remove(st);fm.move(stagedState,st);
   must(fm.readString(pg)===code&&JSON.stringify(read(st))===JSON.stringify(after),"promotion mismatch");
   if(!exists(entry)){m.entries[id]=body;write(own,m);must(!exists(entry),"entry collision during install");fm.writeString(entry,body)}
   for(const p of [backup,oldState,journal])if(exists(p))fm.remove(p);
   return {id,version,entry,before,after,entryUnchanged:fm.readString(entry)===body};
 }
 function remove(r,id,clear=false){const {path,entry,m}=paths(r,id);must(m.entries[id],"not owned");must(!exists(join(path,"transaction.json")),"pending transaction; stop");if(exists(entry)){must(fm.readString(entry)===m.entries[id],"entry changed");fm.remove(entry)}const pg=join(path,"program.js");if(exists(pg))fm.remove(pg);if(clear){const st=join(path,"state.json");if(exists(st))fm.remove(st)}return {id,clear}}
 function report(r){const {path,m}=owned(r);const apps=APP_IDS.map(id=>{const p=paths(r,id),st=join(p.path,"state.json"),pg=join(p.path,"program.js"),ev=join(p.path,"events");return {id,entryExists:exists(p.entry),entry:p.entry,program:exists(pg)?fm.readString(pg):null,programSha256:exists(pg)&&options.hash?options.hash(fm.readString(pg)):null,entrySha256:m.entries[id]&&options.hash?options.hash(m.entries[id]):null,state:exists(st)?read(st):null,stateSha256:exists(st)&&options.hash?options.hash(fm.readString(st)):null,events:exists(ev)?fm.listContents(ev).filter(x=>/^[a-z0-9-]+\.json$/.test(x)).map(x=>{const data=read(join(ev,x));if(data.programSource&&options.hash)data.programSha256=options.hash(data.programSource);return data}):[]}});const diagnostics=fm.listContents(path).filter(x=>/^diagnostics-[a-z0-9-]+$/.test(x)).map(x=>join(path,x,"result.json")).filter(exists).map(read);const simulations=fm.listContents(path).filter(x=>/^simulation-[a-z0-9-]+\.json$/.test(x)).map(x=>read(join(path,x)));return {info:PROBE_INFO,run:{...m,entries:Object.keys(m.entries)},apps,diagnostics,simulations}}
 function cleanup(r){const {path,m}=owned(r);for(const id of APP_IDS){const p=paths(r,id);if(m.entries[id]&&exists(p.entry))must(fm.readString(p.entry)===m.entries[id],"entry changed; cleanup stopped")}for(const id of APP_IDS){const p=paths(r,id);if(m.entries[id]&&exists(p.entry))fm.remove(p.entry)}fm.remove(path)}

 function caseTools(r){
   const {path,m}=owned(r),caseId=m.caseId;
   const testDir=join(path,"diagnostics-"+token());must(!exists(testDir),"diagnostic collision");mkdir(testDir);
   const out={caseId,runId:r,scope:"real local file API; synthetic fixtures",start:new Date().toISOString(),observations:[]};
   const add=(name,result)=>out.observations.push({name,result});
   const attempt=(name,fn)=>{try{add(name,fn())}catch(e){add(name,{error:String(e)})}};
   if(caseId==="P01"&&options.environment){add("environment",options.environment());const markers=APP_IDS.map(id=>{const dir=join(testDir,id);mkdir(dir);const p=join(dir,"marker.json"),marker={runId:r,id};write(p,marker);return {id,readback:read(p)}});add("isolated markers",markers)}
   if(caseId==="P02"){
     // Separate controlled collision run, never overwrite the actual run entries.
     const collision=create("P02");const q=paths(collision,APP_IDS[0]);must(!exists(q.entry),"unexpected collision");
     fm.writeString(q.entry,"// synthetic collision sentinel "+collision);
     const original=fm.readString(q.entry);
     attempt("unowned collision",()=>install(collision,APP_IDS[0]));
     add("sentinel unchanged",fm.readString(q.entry)===original);
     must(fm.readString(q.entry)===original,"sentinel changed");
     fm.remove(q.entry);cleanup(collision);
     attempt("path traversal rejected",()=>paths(r,"../outside"));
     attempt("absolute path rejected",()=>paths(r,"/outside"));
   }
   if(caseId==="P03"){
     for(const id of APP_IDS)for(const v of VERSIONS){const dir=join(testDir,id,v);mkdir(dir);const pg=join(dir,"same.js"),idx=join(dir,"index.js");const body=makeRuntime(id,v);fm.writeString(pg,body);fm.writeString(idx,body);
       if(options.importer){attempt(id+" "+v+" absolute",()=>options.importer(pg));attempt(id+" "+v+" index",()=>options.importer(dir));}
       else add(id+" "+v,"importer unavailable");
     }
     add("name-only import","Not attempted for external roots; no unowned import. Absolute and directory fixtures only.");
   }
   if(caseId==="P11"){
     const a=join(testDir,"copy-a"),b=join(testDir,"copy-b");fm.writeString(a,"A");fm.writeString(b,"B");attempt("copy existing destination",()=>{fm.copy(a,b);return fm.readString(b)});add("copy final",fm.readString(b));
     if(options.keychain){const key="SAMProbe-"+r+"-"+token();must(!options.keychain.contains(key),"key collision");try{options.keychain.set(key,"writer-a");options.keychain.set(key,"writer-b");add("keychain sequential overwrite",options.keychain.get(key))}finally{if(options.keychain.contains(key))options.keychain.remove(key)}}
     const old={owner:"A",expires:1},next={owner:"B",expires:3},lease=join(testDir,"lease.json"),counter=join(testDir,"lease-counter.json");write(lease,old);write(counter,{count:0});const stale=read(counter);write(lease,next);write(counter,{count:1,writer:"B"});write(counter,{count:stale.count+1,writer:"A"});add("expired lease counterexample",{old,next,final:read(counter),expected:2,staleWriterHasNoFence:true,scope:"controlled local writes; simulated ordering, not OS overlap"});
   }
   if(caseId==="P12"){
     for(const phase of ["download","verify","stage","backup","promote","confirm"]){
       for(let n=0;n<3;n++){
         const dir=join(testDir,phase+"-"+n);mkdir(dir);
         const live=join(dir,"live.json"),stage=join(dir,"stage.json"),backup=join(dir,"backup.json");
         const prior=initial(APP_IDS[0]),candidate=applyEvent(prior,APP_IDS[0],"0.1.0","inc-v1","fault-000001").state;write(live,prior);
         let injected=false;try{
           if(phase==="download"){fm.writeString(stage,'{"schema":1');throw Error("truncated fake download")}
           if(phase==="verify"){write(stage,candidate);throw Error("synthetic digest mismatch")}
           write(stage,candidate);if(phase==="stage")throw Error("injected stage interruption");
           fm.copy(live,backup);if(phase==="backup")throw Error("injected backup interruption");
           fm.remove(live);if(phase==="promote")throw Error("injected promotion interruption");
           fm.move(stage,live);if(phase==="confirm")throw Error("injected confirmation interruption");
         }catch(e){injected=true;add(phase+"-"+n,{error:String(e),liveExists:exists(live),backupExists:exists(backup),stageExists:exists(stage)})}
         must(injected,"fault not injected");
         if(!exists(live)&&exists(backup))fm.copy(backup,live);
         const recovered=validateState(read(live));add("readback "+phase+"-"+n,recovered);
       }
     }
     attempt("incompatible schema",()=>migrate({schema:2,count:3,opIds:[]},"0.1.0",APP_IDS[0]));
     attempt("truncated state",()=>JSON.parse('{"schema":'));
   }
   if(caseId==="P14"){const file=join(testDir,"manager-state.json");const prior={schema:1,installed:[APP_IDS[0]],catalog:[APP_IDS[0]]};write(file,prior);const before=fm.readString(file);attempt("incompatible Manager schema",()=>{const candidate={schema:99};must(candidate.schema===1,"incompatible Manager state")});attempt("interrupted Manager staging",()=>{fm.writeString(join(testDir,"manager.next.json"),'{"schema":');JSON.parse(fm.readString(join(testDir,"manager.next.json")))});add("manager state unchanged",fm.readString(file)===before);}
   if(caseId==="P15"){add("initial app state",report(r).apps.map(x=>({id:x.id,state:x.state})))}
   if(caseId==="P10"||caseId==="P13"||caseId==="P16"){
     for(const app of report(r).apps){if(!app.state)continue;const committed=app.events.filter(e=>e.status==="committed"),ids=committed.map(e=>e.opId),lost=ids.filter(id=>!app.state.opIds.includes(id)),duplicate=ids.filter((id,i)=>ids.indexOf(id)!==i);const reads=app.events.filter(e=>e.phase==="read"&&e.time),finishes=app.events.filter(e=>e.phase==="committed"&&e.time);const observedPairs=[];for(const x of reads)for(const y of reads){if(x.invocation>=y.invocation)continue;const u=finishes.find(f=>f.invocation===x.invocation),v=finishes.find(f=>f.invocation===y.invocation);if(u&&v&&x.time<v.time&&y.time<u.time)observedPairs.push([x.invocation,y.invocation]);}add("invocation audit "+app.id,{commits:committed.length,lost,duplicate,observedReadCommitOverlapPairs:observedPairs,scope:"observed timestamp intervals only; not proof of exclusive writer"});if(lost.length||duplicate.length){const stop=join(paths(r,app.id).path,"stop.json");if(!exists(stop))write(stop,{reason:"commit reconciliation failure",lost,duplicate});}}
     if(caseId==="P16")add("conservative policy","All mutation events refused in this case. Normal render and state observation allowed; no proven exclusive writer.");
   }
   out.end=new Date().toISOString();write(join(testDir,"result.json"),out);return out;
 }
 return {create,install,remove,report,cleanup,base,owned,paths,caseTools};
}
function simulated(caseId){
 // Independent deterministic fault fixtures, distinct from real phone execution.
 const id=APP_IDS[0],base=initial(id),result={caseId,scope:"synthetic simulation",status:"observed",observations:[]};
 const observe=(name,value)=>result.observations.push({name,value});
 if(caseId==="P03"){for(const id of APP_IDS)for(const version of VERSIONS)observe("module",makeRuntime(id,version))}
 if(caseId==="P08"){for(const a of ["inc-v1","retired-v1","unknown"]){try{observe(a,applyEvent(migrate(base,"0.3.0",id),id,"0.3.0",a,"event-000001"))}catch(e){observe(a,String(e))}}}
 if(caseId==="P10"||caseId==="P11"||caseId==="P16"){
   const a=applyEvent(base,id,"0.1.0","inc-v1","writer-000001"),b=applyEvent(base,id,"0.1.0","inc-v1","writer-000002");
   observe("two reads one base",{a,b,lostIfLastWins:2-b.state.count});
   observe("retry",applyEvent(a.state,id,"0.1.0","inc-v1","writer-000001"));
   observe("candidate policy","No proven CAS; product concurrency BLOCKED pending real evidence.");
 }
 if(caseId==="P12"||caseId==="P13"){for(const phase of ["download","verify","stage","backup","promote","confirm"]){for(let n=0;n<3;n++)observe("fault fixture",{phase,attempt:n+1,scope:"model only",lastKnown:base})}try{migrate(migrate(base,"0.3.0",id),"0.1.0",id)}catch(e){observe("incompatible downgrade",String(e))}try{validateState(JSON.parse('{"schema":1'))}catch(e){observe("truncated data",String(e))}}
 return result;
}
async function choose(title,message,choices){const a=new Alert();a.title=title;a.message=message;choices.forEach(x=>a.addAction(x));a.addCancelAction("Cancel");return a.presentSheet()}
async function notify(title,message){const a=new Alert();a.title=title;a.message=message;a.addAction("OK");await a.presentAlert()}
async function run(context){
 const fm=FileManager.local(),root=fm.joinPath(fm.joinPath(fm.documentsDirectory(),"SAM"),"test");
 must(context&&context.environment==="test"&&context.environmentRoot===root,"Test only");
 const hash=s=>SAMUpdate.sha256Hex(Data.fromString(s).getBytes());
 const environment=()=>{const data={device:Device.model(),iOS:Device.systemVersion(),battery:Device.batteryLevel(),script:Script.name(),moduleFilename:module.filename,localDocuments:fm.documentsDirectory(),localLibrary:fm.libraryDirectory(),scriptable:"unknown",iCloud:"unknown"};try{const cloud=FileManager.iCloud();data.cloudDocuments=cloud.documentsDirectory();data.cloudLibrary=cloud.libraryDirectory()}catch(e){data.cloudError=String(e)}return data};
 const p=createProbe(fm,root,{importer:importModule,keychain:Keychain,environment,hash}),menu=["New P01–P16 run","Open existing run","Manager version / remote update","Environment evidence"];
 const n=await choose("SAM Probe "+PROBE_INFO.manager,PROBE_INFO.version+" · Test only",menu);
 if(n===2){const choice=await choose("Manager "+PROBE_INFO.manager,"M1 A; M2 A/B; M3 B (installed A retained). Select exact next probe release.",["Select remote version","Check update","Reinstall current"]);if(choice>=0){const adapter=SAMUpdate.createScriptablePlatform();try{const res=await manageUpdate(adapter,["select","update","reinstall"][choice]);await notify("Manager update",JSON.stringify(res)+"\nRerun existing SAM to confirm.")}catch(e){await notify("Safe stop",String(e))}}return}
 if(n===3){const data={device:Device.model(),iOS:Device.systemVersion(),battery:Device.batteryLevel(),script:Script.name(),moduleFilename:module.filename,localDocuments:fm.documentsDirectory(),localLibrary:fm.libraryDirectory(),scriptable:"unknown",iCloud:"unknown"};try{const cloud=FileManager.iCloud();data.cloudDocuments=cloud.documentsDirectory();data.cloudLibrary=cloud.libraryDirectory()}catch(e){data.cloudError=String(e)}await notify("P01 environment",JSON.stringify(data,null,2));return}
 if(n<0)return;
 let r;
 if(n===0){const i=await choose("New synthetic run","Choose case; each has independent fixture.",CASES);if(i<0)return;r=p.create(CASES[i])}
 else{if(!fm.fileExists(p.base)){await notify("No runs","Create one first");return}const runs=fm.listContents(p.base).filter(validToken).filter(x=>{try{p.owned(x);return true}catch(_){return false}});if(!runs.length)return;const i=await choose("Existing runs","Select exact run",runs.map(x=>p.owned(x).m.caseId+" "+x));if(i<0)return;r=runs[i]}
 const info=p.owned(r).m;
 const actions=["Install / update A","Install / update B","Show / copy evidence","Run synthetic comparison","Remove A keep data","Remove A clear data","Cleanup this run","Run local diagnostic fixtures","Temporarily remove Test manager Core"];
 const a=await choose(info.caseId+" "+r,"A/B independent entries; never use real apps. M"+PROBE_INFO.manager,actions);
 if(a===0||a===1){const id=APP_IDS[a];must(!(PROBE_INFO.manager==="M1"&&id===APP_IDS[1]&&info.caseId==="P14"),"B not in M1 list");must(!(PROBE_INFO.manager==="M3"&&id===APP_IDS[0]&&info.caseId==="P14"),"A removed from M3 list; installed state retained");const i=await choose("Version "+id,"Explicit fixture selection",VERSIONS);if(i>=0){try{const result=p.install(r,id,VERSIONS[i]);await notify("Installed fixture",JSON.stringify(result,null,2))}catch(e){await notify("Safe stop",String(e))}}}
 if(a===2){const report=p.report(r);const redact=value=>typeof value==="string"?value.split(fm.documentsDirectory()).join("<local-documents>").split(fm.libraryDirectory()).join("<local-library>"):Array.isArray(value)?value.map(redact):value&&typeof value==="object"?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,redact(v)])):value;const cloud=(()=>{try{return FileManager.iCloud().documentsDirectory()}catch(_){return null}})();const cleaned=redact(report);const summary=JSON.stringify(cleaned,null,2);const safeSummary=cloud?summary.split(cloud).join("<icloud-documents>"):summary;Pasteboard.copyString(safeSummary);await notify("Evidence copied","Synthetic evidence only. Inspect/redact private path components before sharing.\n"+summary.slice(0,1200))}
 if(a===3){const data=simulated(info.caseId);const file=fm.joinPath(p.owned(r).path,"simulation-"+token()+".json");fm.writeString(file,JSON.stringify(data,null,2));await notify("Simulation only",JSON.stringify(data).slice(0,1200))}
 if(a===7){const res=p.caseTools(r);await notify("Local diagnostics",JSON.stringify(res).slice(0,1200))}
 if(a===8){must(info.caseId==="P06","Only P06");const c=await choose("Temporarily remove Test Core","Independent A/B must keep running. Restore via existing Bootstrap rescue; no real data.",["Confirm"]);if(c===0){const adapter=SAMUpdate.createScriptablePlatform(),current=SAMUpdate.inspectInstalled(adapter,"test");must(current.status==="valid"&&current.metadata.version===PROBE_INFO.version&&!adapter.exists(current.paths.journal),"not confirmed probe core");adapter.remove(current.paths.core);await notify("Test Core removed","Operate existing A/B independently; recover this exact probe via Bootstrap afterwards.")}}
 if(a===4||a===5||a===6){const c=await choose("Confirm isolated removal","Only this owned synthetic run. "+(a===5?"Delete A current data.":a===6?"Delete all run evidence after saving.":"Keep A state."),["Confirm"]);if(c===0){if(a===6)p.cleanup(r);else p.remove(r,APP_IDS[0],a===5);await notify("Done","Synthetic scope only")}}
}
module.exports=Object.freeze({info:PROBE_INFO,run,createProbe,initial,migrate,validateState,applyEvent,makeRuntime,entrySource,simulated,CASES});
