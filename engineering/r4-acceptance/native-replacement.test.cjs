'use strict';
const fs=require('node:fs'),path=require('node:path');
const original=fs.readFileSync(path.join(__dirname,'SAM-R4-Check.js'),'utf8'),fixed=fs.readFileSync(path.join(__dirname,'deploy-recoverable-candidate.cjs'),'utf8');
const results=(()=>{
const mEnd=original.indexOf("const cache={}");
if(mEnd<0)throw Error("embedded module boundary");
const modules=new Function(original.slice(0,mEnd)+"\nreturn modules;")();
const cache={};function req(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,req)}return cache[k].exports}
const revised={exports:{}};new Function("module","exports","require",fixed)(revised,revised.exports,req);
const {sha256}=req("./sha256"),oldImpl=req("./deploy"),newImpl=revised.exports;
const bytes=s=>Array.from(s,c=>c.charCodeAt(0)),str=b=>String.fromCharCode(...b),data=b=>({getBytes:()=>Array.from(b),toRawString:()=>str(b)}),Data={fromBytes:data,fromString:s=>data(bytes(s))};
const a={id:"sam-r4-check",file:"SAM-R4-Check.js",repo:"s10459020/SAM",repoId:1483096369},p=a.file,old=bytes("old A"),next=bytes("new B"),t={appId:a.id,file:p,repo:a.repo,repoId:a.repoId,channel:"test",contract:"scriptable-script/v1",version:"0.0.2",script:{bytes:next.length,sha256:sha256(next)}};
function assert(x,m){if(!x)throw Error(m)}
function setup(impl){const map=new Map([[p,old]]);let fault="";const fm={joinPath:(_,n)=>n,fileExists:n=>map.has(n),isDirectory:()=>false,listContents:()=>[...map.keys()],read:n=>data(map.get(n)),write:(n,d)=>{if(n===p&&fault==="torn"){map.set(n,[1,2]);throw Error("TORN")}map.set(n,d.getBytes())},move:(s,d)=>{if(map.has(d))throw Error("DEST_EXISTS");map.set(d,map.get(s));map.delete(s)},remove:n=>{if(n===p+".stage"&&fault==="cleanup")throw Error("CLEANUP");map.delete(n)}};
const io=impl.nativeIO(fm,"",Data),dep=impl.deployment({io,other:{existsCase:()=>false},channel:"test",compile:()=>{}});return {map,dep,io,setFault:f=>fault=f}}
const run=s=>s.dep.deploy(a,t,next,{confirmed:true}), fails=(f,m)=>{let ok=false;try{f()}catch(e){ok=String(e.message).includes(m)}assert(ok,"expected "+m)};
const intact=s=>{assert(sha256(s.map.get(p+".backup"))===sha256(old),"original backup changed")};
const done=s=>{assert(s.dep.status(a).state==="known","receipt not known");assert(sha256(s.map.get(p))===sha256(next),"target differs");intact(s);assert(!s.map.has(p+".stage")&&!s.map.has(p+".intent"),"residual")};
const results=[];
let s=setup(oldImpl);fails(()=>run(s),"DEST_EXISTS");intact(s);assert(s.map.has(p+".intent")&&s.map.has(p+".stage"),"old failure artifacts absent");results.push("old native move conflict reproduced");
s=setup(newImpl);assert(run(s)==="DEPLOYED","replacement failed");done(s);results.push("existing destination replaced and verified");
s=setup(newImpl);s.setFault("torn");fails(()=>run(s),"TORN");intact(s);s.setFault("");run(s);done(s);results.push("torn target retry retains original backup");
s=setup(newImpl);s.setFault("cleanup");fails(()=>run(s),"CLEANUP");intact(s);s.setFault("");run(s);done(s);results.push("post-write cleanup retry retains original backup");
s=setup(newImpl);s.setFault("torn");fails(()=>run(s),"TORN");s.setFault("");const other=bytes("different B"),target={...t,script:{bytes:other.length,sha256:sha256(other)}};fails(()=>s.dep.deploy(a,target,other,{confirmed:true}),"INTENT_UNKNOWN");intact(s);results.push("unrelated package rejected during unresolved intent");
return results;
})();
for(const r of results)console.log('PASS '+r);
console.log(results.length+'/5 desktop fault model; not native qualification');
