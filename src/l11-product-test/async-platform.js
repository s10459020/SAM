'use strict';
const {createPlatform}=require('./platform');
// Reuse all existing state transition rules. Prepare locally, then publish the
// exact metadata + immutable blobs with one external transaction. No optimistic
// acknowledgement. RPC must be qualified independently on the target runtime.
function createAsyncPlatform({rpc,channel,hash,encodeText}){
 const key=(id,ref)=>id+':'+ref;
 async function call(expected,fn,readApp){
  const view=await rpc({kind:'snapshot',revisions:expected===undefined?[]:[expected,expected+1]});
  const records=view.records, latest=view.revision, staged=[];if(latest>=0&&typeof records[latest]!=='string')throw Error('HEAD_MISSING');let publication=null, loaded=null;
  const store={latest:()=>latest===-1?null:latest,read:n=>records[n]??null,publish(n,raw){publication={kind:'commit',expected:n-1,raw,blobs:staged}}};
  function stage(kind,id,raw,ref){staged.push({store:kind,key:key(id,ref),raw});return ref}
  const local=createPlatform({store,channel,programs:{stage(component,id,t,bytes){const raw=JSON.stringify(Array.from(bytes));if(hash(Array.from(bytes))!==t.sha256)throw Error('PROGRAM_HASH');return stage('programs',id,raw,t.sha256)}},appData:{stage(id,value){const raw=JSON.stringify(value);return stage('appdata',id,raw,hash(encodeText(raw)))},read(id,ref){if(!loaded||loaded.id!==id||loaded.ref!==ref)throw Error('DATA_MISSING');return JSON.parse(loaded.raw)}}});
  if(readApp){const ref=local.inspect().state.apps[readApp]?.dataRef;if(ref!==null&&ref!==undefined){const raw=await rpc({kind:'blob',store:'appdata',key:key(readApp,ref)});if(typeof raw!=='string'||hash(encodeText(raw))!==ref)throw Error('DATA_HASH');loaded={id:readApp,ref,raw}}}
  const result=fn(local);if(publication)return await rpc(publication);if(result?.status==='ALREADY_COMMITTED')for(const b of staged){if(await rpc({kind:'blob',store:b.store,key:b.key})!==b.raw)throw Error('RETRY_BLOB_MISMATCH')}return result;
 }
 async function inspect(){return call(undefined,p=>p.inspect())}
 async function seed(expected,t,bytes,op){return call(expected,p=>p.seed(expected,t,bytes,op))}
 async function openManager(epoch){const s=await inspect(),m=s.state.manager;epoch=epoch??m.epoch;await call(undefined,p=>p.openManager(epoch).status());let live=true;const guard=()=>{if(!live)throw Error('STALE_MANAGER')};const session=p=>{if(!live||p.inspect().state.manager.epoch!==epoch)throw Error('STALE_MANAGER');return p.openManager(epoch)};return {async status(){guard();return call(undefined,p=>session(p).status())},async adopt(expected,t,bytes,op){guard();return call(expected,p=>session(p).adopt(expected,t,bytes,op))},async changeApp(expected,id,kind,t,bytes,op){guard();return call(expected,p=>session(p).changeApp(expected,id,kind,t,bytes,op))},close(){live=false}}}
 async function openPending(epoch){const s=await inspect(),m=s.state.manager;epoch=epoch??m.epoch;const identity=await call(undefined,p=>p.openPending(epoch).identity);return {identity,confirm:(expected,op)=>call(expected,p=>p.openPending(epoch).confirm(expected,op)),recover:(expected,op)=>call(expected,p=>p.openPending(epoch).recover(expected,op)),receipt:async(expected,kind,op)=>{const raw=await rpc({kind:'read',revision:expected+1});if(raw===null)return 'NOT_OBSERVED';const r=JSON.parse(raw);return r.op===JSON.stringify([kind,epoch,op])?'COMMITTED':'CONFLICT'}}}
 async function openApp(id){const s=await inspect(),a=s.state.apps[id];if(!a?.installed)throw Error('NOT_INSTALLED');const generation=a.generation, managerEpoch=s.state.manager.epoch;let live=true;const session=p=>{if(!live||p.inspect().state.apps[id]?.generation!==generation)throw Error('STALE_APP');return p.openApp(id)};return {identity:a.installed.target,programRef:a.installed.ref,actionScope:managerEpoch+":"+generation,assertCurrent:()=>call(undefined,p=>session(p).assertCurrent()),data:{read:()=>call(undefined,p=>session(p).data.read(),id),commit:(b,value,op)=>{const expected=typeof b==='number'?b:b.revision;return call(expected,p=>{const current=p.inspect().state.manager;if(current.pending)throw Error('MANAGER_TRANSITION');if(current.epoch!==managerEpoch)throw Error('STALE_APP_MANAGER_EPOCH');return session(p).data.commit(expected,value,op)})},receipt:async(expected,op)=>{const raw=await rpc({kind:'read',revision:expected+1});if(raw===null)return 'NOT_OBSERVED';return JSON.parse(raw).op===JSON.stringify(['app-data:'+id,generation,op])?'COMMITTED':'CONFLICT'}},close(){live=false}}}
 async function readProgram(selected){const t=selected.target,ref=selected.ref;const raw=await rpc({kind:'blob',store:'programs',key:key(t.packageId,ref)});if(typeof raw!=='string')throw Error('PROGRAM_MISSING');const bytes=JSON.parse(raw);if(!Array.isArray(bytes)||bytes.some(b=>!Number.isInteger(b)||b<0||b>255)||hash(bytes)!==t.sha256||ref!==t.sha256)throw Error('PROGRAM_HASH');return bytes}
 return {inspect,seed,openManager,openPending,openApp,readProgram};
}
module.exports={createAsyncPlatform};
