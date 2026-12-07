'use strict';
const assert=require('node:assert/strict');
const {runProbe}=require('./src/idb-probe');
function rpc(state){return async q=>{if(q.kind==='head')return {revision:state.head};if(q.kind==='read')return state.revs[q.revision]??null;
 if(state.revs[q.expected+1]!==undefined)return {status:state.revs[q.expected+1]===q.raw?'ALREADY_COMMITTED':'CONFLICT'};
 if(q.expected!==state.head)return {status:'CONFLICT'};if(q.abort)throw Error('TX_ABORTED');state.head++;state.revs[state.head]=q.raw;return {status:'COMMITTED'};}}
(async()=>{const shared={head:-1,revs:{}};const good=()=>runProbe({nonce:()=>'run-'+shared.head,makeRPC:async()=>rpc(shared)});assert.equal((await good()).result,'PASS_IN_THIS_PROCESS');assert.equal((await good()).observations.initial[0],0);const bad=await runProbe({nonce:()=>'bad',makeRPC:async()=>rpc({head:-1,revs:{}})});assert.equal(bad.result,'UNQUALIFIED');assert.equal(bad.error,'Error: NOT_EXCLUSIVE');console.log('IDB probe orchestration: 3/3 (mock RPC; no native claim)')})().catch(e=>{console.error(e);process.exitCode=1});
