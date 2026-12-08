'use strict';
// L11-C01 candidate, NOT an enabled Scriptable product. One atomic metadata
// publication domain fences every protected writer. Payload/data bytes are separate.
const {createCore}=require('./core');
const MANAGER_ABI='sam-loader/v3-candidate',APP_ABI='sam-app/v2-candidate';
const need=(v,m)=>{if(!v)throw Error(m)};
const copy=x=>JSON.parse(JSON.stringify(x));
const canon=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canon).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,47}$/.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const version=x=>typeof x==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(x)&&x.split('.').every(n=>Number.isSafeInteger(Number(n)));
function newer(a,b){if(!b)return true;const A=a.split('.').map(Number),B=b.split('.').map(Number);for(let i=0;i<3;i++){if(A[i]!==B[i])return A[i]>B[i]}return false}
function createPlatform({store,channel,catalog=['moneywidget'],programs,appData}){
 need(['official','test'].includes(channel),'CHANNEL');need(Array.isArray(catalog)&&catalog.every(id)&&new Set(catalog).size===catalog.length,'CATALOG');
 const core=createCore(store), empty=()=>({schema:1,channel,manager:{epoch:0,confirmed:null,pending:null},apps:Object.fromEntries(catalog.map(k=>[k,{generation:0,installed:null,lastTarget:null,dataRef:null}]))});
 function validateState(s){need(s&&s.schema===1&&s.channel===channel&&s.manager&&Number.isSafeInteger(s.manager.epoch)&&s.manager.epoch>=0&&s.apps&&Object.keys(s.apps).sort().join('|')===catalog.slice().sort().join('|'),'STATE');for(const k of catalog){const a=s.apps[k];need(a&&Number.isSafeInteger(a.generation)&&a.generation>=0&&Object.hasOwn(a,'dataRef')&&Object.hasOwn(a,'installed')&&Object.hasOwn(a,'lastTarget'),'STATE')}return s}
 function snapshot(){const s=core.state();return {revision:s?.revision??-1,state:s?validateState(s.value):empty()}}
 function readAt(rev){need(Number.isSafeInteger(rev)&&rev>=-1,'REVISION');if(rev===-1)return empty();const raw=store.read(rev);if(raw===null)return null;let r;try{r=JSON.parse(raw)}catch{throw Error('CORRUPT_SNAPSHOT')}return validateState(r.value)}
 function operation(scope,epoch,op){need(typeof op==='string'&&op.length>0&&op.length<=200,'OP_ID');return JSON.stringify([scope,epoch,op])}
 function receipt(expected,scope,epoch,op){const raw=store.read(expected+1);if(raw===null)return 'NOT_OBSERVED';const r=JSON.parse(raw);return r.op===operation(scope,epoch,op)?'COMMITTED':'CONFLICT'}
 function at(expected,guard,scope,epoch,op,make){const old=readAt(expected);if(!old)return {status:'CONFLICT'};guard(old);const next=make(copy(old));return core.commit(expected,next,operation(scope,epoch,op))}
 function target(t,component,key,prior,allowExact=false){need(t&&t.component===component&&t.packageId===key&&t.channel===channel&&t.abi===(component==='manager'?MANAGER_ABI:APP_ABI)&&version(t.version)&&/^[a-f0-9]{40}$/.test(t.buildCommit)&&digest(t.sha256),'TARGET');need(newer(t.version,prior?.version)||allowExact&&prior&&canon(t)===canon(prior),'VERSION');return copy(t)}
 function prepare(t,bytes,component,key,prior,allowExact=false){const wanted=target(t,component,key,prior,allowExact),ref=programs.stage(component,key,wanted,bytes);need(typeof ref==='string'&&ref.length>0,'PROGRAM_REF');return {target:wanted,ref}}
 function seed(expected,t,bytes,op){return at(expected,s=>need(!s.manager.confirmed&&!s.manager.pending,'SEEDED'),'seed',0,op,s=>{s.manager.pending=prepare(t,bytes,'manager','sam',null);s.manager.epoch++;return s})}
 function openManager(expectedEpoch){const now=snapshot(),m=now.state.manager;need(m.confirmed&&!m.pending,'MANAGER_NOT_READY');need(expectedEpoch===undefined||m.epoch===expectedEpoch,'STALE_MANAGER');const epoch=m.epoch;let live=true;const guard=s=>need(live&&s.manager.epoch===epoch&&s.manager.confirmed&&!s.manager.pending,'STALE_MANAGER');const current=()=>{const n=snapshot();guard(n.state);return n};
  function status(){const n=current();return {revision:n.revision,identity:copy(n.state.manager.confirmed.target),apps:Object.fromEntries(catalog.map(k=>[k,copy(n.state.apps[k].installed?.target??null)]))}}
  function adopt(expected,t,bytes,op){return at(expected,guard,'manager-adopt',epoch,op,s=>{s.manager.pending=prepare(t,bytes,'manager','sam',s.manager.confirmed.target);s.manager.epoch++;return s})}
  function changeApp(expected,key,kind,t,bytes,op){need(catalog.includes(key)&&['INSTALL','UPDATE','REMOVE'].includes(kind),'APP_ACTION');return at(expected,guard,'manager-app:'+key,epoch,op,s=>{const a=s.apps[key];need((kind==='INSTALL')===!a.installed,'APP_STATE');a.installed=kind==='REMOVE'?null:prepare(t,bytes,'app',key,a.lastTarget,kind==='INSTALL');if(a.installed)a.lastTarget=a.installed.target;a.generation++;return s})}
  return {status,adopt,changeApp,close:()=>{live=false},receipt:(expected,kind,key,op)=>receipt(expected,kind==='adopt'?'manager-adopt':'manager-app:'+key,epoch,op)}
 }
 // Only the trusted bootstrap/host can obtain this capability. Pending code has
 // no App-management writer; readiness proof belongs to the real launch layer.
 function openPending(expectedEpoch){const n=snapshot(),m=n.state.manager;need(m.pending,'NO_PENDING');need(expectedEpoch===undefined||m.epoch===expectedEpoch,'STALE_PENDING');const epoch=m.epoch;const guard=s=>need(s.manager.epoch===epoch&&s.manager.pending,'STALE_PENDING');return {identity:copy(m.pending.target),confirm(expected,op){return at(expected,guard,'confirm',epoch,op,s=>{s.manager.confirmed=s.manager.pending;s.manager.pending=null;s.manager.epoch++;return s})},recover(expected,op){return at(expected,guard,'recover',epoch,op,s=>{s.manager.pending=null;s.manager.epoch++;return s})},receipt:(expected,kind,op)=>receipt(expected,kind,epoch,op)}}
 function openApp(key){need(catalog.includes(key),'APP_ID');const n=snapshot(),a=n.state.apps[key];need(a.installed,'NOT_INSTALLED');const generation=a.generation,managerEpoch=n.state.manager.epoch;let live=true;const guard=s=>need(live&&s.apps[key].installed&&s.apps[key].generation===generation,'STALE_APP');const current=()=>{const v=snapshot();guard(v.state);return v};
  const data={read(){const v=current();const ref=v.state.apps[key].dataRef;return {revision:v.revision,data:ref===null?null:appData.read(key,ref)}},commit(b,value,op){const expected=typeof b==='number'?b:b.revision;const latest=snapshot().state;need(!latest.manager.pending,'MANAGER_TRANSITION');need(latest.manager.epoch===managerEpoch,'STALE_APP_MANAGER_EPOCH');return at(expected,s=>{guard(s);need(!s.manager.pending,'MANAGER_TRANSITION');need(s.manager.epoch===managerEpoch,'STALE_APP_MANAGER_EPOCH')},'app-data:'+key,generation,op,s=>{const ref=appData.stage(key,value);need(typeof ref==='string'&&ref.length>0,'DATA_REF');s.apps[key].dataRef=ref;return s})},receipt:(expected,op)=>receipt(expected,'app-data:'+key,generation,op)};
  return {identity:copy(a.installed.target),programRef:a.installed.ref,assertCurrent:()=>{current();return true},data,close:()=>{live=false}};
 }
 // Trusted host visibility; never give this object to package code as a bridge.
 return {inspect:snapshot,seed,openManager,openPending,openApp};
}
module.exports={createPlatform,MANAGER_ABI,APP_ABI};
