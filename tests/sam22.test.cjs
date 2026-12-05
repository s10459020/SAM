"use strict";
const assert=require("node:assert/strict"),crypto=require("node:crypto"),path=require("node:path"),fs=require("node:fs"),vm=require("node:vm");
const hash=b=>crypto.createHash("sha256").update(Buffer.from(b)).digest("hex"),enc=s=>[...Buffer.from(s)],dec=b=>Buffer.from(b).toString();
const filename=path.resolve(process.argv[2]||"src/three-layer/updater-sam22.js"),source=fs.readFileSync(filename,"utf8");
const mod={filename,exports:{}};new Function("module","exports",source)(mod,mod.exports);const U=mod.exports;
const base="https://api.github.com/repos/s10459020/SAM", root="/docs/SAM3-RoundA-test",build="a".repeat(40);
function fixture(component="core",packageId="sam-core",version="1.0.0",badHealth=false){
 const stem="sam-"+component+"-"+packageId+"-test",tag=stem+"-v"+version,identity={component,channel:"test",packageId,version,buildCommit:build,api:1};
 const code=enc("const i="+JSON.stringify(identity)+";module.exports={describe:()=>({...i,filename:module.filename}),health:c=>({...i,filename:module.filename,nonce:c.nonce,healthy:"+!badHealth+"})};");
 const intent={component,channel:"test",packageId,version,releaseId:1,assetId:2,sha256:hash(code),bytes:code.length,api:1};
 const manifest=enc(JSON.stringify({schema:"sam-package-release/v1",...identity,updaterApi:{min:1,maxExclusive:2},asset:{name:stem+".js",bytes:code.length,sha256:hash(code)}}));
 const t={intent,repository:"s10459020/SAM",repositoryId:1483096369,tag,buildCommit:build,manifest:{id:3,name:stem+".manifest.json",bytes:manifest.length,sha256:hash(manifest)}};
 const remote=new Map(),j=(url,o)=>remote.set(url,enc(JSON.stringify(o))),a=(id,name,b)=>({id,name,state:"uploaded",size:b.length,digest:"sha256:"+hash(b),url:base+"/releases/assets/"+id});
 j("https://api.github.com/repositories/1483096369",{id:1483096369,full_name:"s10459020/SAM",private:false});
 j(base+"/releases/1",{id:1,tag_name:tag,target_commitish:build,draft:false,prerelease:true,published_at:"fixture",assets:[a(2,stem+".js",code),a(3,t.manifest.name,manifest)]});
 j(base+"/git/ref/tags/"+tag,{ref:"refs/tags/"+tag,object:{type:"commit",sha:build}});
 remote.set(base+"/releases/assets/2",code);remote.set(base+"/releases/assets/3",manifest);return {t,remote};
}
function platform(f){
 const files=new Map([[root+"/owner.json",enc('{"owner":"sam18-round-a/v1"}')],["/docs/MoneyWidget/data.json",enc("sentinel")],["/docs/SAM/core.js",enc("original")]]),dirs=new Set([root]),writes=[],requests=[];
 const guard=x=>assert(x.startsWith(root+"/packages/")||x===root+"/packages");
 const p={files,dirs,writes,requests,remote:f.remote,documents:()=>"/docs",join:path.posix.join,exists:x=>files.has(x)||dirs.has(x),read:x=>{assert(files.has(x),"missing "+x);return [...files.get(x)]},write:(x,b)=>{guard(x);writes.push(x);files.set(x,[...b])},mkdir:x=>{guard(x);dirs.add(x);writes.push(x)},copy:(a,b)=>p.write(b,p.read(a)),remove:x=>{guard(x);files.delete(x);writes.push(x)},encode:enc,decode:dec,hash,compile:s=>new Function("module","exports",s),load:x=>{const m={filename:x,exports:{}};new Function("module","exports",dec(p.read(x)))(m,m.exports);return m.exports},nonce:()=>"fixture-nonce",approve:async()=>true,request:async u=>{requests.push(u);return {status:p.remote.has(u)?200:404,url:u,bytes:p.remote.get(u)||[]}}};return p;
}
let count=0;async function test(n,fn){await fn();count++;console.log("PASS",n)}
(async()=>{
 await test("three independent package kinds",async()=>{for(const [c,i] of [["core","sam-core"],["test-package","diagnostic"],["app","sample"]]){const f=fixture(c,i),p=platform(f);assert.equal((await U.install(p,f.t)).status,"STAGED");assert.equal(U.confirm(p,f.t).status,"CONFIRMED");assert.equal(dec(p.read("/docs/MoneyWidget/data.json")),"sentinel");assert.equal(dec(p.read("/docs/SAM/core.js")),"original")}});
 await test("cancel no writes or payload request",async()=>{const f=fixture(),p=platform(f);p.approve=async()=>false;assert.equal((await U.install(p,f.t)).status,"CANCELLED");assert.equal(p.writes.length,0);assert(!p.requests.includes(base+"/releases/assets/2"))});
 await test("bad path and arbitrary URL rejected",async()=>{const f=fixture(),p=platform(f);for(const t of [{...f.t,intent:{...f.t.intent,packageId:"../escape"}},{...f.t,url:"https://example.com"}])await assert.rejects(U.install(p,t));assert.equal(p.requests.length,0)});
 await test("wrong source rejected",async()=>{const f=fixture(),p=platform(f);await assert.rejects(U.install(p,{...f.t,repositoryId:9}));assert.equal(p.writes.length,0)});
 await test("tampered payload",async()=>{const f=fixture(),p=platform(f);p.remote.set(base+"/releases/assets/2",enc("bad"));await assert.rejects(U.install(p,f.t),/BYTES_HASH/);assert.equal(p.writes.length,0)});
 await test("tampered manifest",async()=>{const f=fixture(),p=platform(f);p.remote.set(base+"/releases/assets/3",enc("{}"));await assert.rejects(U.install(p,f.t),/BYTES_HASH/);assert.equal(p.writes.length,0)});
 await test("wrong owner",async()=>{const f=fixture(),p=platform(f);p.files.delete(root+"/owner.json");await assert.rejects(U.install(p,f.t),/ROOT_OWNER/);assert.equal(p.writes.length,0)});
 await test("cross-version and downgrade refusal",async()=>{const a=fixture(),p=platform(a);await U.install(p,a.t);U.confirm(p,a.t);const b=fixture("core","sam-core","1.1.0");p.remote=b.remote;await U.install(p,b.t);const slot=root+"/packages/core--sam-core";assert(p.exists(slot+"/recovery.js"));U.confirm(p,b.t);assert(!p.exists(slot+"/recovery.js"));await assert.rejects(U.install(p,a.t),/NOT_NEWER/)});
 await test("bad health retains journal and recovery",async()=>{const a=fixture(),p=platform(a);await U.install(p,a.t);U.confirm(p,a.t);const b=fixture("core","sam-core","1.1.0",true);p.remote=b.remote;await U.install(p,b.t);assert.throws(()=>U.confirm(p,b.t),/LOADED_IDENTITY/);const s=root+"/packages/core--sam-core";assert(p.exists(s+"/pending.json"));assert(p.exists(s+"/recovery.js"));await assert.rejects(U.install(p,b.t),/PENDING_SAFE_STOP/)});
 await test("interrupted write safe stop",async()=>{const f=fixture(),p=platform(f),w=p.write;p.write=(x,b)=>{if(x.endsWith("/program.js"))throw Error("injected");w(x,b)};await assert.rejects(U.install(p,f.t),/injected/);await assert.rejects(U.install(p,f.t),/PENDING_SAFE_STOP/)});
 await test("confirmation rejects stale module",async()=>{const f=fixture(),p=platform(f);await U.install(p,f.t);p.load=()=>({describe:()=>({version:"0.0.0"}),health:()=>({})});assert.throws(()=>U.confirm(p,f.t),/LOADED_IDENTITY/)});
 await test("updater API 1 identity",async()=>{const d=U.describe();assert.equal(d.version,"0.1.2");assert.equal(U.health({component:"updater",channel:"test",api:1,nonce:"n",expectedVersion:d.version,expectedBuild:d.buildCommit}).healthy,true)});
 console.log("SAM22 PASS",count);
})().catch(e=>{console.error(e);process.exitCode=1});
