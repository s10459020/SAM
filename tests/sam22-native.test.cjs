"use strict";
// SAM-22 native adapter: exercise public Scriptable-shaped APIs with controlled mocks.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const src=fs.readFileSync(process.argv[2]||"src/three-layer/updater-sam22.js","utf8");
const root="/docs/SAM3-RoundA-test",base="https://api.github.com/repos/s10459020/SAM";
const bytes=s=>Array.from(Buffer.from(s)),hash=b=>crypto.createHash("sha256").update(Buffer.from(b)).digest("hex");
const data=b=>({getBytes:()=>Array.from(b),toRawString:()=>Buffer.from(b).toString("utf8")});
const files=new Map(),dirs=new Set(),writes=[],requests=[],choices=[],remote=new Map();
const fm={documentsDirectory:()=>"/docs",joinPath:path.posix.join,fileExists:p=>files.has(p)||dirs.has(p),write:(p,d)=>{writes.push(p);files.set(p,d.getBytes())},createDirectory:p=>{assert(dirs.has(path.posix.dirname(p)));assert(!dirs.has(p));dirs.add(p);writes.push(p)},copy:(a,b)=>{assert(files.has(a));assert(!files.has(b));files.set(b,[...files.get(a)]);writes.push(b)},remove:p=>{assert(files.has(p));files.delete(p);writes.push(p)}};
const Data={fromFile:p=>{assert(files.has(p),p);return data(files.get(p))},fromBytes:data,fromString:s=>data(bytes(s))};
class Request{constructor(url){this.url=url}async load(){requests.push(this.url);assert.equal(this.allowInsecureRequest,false);assert.equal(this.timeoutInterval,30);assert.equal(this.headers["X-GitHub-Api-Version"],"2026-03-10");assert.equal(this.headers.Authorization,undefined);assert.equal(this.onRedirect({url:"https://evil.example/x"}),null);assert(this.onRedirect({url:"https://release-assets.githubusercontent.com/x"}));assert(remote.has(this.url),this.url);this.response={statusCode:200,url:this.url};return data(remote.get(this.url));}}
class Alert{addAction(){}addCancelAction(){}async presentAlert(){assert(choices.length,"unexpected prompt");return choices.shift()}}
function load(p){const m={filename:p,exports:{}};new Function("module","exports",Buffer.from(files.get(p)).toString())(m,m.exports);return m.exports}
const m={filename:"/docs/updater.js",exports:{}};new Function("module","exports","FileManager","Data","Request","Alert","importModule",src)(m,m.exports,{local:()=>fm},Data,Request,Alert,load);
const U=m.exports;
function reset(){files.clear();dirs.clear();for(const d of ["/docs",root])dirs.add(d);files.set(root+"/owner.json",bytes('{"owner":"sam18-round-a/v1"}'));files.set("/docs/SAM.js",bytes("original"));files.set("/docs/MoneyWidget/data.json",bytes("data"));writes.length=requests.length=choices.length=0;remote.clear();}
function fixture(component,packageId,version){
 const buildCommit="a".repeat(40),name="sam-"+component+"-"+packageId+"-test",tag=name+"-v"+version,identity={component,channel:"test",packageId,version,buildCommit,api:1};
 const code=bytes("const i="+JSON.stringify(identity)+";module.exports={describe:()=>({...i,filename:module.filename}),health:c=>({...i,filename:module.filename,nonce:c.nonce,healthy:true})};");
 const intent={component,channel:"test",packageId,version,releaseId:1,assetId:2,sha256:hash(code),bytes:code.length,api:1};
 const man=bytes(JSON.stringify({schema:"sam-package-release/v1",...identity,updaterApi:{min:1,maxExclusive:2},asset:{name:name+".js",bytes:code.length,sha256:hash(code)}}));
 const manifest={id:3,name:name+".manifest.json",bytes:man.length,sha256:hash(man)};
 const a=(id,name,b)=>({id,name,state:"uploaded",size:b.length,digest:"sha256:"+hash(b),url:base+"/releases/assets/"+id});
 const j=(u,v)=>remote.set(u,bytes(JSON.stringify(v)));
 j("https://api.github.com/repositories/1483096369",{id:1483096369,full_name:"s10459020/SAM",private:false});
 j(base+"/releases/1",{id:1,tag_name:tag,target_commitish:buildCommit,draft:false,prerelease:true,published_at:"fixture",assets:[a(2,name+".js",code),a(3,manifest.name,man)]});
 j(base+"/git/ref/tags/"+tag,{ref:"refs/tags/"+tag,object:{type:"commit",sha:buildCommit}});
 remote.set(base+"/releases/assets/2",code);remote.set(base+"/releases/assets/3",man);
 return {intent,repository:"s10459020/SAM",repositoryId:1483096369,tag,buildCommit,manifest};
}
(async()=>{
 let count=0;
 for(const [component,id] of [["core","sam-core"],["test-package","diagnostic"],["app","sample"]]){
  reset();const t=fixture(component,id,"1.0.0");choices.push(0);
  assert.equal((await U.installNative(t)).status,"STAGED");
  const n=requests.length;
  assert.equal(U.confirmNative(t).status,"CONFIRMED");
  assert.equal(requests.length,n);assert(writes.every(x=>x.startsWith(root+"/packages")));
  assert.equal(Buffer.from(files.get("/docs/SAM.js")).toString(),"original");
  assert.equal(Buffer.from(files.get("/docs/MoneyWidget/data.json")).toString(),"data");
  count++;console.log("PASS native "+component+" stage/confirm/hash/boundary");
 }
 reset();const t=fixture("core","sam-core","1.0.0");choices.push(-1);
 assert.equal((await U.installNative(t)).status,"CANCELLED");assert.equal(writes.length,0);assert(!requests.includes(base+"/releases/assets/2"));count++;console.log("PASS native cancel");
 reset();const t2=fixture("core","sam-core","1.0.0");files.delete(root+"/owner.json");
 await assert.rejects(U.installNative(t2),/ROOT_OWNER/);assert.equal(writes.length,0);assert.equal(requests.length,0);count++;console.log("PASS native owner refusal");
 console.log("SAM22 NATIVE PASS",count);
})().catch(e=>{console.error(e);process.exitCode=1});
