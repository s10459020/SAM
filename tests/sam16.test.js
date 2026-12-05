"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),dir=v=>path.join(root,"artifacts","sam-16",v),load=v=>require(path.join(dir(v),"sam-core-test.js"));
const P=load("0.8.0"),Q=load("0.9.0"),R=load("0.10.0"),A="sam.probe.a",B="sam.probe.b";
const old=fs.readFileSync(path.join(__dirname,"sam14.test.js"),"utf8").split("(async()=>{")[0];
const {loadBootstrap,fakePlatform,utf8,response}=new Function("require","__dirname",old+"\nreturn {loadBootstrap,fakePlatform,utf8,response};")(require,__dirname);
const oldProbe=fs.readFileSync(path.join(__dirname,"sam05.test.js"),"utf8").split("const tests=[]")[0];
const {memory}=new Function("require","__dirname",oldProbe+"\nreturn {memory};")(require,__dirname);
const API="https://api.github.com",RELEASE=API+"/repos/s10459020/SAM/releases",REPO=API+"/repositories/1483096369";
const cases=[];const test=(name,fn)=>cases.push([name,fn]);
let api;
function json(p,url,x){p.requests.set(url,response(utf8(JSON.stringify(x))))}
function remote(p,v,n,options={}){
  const base=20000+n*10,code=options.bytes||utf8("module.exports={run:async()=>{},info:{version:"+JSON.stringify(v)+"}};\n");
  const manifest={schema:"sam-core-release/v1",channel:"test",version:v,dataSchema:1,entry:"module.exports.run",bootstrap:{min:"1.0.0",maxExclusive:"2.0.0"},releaseTag:"sam-core-test-v"+v,buildCommit:"a".repeat(40),asset:{name:"sam-core-test.js",bytes:code.length,sha256:api.sha256Hex(code)},...options.manifest};
  const mb=utf8(JSON.stringify(manifest));
  const asset=(name,bytes,id)=>({id,name,size:bytes.length,state:"uploaded",digest:"sha256:"+api.sha256Hex(bytes),url:RELEASE+"/assets/"+id});
  const core=asset("sam-core-test.js",code,base+2),man=asset("sam-core-test.manifest.json",mb,base+3);
  const release={id:base+1,tag_name:"sam-core-test-v"+v,draft:false,prerelease:true,assets:[core,man],...options.release};
  json(p,REPO,{id:1483096369,full_name:"s10459020/SAM",private:false});
  json(p,RELEASE+"/"+release.id,release);p.requests.set(core.url,response(code));p.requests.set(man.url,response(mb));
  return {version:v,release,asset:core,manifestAsset:man,manifest,code,mb};
}
function pages(p,items){for(let i=0;i<Math.ceil(items.length/10)+1;i++)json(p,RELEASE+"?per_page=10&page="+(i+1),items.slice(i*10,i*10+10).map(x=>x.release))}
function metadata(x){return {repositoryId:1483096369,version:x.version,releaseId:x.release.id,releaseTag:x.release.tag_name,assetId:x.asset.id,assetName:x.asset.name,bytes:x.asset.size,sha256:x.manifest.asset.sha256,dataSchema:x.manifest.dataSchema}}
const assets=p=>p.requestLog.filter(x=>x.includes("/assets/"));
const listings=p=>p.requestLog.filter(x=>x.includes("?per_page="));
const choice=labels=>async(_t,_m,options)=>{const x=labels.shift();if(x===undefined||x===null)return -1;const i=options.findIndex(a=>a===x||a.startsWith(x));assert.ok(i>=0,"missing action "+x+" in "+JSON.stringify(options));return i;};
async function setup(){
  const p=fakePlatform(),a=remote(p,"0.8.0",8,{bytes:Array.from(fs.readFileSync(path.join(dir("0.8.0"),"sam-core-test.js")))}),b=remote(p,"0.9.0",9,{bytes:Array.from(fs.readFileSync(path.join(dir("0.9.0"),"sam-core-test.js")))}),c=remote(p,"0.10.0",10,{bytes:Array.from(fs.readFileSync(path.join(dir("0.10.0"),"sam-core-test.js")))});
  json(p,RELEASE+"?per_page=20",[a.release]);
  const installed=await api.fetchAndInstall(p,"test");assert.equal(installed.status,"installed");api.confirmPendingLoad(p,"test");p.writeText(installed.installed.paths.counterData,'{"schema":1,"count":9}');
  pages(p,[c,b,a]);p.requestLog.length=0;return {p,a,b,c};
}
const current=p=>api.inspectInstalled(p,"test").metadata.version;
const preserved=p=>assert.equal(p.readText(api.pathsFor(p,"test").counterData),'{"schema":1,"count":9}');
for(const n of [1,10,20,100])test("first screen bounded with "+n+" release fixtures",async()=>{
  const p=fakePlatform(),items=Array.from({length:n},(_,i)=>remote(p,"1."+(n-i)+".0",n-i));pages(p,items);
  const c=await P.createCatalog(p);
  assert.equal(await P.selectAdjacent(c,metadata(items[0]),async()=>-1),null);
  assert.equal(p.requestLog.length,2);assert.equal(assets(p).length,0);
  console.log("FIRST_SCREEN candidates="+n+" requests="+p.requestLog.length+" manifest=0 core=0");
});
test("within-page arrows add no requests; explicit next page adds one",async()=>{
  const p=fakePlatform(),items=Array.from({length:20},(_,i)=>remote(p,"1."+(20-i)+".0",20-i));pages(p,items);
  const c=await P.createCatalog(p);
  await P.selectAdjacent(c,metadata(items[8]),choice(["↓ Older","↓ Next page",null]));
  assert.equal(p.requestLog.length,3);assert.equal(assets(p).length,0);assert.equal(listings(p).length,2);
});
test("installed version outside page is labeled, never scans automatically",async()=>{
  const p=fakePlatform(),items=Array.from({length:100},(_,i)=>remote(p,"1."+(100-i)+".0",100-i));pages(p,items);
  const c=await P.createCatalog(p);
  await P.selectAdjacent(c,metadata(items[80]),async(_t,message)=>{assert.match(message,/not on this page/);return -1});
  assert.equal(p.requestLog.length,2);assert.equal(assets(p).length,0);
});
test("browse cancel performs no asset downloads or state mutation",async()=>{
  const {p}=await setup();const result=await P.manageLazyUpdate(p,"select",choice(["↑ Newer",null]));
  assert.equal(result.status,"cancelled");assert.equal(p.requestLog.length,2);assert.equal(assets(p).length,0);assert.equal(current(p),"0.8.0");preserved(p);
});
test("exact selected update downloads only its manifest and Core",async()=>{
  const {p,b}=await setup();const result=await P.manageLazyUpdate(p,"select",choice(["↑ Newer","Use 0.9.0"]));
  assert.equal(result.version,"0.9.0");assert.deepEqual(assets(p),[b.manifestAsset.url,b.asset.url]);assert.equal(p.requestLog.length,5);
  api.confirmPendingLoad(p,"test");assert.equal(current(p),"0.9.0");assert.ok(!p.exists(api.pathsFor(p,"test").journal));preserved(p);
  p.requestLog.length=0;const back=await Q.manageLazyUpdate(p,"select",choice(["↓ Older","Use 0.8.0"]));assert.equal(back.version,"0.8.0");api.confirmPendingLoad(p,"test");preserved(p);
});
test("selected approval cancellation downloads only selected manifest",async()=>{
  const {p,b}=await setup();p.confirm=async()=>false;
  assert.equal((await P.manageLazyUpdate(p,"select",choice(["↑ Newer","Use 0.9.0"]))).status,"cancelled");
  assert.deepEqual(assets(p),[b.manifestAsset.url]);assert.equal(p.requestLog.length,4);assert.equal(current(p),"0.8.0");preserved(p);
});
test("same version normal no-op, exact reinstall bypasses history list",async()=>{
  const {p,a}=await setup();
  assert.equal((await P.manageLazyUpdate(p,"select",choice(["Use 0.8.0"]))).status,"unchanged");assert.deepEqual(assets(p),[a.manifestAsset.url]);
  p.requestLog.length=0;assert.equal((await P.manageLazyUpdate(p,"reinstall")).status,"installed");assert.equal(listings(p).length,0);assert.equal(p.requestLog.length,4);assert.deepEqual(assets(p),[a.manifestAsset.url,a.asset.url]);
  api.confirmPendingLoad(p,"test");preserved(p);
});
test("latest visible numeric tag ordering, never lexicographic",async()=>{
  const {p,c}=await setup();assert.equal((await P.manageLazyUpdate(p,"update")).version,"0.10.0");assert.deepEqual(assets(p),[c.manifestAsset.url,c.asset.url]);api.confirmPendingLoad(p,"test");preserved(p);
});
test("target mutated since list: reject before manifest download",async()=>{
  const {p,b}=await setup();json(p,RELEASE+"/"+b.release.id,{...b.release,assets:b.release.assets.map(a=>a.id===b.asset.id?{...a,digest:"sha256:"+"0".repeat(64)}:a)});
  await assert.rejects(P.manageLazyUpdate(p,"select",choice(["↑ Newer","Use 0.9.0"])),/identity changed/);assert.equal(assets(p).length,0);assert.equal(current(p),"0.8.0");preserved(p);
});
test("same installed version metadata conflict blocks selection and reinstall",async()=>{
  const {p,a,b,c}=await setup();const bad={...a,release:{...a.release,assets:a.release.assets.map(z=>z.id===a.asset.id?{...z,size:z.size+1}:z)}};
  pages(p,[c,b,bad]);json(p,RELEASE+"/"+a.release.id,bad.release);
  await assert.rejects(P.manageLazyUpdate(p,"select",async()=>-1),/same-version/);await assert.rejects(P.manageLazyUpdate(p,"reinstall"),/changed/);assert.equal(assets(p).length,0);preserved(p);
});
test("draft stable wrong tag or wrong asset metadata excluded",async()=>{
  const {p,a,b,c}=await setup();const draft={...b,release:{...b.release,draft:true}},stable={...c,release:{...c.release,prerelease:false}};
  pages(p,[draft,stable,a,{...b,release:{...b.release,tag_name:"v0.9.0"}}]);
  const cat=await P.createCatalog(p);const page=await cat.page(1);assert.deepEqual(page.entries.map(x=>x.version),["0.8.0"]);assert.equal(page.rejected.length,3);assert.equal(assets(p).length,0);
});
test("incompatible selected schema fails before Core download",async()=>{
  const {p,a,c}=await setup(),b=remote(p,"0.9.0",9,{manifest:{dataSchema:2}});pages(p,[c,b,a]);
  await assert.rejects(P.manageLazyUpdate(p,"select",choice(["↑ Newer","Use 0.9.0"])),/schema/);assert.deepEqual(assets(p),[b.manifestAsset.url]);assert.equal(current(p),"0.8.0");preserved(p);
});
test("wrong manifest version is refused",async()=>{
  const {p,a,c}=await setup(),b=remote(p,"0.9.0",9,{manifest:{version:"0.7.0"}});pages(p,[c,b,a]);
  await assert.rejects(P.manageLazyUpdate(p,"select",choice(["↑ Newer","Use 0.9.0"])),/version mismatch/);assert.deepEqual(assets(p),[b.manifestAsset.url]);preserved(p);
});
test("truncated selected Core or offline keeps current intact",async()=>{
  const {p,b}=await setup();p.requests.set(b.asset.url,response(b.code.slice(0,-1)));
  await assert.rejects(P.manageLazyUpdate(p,"select",choice(["↑ Newer","Use 0.9.0"])),/bytes/);assert.equal(current(p),"0.8.0");preserved(p);
  p.requests.clear();await assert.rejects(P.manageLazyUpdate(p,"select",async()=>-1));assert.equal(current(p),"0.8.0");preserved(p);
});
test("pending transaction refused before remote call",async()=>{
  const {p}=await setup();p.writeText(api.pathsFor(p,"test").journal,"{}");
  await assert.rejects(P.manageLazyUpdate(p,"select",async()=>-1),/pending transaction/);assert.equal(p.requestLog.length,0);preserved(p);
});
test("promotion interruption preserves prior and synthetic data",async()=>{
  const {p}=await setup(),core=api.pathsFor(p,"test").core,move=p.move;let once=true;
  p.move=(a,b)=>{if(b===core&&once){once=false;throw Error("injected promotion failure")}move(a,b)};
  await assert.rejects(P.manageLazyUpdate(p,"select",choice(["↑ Newer","Use 0.9.0"])));
  assert.equal(current(p),"0.8.0");preserved(p);
});
const T="/documents/SAM/test";
function ioFor(fm,labels,extra={}){
 const seen=[],notifications=[],exports=[];
 return {seen,notifications,exports,fm,probeOptions:{environment:()=>({device:"mock"}),hash:s=>api.sha256Hex(utf8(s))},
   ask:async(t,m,a)=>{seen.push({title:t,message:m,actions:a});return choice(labels)(t,m,a)},
   tell:async(t,m)=>notifications.push({t,m}),redact:s=>s,copy:s=>exports.push(JSON.parse(s)),updatePlatform:()=>{throw Error("no remote expected")},...extra};
}
const context={environment:"test",environmentRoot:T};
test("same dashboard invocation installs A/B, runs diagnostics and exports one retained run",async()=>{
  const fm=memory(),io=ioFor(fm,["Start P01","Install / update A","Install / update B","Run local diagnostic","Show / copy evidence",null]);
  await P.runDashboard(context,io);assert.equal(io.exports.length,1);
  const report=io.exports[0];assert.equal(report.run.caseId,"P01");assert.deepEqual(report.apps.map(x=>x.state.count),[0,100]);assert.equal(report.diagnostics.length,1);
  assert.equal(io.seen.filter(x=>x.title.startsWith("SAM Probe")).length,6);
  assert.equal(io.seen.filter(x=>x.title.startsWith("Fixture version")).length,0);
  const second=ioFor(fm,["Show / copy evidence",null]);await P.runDashboard(context,second);assert.equal(second.exports[0].run.runId,report.run.runId);
});
test("old owned run and exact entry bytes preserved, case switch is independent",async()=>{
  const fm=memory(),old=require(path.join(root,"artifacts","sam-05","0.5.0","sam-core-test.js")),q=old.createProbe(fm,T),run=q.create("P01","run-old-001"),a=q.install(run,A);
  const entry=fm.readString(a.entry),io=ioFor(fm,["Open existing run","P01 run-old-001","Install / update B","Show / copy evidence","Next case","Show / copy evidence",null]);
  await P.runDashboard(context,io);assert.equal(io.exports[0].run.runId,run);assert.equal(fm.readString(a.entry),entry);assert.equal(io.exports[1].run.caseId,"P02");assert.notEqual(io.exports[1].run.runId,run);
  const p=P.createProbe(fm,T);assert.equal(p.report(run).apps[0].entrySha256,null);
});
test("case-specific actions omit unrelated features; destructive cancel does not clear",async()=>{
  assert.ok(!P.dashboardActions("P03","M1",false).some(x=>x[0].startsWith("install")||x[0]==="missing"||x[0]==="clear"));
  assert.ok(P.dashboardActions("P06","M1",false).some(x=>x[0]==="missing"));
  const fm=memory(),io=ioFor(fm,["Choose case","P15","Install / update A","Remove A clear data",null,"Show / copy evidence",null]);
  await P.runDashboard(context,io);assert.equal(io.exports[0].apps[0].entryExists,true);assert.equal(io.exports[0].apps[0].state.count,0);
  await assert.rejects(P.runDashboard({environment:"official",environmentRoot:T},io),/Test only/);
});
test("M1 M2 M3 catalog policy retains same run and installed apps",async()=>{
  const fm=memory(),io=ioFor(fm,["Choose case","P14","Install / update A","Verify B unavailable","Show / copy evidence",null]);
  await P.runDashboard(context,io);assert.equal(io.exports[0].apps[1].entryExists,false);assert.equal(io.exports[0].diagnostics[0].status,"rejected");
  const io2=ioFor(fm,["Show / copy evidence","Install / update B",null]);await Q.runDashboard(context,io2);assert.equal(io2.exports[0].run.runId,io.exports[0].run.runId);assert.equal(io2.exports[0].apps[1].entryExists,false);
  const io3=ioFor(fm,["Verify A unavailable","Show / copy evidence",null]);await R.runDashboard(context,io3);assert.equal(io3.exports[0].apps[0].entryExists,true);assert.equal(io3.exports[0].apps[1].entryExists,true);
});
test("all three exact manifests and generated fixture compatibility",()=>{
  for(const [v,oldV] of [["0.8.0","0.5.0"],["0.9.0","0.6.0"],["0.10.0","0.7.0"]]){
    const bytes=fs.readFileSync(path.join(dir(v),"sam-core-test.js")),m=JSON.parse(fs.readFileSync(path.join(dir(v),"sam-core-test.manifest.json")));api.validateManifest(m,"test");assert.equal(api.sha256Hex([...bytes]),m.asset.sha256);
    const old=require(path.join(root,"artifacts","sam-05",oldV,"sam-core-test.js")),current=load(v);
    assert.equal(old.entrySource("run-old-001","P07",A,T+"/probe-runs/run-old-001/"+A),current.entrySource("run-old-001","P07",A,T+"/probe-runs/run-old-001/"+A));assert.equal(current.CASES.length,16);
  }
});
(async()=>{api=await loadBootstrap();let pass=0;for(const [name,fn] of cases){try{await fn();pass++;console.log("PASS "+name)}catch(e){console.error("FAIL "+name,e);process.exitCode=1}}console.log("SAM16 RESULT "+pass+"/"+cases.length)})().catch(e=>{console.error(e);process.exitCode=1});
