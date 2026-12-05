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
await test("unconfigured production catalog is closed",async()=>{const p=platform(),e=engine(p);assert.equal(e.listApps("official")[0].status,"SOURCE_NOT_CONFIGURED");await assert.rejects(e.install("moneywidget","official"),/SOURCE_NOT_CONFIGURED/);assert.equal(p.writes.length,0)});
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
console.log("S02 PASS",n);
})().catch(e=>{console.error(e);process.exitCode=1});
