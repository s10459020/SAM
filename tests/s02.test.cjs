"use strict";
const assert=require("node:assert/strict"),crypto=require("node:crypto"),path=require("node:path");
const {engine,sha256Hex}=require("../src/r2/sam.js");
const enc=s=>Array.from(Buffer.from(s)),dec=b=>Buffer.from(b).toString(),hash=b=>crypto.createHash("sha256").update(Buffer.from(b)).digest("hex");
const catalog=[{appId:"moneywidget",name:"MoneyWidget",repository:"fixture/MW",repositoryId:42,entry:{official:"MoneyWidget",test:"MoneyWidget-Test"}}];
const root="/docs/SAM-R2/test/apps/moneywidget",base="https://api.github.com/repos/fixture/MW",entry="/docs/MoneyWidget-Test.js";
function fixture(v="1.0.0",ch="test",badHealth=false){
 const commit="a".repeat(40),stem="sam-app-moneywidget-"+ch,tag=stem+"-v"+v,identity={component:"app",packageId:"moneywidget",channel:ch,version:v,buildCommit:commit,api:1};
 const code=enc("module.exports={describe:()=>({..."+JSON.stringify(identity)+",filename:module.filename}),health:c=>({..."+JSON.stringify(identity)+",filename:module.filename,nonce:c.nonce,healthy:"+(!badHealth)+",compatible:true}),run:()=>{}}");
 const man=enc(JSON.stringify({schema:"sam-package-release/v1",...identity,updaterApi:{min:1,maxExclusive:2},asset:{name:stem+".js",bytes:code.length,sha256:hash(code)},compat:{platform:"scriptable-ios",dataSchema:{readMin:1,readMax:1,write:1}}}));
 const asset=(id,name,b)=>({id,name,state:"uploaded",size:b.length,digest:"sha256:"+hash(b),url:base+"/releases/assets/"+id});
 const release={id:1,draft:false,prerelease:ch==="test",published_at:"fixture",tag_name:tag,target_commitish:commit,assets:[asset(2,stem+".js",code),asset(3,stem+".manifest.json",man)]};
 const remote=new Map(),json=(u,v)=>remote.set(u,enc(JSON.stringify(v)));
 json("https://api.github.com/repositories/42",{id:42,full_name:"fixture/MW",private:false});
 json(base+"/releases?per_page=30&page=1",[release]);json(base+"/releases/1",release);json(base+"/git/ref/tags/"+tag,{ref:"refs/tags/"+tag,object:{type:"commit",sha:commit}});
 remote.set(base+"/releases/assets/2",code);remote.set(base+"/releases/assets/3",man);
 return {remote,release};
}
function platform(f=fixture()){
 const files=new Map([["/docs/SAM.js",enc("original")],["/docs/OldMoneyWidget.json",enc("old-data")]]),dirs=new Set(["/docs"]),writes=[],requests=[];
 const p={files,dirs,writes,requests,remote:f.remote,documents:()=>"/docs",join:path.posix.join,entryPath:n=>"/docs/"+n+".js",entrySource:(id,ch)=>"fixture entry "+id+" "+ch,exists:x=>files.has(x)||dirs.has(x),read:x=>{assert(files.has(x),x);return [...files.get(x)]},encode:enc,decode:dec,write:(x,b)=>{assert(dirs.has(path.posix.dirname(x)),x);files.set(x,[...b]);writes.push(x)},mkdir:x=>{assert(dirs.has(path.posix.dirname(x)));dirs.add(x);writes.push(x)},copy:(a,b)=>{assert(!files.has(b));p.write(b,p.read(a))},remove:x=>{assert(files.has(x));files.delete(x);writes.push(x)},compile:s=>new Function("module","exports",s),load:x=>{const m={filename:x,exports:{}};new Function("module","exports",dec(p.read(x)))(m,m.exports);return m.exports},nonce:()=>"test",canMutate:()=>true,preflight:()=>true,approve:async()=>true,request:async u=>{requests.push(u);assert(p.remote.has(u),u);return {status:200,url:u,bytes:p.remote.get(u)}}};
 return p;
}
let n=0;async function test(name,f){await f();n++;console.log("PASS",name)}
const setup=()=>{const p=platform();return [p,engine(p,catalog)]};
async function installed(p,e){assert.equal((await e.install("moneywidget","test")).status,"STAGED");assert.equal((await e.confirm("moneywidget","test")).status,"CONFIRMED")}
(async()=>{
await test("inherited SHA256",()=>{for(const x of ["","abc","測試", "x".repeat(1000)])assert.equal(sha256Hex(enc(x)),hash(enc(x)))});
await test("unconfigured production catalog is closed",async()=>{const p=platform(),e=engine(p,[{...catalog[0],repository:null,repositoryId:null}]);assert.equal(e.listApps("official")[0].status,"SOURCE_NOT_CONFIGURED");await assert.rejects(e.install("moneywidget","official"),/SOURCE_NOT_CONFIGURED/);assert.equal(p.writes.length,0)});
await test("install confirm preserve old scripts and data",async()=>{const [p,e]=setup();await installed(p,e);assert.equal(e.listApps("test")[0].version,"1.0.0");assert.equal(dec(p.read("/docs/SAM.js")),"original");assert.equal(dec(p.read("/docs/OldMoneyWidget.json")),"old-data")});
await test("cancel is read-only",async()=>{const [p,e]=setup();p.approve=async()=>false;assert.equal((await e.install("moneywidget","test")).status,"CANCELLED");assert.equal(p.writes.length,0);assert(!p.requests.includes(base+"/releases/assets/2"))});
await test("bad app and channel",async()=>{const [p,e]=setup();await assert.rejects(e.install("../bad","test"));await assert.rejects(e.install("moneywidget","bad"));assert.equal(p.requests.length,0)});
await test("unknown entry refuses",async()=>{const [p,e]=setup();p.files.set(entry,enc("unowned"));await assert.rejects(e.install("moneywidget","test"),/ENTRY_COLLISION/);assert.equal(p.writes.length,0)});
await test("wrong repository identity",async()=>{const [p,e]=setup();p.remote.set("https://api.github.com/repositories/42",enc('{"id":43}'));await assert.rejects(e.install("moneywidget","test"),/REPO/);assert.equal(p.writes.length,0)});
await test("tampered manifest",async()=>{const [p,e]=setup();p.remote.set(base+"/releases/assets/3",enc("{}"));await assert.rejects(e.install("moneywidget","test"),/BYTES_HASH/);assert.equal(p.writes.length,0)});
await test("tampered payload",async()=>{const [p,e]=setup();p.remote.set(base+"/releases/assets/2",enc("bad"));await assert.rejects(e.install("moneywidget","test"),/BYTES_HASH/);assert.equal(p.writes.length,0)});
await test("offline safe stop",async()=>{const [p,e]=setup();p.request=async()=>{throw Error("offline")};await assert.rejects(e.install("moneywidget","test"),/offline/);assert.equal(p.writes.length,0)});
await test("unproven mutation gate",async()=>{const [p,e]=setup();p.canMutate=()=>false;await assert.rejects(e.install("moneywidget","test"),/EXECUTION_BOUNDARY_UNPROVEN/);assert.equal(p.writes.length,0)});
await test("upgrade same version and downgrade",async()=>{const [p,e]=setup();await installed(p,e);p.files.set(root+"/data/budget.json",enc("sentinel"));assert.equal((await e.install("moneywidget","test")).status,"UNCHANGED");p.remote=fixture("1.1.0").remote;await installed(p,e);assert.equal(dec(p.read(root+"/data/budget.json")),"sentinel");p.remote=fixture().remote;await assert.rejects(e.install("moneywidget","test"),/DOWNGRADE/)});
await test("same version changed bytes",async()=>{const [p,e]=setup();await installed(p,e);p.remote=fixture("1.0.0","test",true).remote;await assert.rejects(e.install("moneywidget","test"),/SAME_VERSION_DRIFT/)});
await test("incompatible candidate safe stop",async()=>{const [p,e]=setup();p.preflight=()=>false;await assert.rejects(e.install("moneywidget","test"),/DATA_COMPAT_UNPROVEN/);assert(!p.exists(root+"/program.js"));assert(p.exists(root+"/pending.json"))});
await test("stale health retains backup",async()=>{const [p,e]=setup();await installed(p,e);p.remote=fixture("1.1.0","test",true).remote;await e.install("moneywidget","test");await assert.rejects(e.confirm("moneywidget","test"),/LOADED_IDENTITY/);assert(p.exists(root+"/recovery.js"));assert(p.exists(root+"/pending.json"))});
await test("interrupted promotion rejects reentry",async()=>{const [p,e]=setup();const w=p.write;p.write=(x,b)=>{if(x.endsWith("/program.js"))throw Error("injected");w(x,b)};await assert.rejects(e.install("moneywidget","test"),/injected/);await assert.rejects(e.install("moneywidget","test"),/PENDING_SAFE_STOP/)});
await test("remove retain data and reinstall",async()=>{const [p,e]=setup();await installed(p,e);p.files.set(root+"/data/budget.json",enc("sentinel"));assert.equal((await e.remove("moneywidget","test")).status,"REMOVED_DATA_KEPT");assert(!p.exists(entry));assert.equal(dec(p.read(root+"/data/budget.json")),"sentinel");await installed(p,e);assert.equal(dec(p.read(root+"/data/budget.json")),"sentinel")});
await test("official and test isolation",async()=>{const [p,e]=setup();await installed(p,e);p.remote=fixture("1.0.0","official").remote;await e.install("moneywidget","official");await e.confirm("moneywidget","official");assert(p.exists("/docs/MoneyWidget.js"));assert(p.exists(entry));assert.equal(e.listApps("test")[0].version,"1.0.0")});
await test("generated standalone entry syntax and fixed environment",()=>{
 const {managedEntry}=require("../src/r2/sam.js");const a=managedEntry("moneywidget","test"),b=managedEntry("moneywidget","official");new Function(a);new Function(b);assert.notEqual(a,b);assert(a.includes("PENDING_SAFE_STOP"));assert(a.includes("BYTES_HASH"));assert.throws(()=>managedEntry("../bad","test"));assert.throws(()=>managedEntry("moneywidget","other"));
});
await test("cooperative no-overwrite admission, collision and cleanup",async()=>{
 const {withAppLock}=require("../src/r2/sam.js");const f=new Map();let seq=0;global.UUID={string:()=>String(++seq)};
 const fm={documentsDirectory:()=>"/docs",joinPath:path.posix.join,fileExists:x=>f.has(x),readString:x=>f.get(x),writeString:(x,v)=>f.set(x,v),copy:(a,b)=>{if(f.has(b))throw Error("exists");f.set(b,f.get(a))},remove:x=>f.delete(x)};
 let gate,entered;const enteredP=new Promise(r=>entered=r),hold=new Promise(r=>gate=r);
 const a=withAppLock(fm,"moneywidget","test",async check=>{check();entered();await hold;check();return "ok"});await enteredP;
 await assert.rejects(withAppLock(fm,"moneywidget","test",async()=>assert.fail("second writer")),/APP_BUSY_OR_INTERRUPTED/);
 assert.equal(await withAppLock(fm,"moneywidget","official",async check=>{check();return 7}),7);
 gate();assert.equal(await a,"ok");assert.equal(f.size,0);
 await assert.rejects(withAppLock(fm,"moneywidget","test",async()=>{throw Error("work failure")}),/work failure/);assert.equal(f.size,0);
 delete global.UUID;
});
await test("native adapter actual staged install/update/remove with nonempty opaque data",async()=>{
 const {native,managedEntry}=require("../src/r2/sam.js");const vm=require("node:vm");
 const f=fixture(),p=platform(f);let counter=0,healthCalls=0,runCalls=0;
 // Scriptable surface doubles use the same byte-backed storage as the existing fixture.
 const data=b=>({getBytes:()=>[...b],toRawString:()=>dec(b)});
 const fm={documentsDirectory:()=>"/docs",joinPath:path.posix.join,fileExists:p.exists,read:x=>data(p.read(x)),readString:x=>dec(p.read(x)),write:(x,v)=>p.write(x,v.getBytes()),writeString:(x,v)=>p.write(x,enc(v)),createDirectory:p.mkdir,copy:p.copy,remove:p.remove,isDirectory:x=>p.dirs.has(x),listContents:x=>[...p.files.keys(),...p.dirs].filter(y=>path.posix.dirname(y)===x&&y!==x).map(y=>path.posix.basename(y))};
 const cloud={...fm,documentsDirectory:()=>"/cloud"};p.dirs.add("/cloud");
 // Read the exact source in a separate context so module.filename is a real candidate Scriptable path.
 const source=require("node:fs").readFileSync(require.resolve("../src/r2/sam.js"),"utf8");
 class Req{constructor(u){this.u=u}async load(){const r=await p.request(this.u);this.response={statusCode:r.status,url:r.url};return data(r.bytes)}}
 class Alert{addAction(){}addCancelAction(){}async presentAlert(){return 0}}
 const context={module:{filename:"/docs/SAM.js",exports:{}},FileManager:{local:()=>fm,iCloud:()=>cloud},Data:{fromString:s=>data(enc(s)),fromBytes:b=>data(b),fromFile:x=>data(p.read(x))},UUID:{string:()=>String(++counter)},Request:Req,Alert,importModule:x=>{const m=p.load(x);const h=m.health;m.health=c=>{healthCalls++;return h(c)};m.run=async c=>{c.assertLock();runCalls++};return m},console};
 vm.runInNewContext(source,context);
 const e=context.module.exports.native(catalog);
 assert.equal((await e.install("moneywidget","test")).status,"STAGED");
 assert.equal((await e.confirm("moneywidget","test")).status,"CONFIRMED");
 const entryBytes=p.read(entry);p.files.set(root+"/data/budget.json",enc("opaque-sentinel"));
 p.remote=fixture("1.1.0").remote;
 assert.equal((await e.install("moneywidget","test")).status,"STAGED");
 assert.equal((await e.confirm("moneywidget","test")).status,"CONFIRMED");
 assert.deepEqual(p.read(entry),entryBytes);
 assert.equal(dec(p.read(root+"/data/budget.json")),"opaque-sentinel");
 // Actual generated entry executes its own identity checks and independent run.
 await vm.runInNewContext(dec(entryBytes),{...context,config:{runsInWidget:true},args:{},Script:{complete(){}}});
 assert.equal(runCalls,1);assert(healthCalls>=3);
 assert.equal((await e.remove("moneywidget","test")).status,"REMOVED_DATA_KEPT");
 assert(!p.exists(entry));assert.equal(dec(p.read(root+"/data/budget.json")),"opaque-sentinel");
 assert.equal((await e.install("moneywidget","test")).status,"STAGED");assert.equal((await e.confirm("moneywidget","test")).status,"CONFIRMED");
 assert.equal(dec(p.read(root+"/data/budget.json")),"opaque-sentinel");assert.equal(dec(p.read("/docs/SAM.js")),"original");
});
await test("installed entry recovery admits only exact verified foreground recovery; visible fail closed",async()=>{
 const {managedEntry}=require("../src/r2/sam.js"),vm=require("node:vm");
 const p=platform(fixture());const e=engine(p,catalog);await installed(p,e);
 let counter=0,runCalls=0,completeCalls=0,alerts=[],widgets=[],mode="recovery",contextSeen=null;
 const data=b=>({getBytes:()=>[...b]});
 const fm={documentsDirectory:()=>"/docs",joinPath:path.posix.join,fileExists:p.exists,readString:x=>dec(p.read(x)),writeString:(x,v)=>p.write(x,enc(v)),copy:(a,b)=>{if(p.exists(b))throw Error("exists");p.copy(a,b)},remove:p.remove};
 class Alert{addAction(){}async presentAlert(){alerts.push(this.title);return 0}}
 class ListWidget{constructor(){this.text=[]}addText(s){this.text.push(s)}}
 const importModule=x=>{const m=p.load(x),old=m.health;m.health=c=>{const h=old(c);if(mode==="recovery")return {...h,healthy:false,compatible:false,error:"RECOVERY_REQUIRED"};if(mode==="wrongNonce")return {...h,nonce:"bad",healthy:false,compatible:false,error:"RECOVERY_REQUIRED"};if(mode==="wrongIdentity")return {...h,channel:"official",healthy:false,compatible:false,error:"RECOVERY_REQUIRED"};if(mode==="corrupt")return {...h,healthy:false,compatible:false,error:"CORRUPT"};if(mode==="schema")return {...h,healthy:true,compatible:false,error:"DATA_COMPAT"};return h};m.run=async c=>{c.assertLock();contextSeen=c;runCalls++};return m};
 const exec=(config,args={})=>vm.runInNewContext(managedEntry("moneywidget","test"),{FileManager:{local:()=>fm},Data:{fromFile:x=>data(p.read(x))},UUID:{string:()=>String(++counter)},importModule,Alert,ListWidget,config,args,console:{error(){}},Script:{complete(){completeCalls++},setWidget(w){widgets.push(w)}}});
 const before=dec(p.read(root+"/program.js"));p.files.set(root+"/data/state.json",enc("opaque state"));
 await exec({runsInApp:true,runsInWidget:false});assert.equal(runCalls,1);assert.equal(contextSeen.channel,"test");assert.equal(dec(p.read(root+"/data/state.json")),"opaque state");
 await exec({runsInWidget:true});assert.equal(runCalls,1);assert.equal(widgets.length,1);
 await exec({runsInApp:true},{widgetAction:{id:"x"}});assert.equal(runCalls,1);
 await exec({runsInApp:true},{queryParameters:{samAction:"recover"}});assert.equal(runCalls,1);
 for(const x of ["wrongNonce","wrongIdentity","corrupt","schema"]){mode=x;await exec({runsInApp:true});assert.equal(runCalls,1)}
 mode="recovery";p.files.set(root+"/pending.json",enc("{}"));await exec({runsInApp:true});assert.equal(runCalls,1);p.files.delete(root+"/pending.json");
 p.files.set(root+"/program.js",enc("bad"));await exec({runsInApp:true});assert.equal(runCalls,1);p.files.set(root+"/program.js",enc(before));
 mode="healthy";await exec({runsInWidget:true});assert.equal(runCalls,2);assert.equal(completeCalls,11);assert.equal(alerts.length,8);
 assert.equal(dec(p.read(root+"/data/state.json")),"opaque state");
});
console.log("S02 PASS",n);
})().catch(e=>{console.error(e);process.exitCode=1});
