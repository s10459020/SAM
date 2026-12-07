'use strict';
const {must,eq,compare}=require('./source');
const {source,validate,exact}=require('./self-source');
const clone=x=>JSON.parse(JSON.stringify(x));
// Host owns the storage, markers, session revocation, and exclusive writes.
// Manager holds no writable path to the Manager or App roots in this module.
function selfEngine(p,ctx){
 const host=ctx.self;let busy=false,uncertain=false;
 must(host&&['readState','adopt','confirm','cleanup'].every(k=>typeof host[k]==='function')&&typeof ctx.sessionToken==='string'&&ctx.sessionToken.length>0,'SELF_CONTEXT');
 const sameIdentity=r=>r&&r.target&&r.target.version===ctx.identity.version&&r.target.buildCommit===ctx.identity.buildCommit&&r.target.channel===ctx.channel&&r.target.loaderAbi===ctx.loaderAbi&&typeof r.program==='string'&&typeof ctx.identity.filename==='string'&&ctx.identity.filename.endsWith('/'+r.program);
 const state=()=>{const s=clone(host.readState());must(s&&s.confirmed&&Object.prototype.hasOwnProperty.call(s,'pending')&&Object.prototype.hasOwnProperty.call(s,'cleanup'),'SELF_STATE');validate(s.confirmed.target,ctx.channel);if(s.pending)validate(s.pending.target,ctx.channel);if(s.cleanup)validate(s.cleanup.target,ctx.channel);must(sameIdentity(s.pending||s.confirmed),'SELF_SESSION');return s};
 const sync=r=>{must(r&&typeof r.then!=='function','SELF_SYNC_REQUIRED');return r};
 function ready(){ctx.assertCurrent();let s=state();if(s.pending){must(sameIdentity(s.pending),'SELF_PENDING_SESSION');const r=sync(host.confirm(s,ctx.sessionToken));must(r.status==='CONFIRMED','SELF_CONFIRM_UNKNOWN');const old=s;s=state();must(!s.pending&&eq(s.confirmed,old.pending)&&eq(s.cleanup,old.confirmed)&&sameIdentity(s.confirmed),'SELF_CONFIRM_READBACK')}
  if(s.cleanup){try{const r=sync(host.cleanup(s,ctx.sessionToken));must(r.status==='CLEANED','SELF_CLEANUP_PENDING');const n=state();must(!n.cleanup&&eq(n.confirmed,s.confirmed),'SELF_CLEANUP_READBACK')}catch(e){const n=state();must(!n.pending&&eq(n.confirmed,s.confirmed)&&(n.cleanup===null||eq(n.cleanup,s.cleanup)),'SELF_CLEANUP_UNKNOWN');return n.cleanup?{warning:'新版可用；舊版清理待重試。'}:{}}}return {};
 }
 async function perform(op){must(!busy&&!uncertain,'SELF_BUSY_OR_UNKNOWN');busy=true;try{op.check();ctx.assertCurrent();const old=state();must(!old.pending&&!old.cleanup,'SELF_TRANSACTION_PENDING');const token=p.nonce();must(typeof token==='string'&&token.length>0,'SELF_OPERATION_TOKEN');
 const target=await op.network(check=>source(p,ctx.channel,check).discover(old.confirmed.target));op.check();if(!target)return {status:'UNCHANGED'};must(compare(target.version,old.confirmed.target.version)>0,'SELF_VERSION');
 if(!await op.approval({kind:'SAM_UPDATE',baseline:old,target}))return {status:'CANCELLED'};op.check();ctx.assertCurrent();must(eq(state(),old),'SELF_BASELINE_CHANGED');
 const bytes=await op.network(check=>source(p,ctx.channel,check,async stage=>{check();await op.report(stage);check()}).verify(target));op.check();exact(bytes,target.asset);await op.beforeCommit();op.check();ctx.assertCurrent();must(eq(state(),old),'SELF_BASELINE_CHANGED');
 uncertain=true;const result=sync(host.adopt(old,target,bytes,token));must(result.status==='PENDING','SELF_COMMIT_UNKNOWN');uncertain=false;return {status:'PENDING',version:target.version};
 }finally{busy=false}}
 return {perform,ready,commitUncertain:()=>uncertain};
}
module.exports={selfEngine};
