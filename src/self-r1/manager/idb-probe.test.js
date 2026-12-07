'use strict';
const assert=require('node:assert/strict');
const {runProbe,nativeProbe,startCode,readCode}=require('./src/idb-probe');const vm=require('node:vm');const {controller}=require('./src/controller');
function rpc(state){return async q=>{if(q.kind==='head')return {revision:state.head};if(q.kind==='read')return state.revs[q.revision]??null;
 if(state.revs[q.expected+1]!==undefined)return {status:state.revs[q.expected+1]===q.raw?'ALREADY_COMMITTED':'CONFLICT'};
 if(q.expected!==state.head)return {status:'CONFLICT'};if(q.abort)throw Error('TX_ABORTED');state.head++;state.revs[state.head]=q.raw;return {status:'COMMITTED'};}}
(async()=>{const shared={head:-1,revs:{}};const good=()=>runProbe({nonce:()=>'run-'+shared.head,makeRPC:async()=>rpc(shared)});assert.equal((await good()).result,'PASS_IN_THIS_PROCESS');assert.equal((await good()).observations.initial[0],0);const bad=await runProbe({nonce:()=>'bad',makeRPC:async()=>rpc({head:-1,revs:{}})});assert.equal(bad.result,'UNQUALIFIED');assert.equal(bad.error,'Error: NOT_EXCLUSIVE');const visited=[];class LoadingWebView{async loadHTML(html,base){assert(html.includes('Content-Security-Policy'));assert(this.shouldAllowRequest({url:base}));assert(!this.shouldAllowRequest({url:'https://example.com/'}));visited.push(base);throw Error('synthetic load failure')}}
const staged=await nativeProbe({WebView:LoadingWebView,nonce:()=>'load',schedule:()=>()=>{}});assert.equal(staged.result,'UNQUALIFIED');assert.equal(staged.environment[0].stage,'LOAD_HTML');assert.equal(visited.length,1);
// Evaluate the exact bridge expressions, with a synthetic failing IndexedDB.
const sandbox={window:{},indexedDB:{open(){throw Error('IDB_TEST_ERROR')}}};
assert.equal(vm.runInNewContext(startCode('1',{kind:'head'}),sandbox),'STARTED');await new Promise(r=>setImmediate(r));
const raw=vm.runInNewContext(readCode('1'),sandbox);assert.equal(typeof raw,'string');assert.match(JSON.parse(raw).error,/IDB_TEST_ERROR/);assert.equal(vm.runInNewContext(readCode('2'),sandbox),'STALE');
let count=0,clipboard='',release;
const no=()=>{throw Error('UNEXPECTED_PRODUCT_OPERATION')};
const create=channel=>controller({ctx:{channel,identity:{version:'0.3.4'},sessionToken:'probe-test',assertCurrent:()=>{},self:{readState:no,adopt:no,confirm:no,cleanup:no}},p:{nonce:()=>String(++count),runProbe:()=>new Promise(r=>release=r),copyDiagnostic:s=>{clipboard=s},request:no},engine:{inspect:()=>({status:'SAFE_STOP'}),perform:no},render:async()=>{}});
const c=create('test'),official=create('official');const ev=(c,action)=>{const {session,nonce,sequence}=c.frame();return {session,nonce,sequence,action}};
assert(!official.frame().actions.includes('IDB_PROBE'));assert(!official.dispatch(ev(official,'IDB_PROBE')));assert(c.frame().actions.includes('IDB_PROBE'));
const first=ev(c,'IDB_PROBE');assert(c.dispatch(first));assert(!c.dispatch(first));assert.equal(c.frame().actions.length,0);while(!release)await new Promise(r=>setImmediate(r));release({result:'UNQUALIFIED',scope:'synthetic'});await c.settled();assert.equal(c.frame().diagnostic.result,'UNQUALIFIED');assert(c.dispatch(ev(c,'COPY_DIAGNOSTIC')));assert.deepEqual(JSON.parse(clipboard),c.frame().diagnostic);await c.close();await official.close();
console.log('IDB probe orchestration and controller test/official isolation: PASS (mock RPC; no native claim)')})().catch(e=>{console.error(e);process.exitCode=1});
