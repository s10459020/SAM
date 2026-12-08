'use strict';
// Trusted host: only seed, verify, confirm, and recover an exact failed candidate.
// Window closure is not evidence of a damaged version. Unknown writes never roll back.
function createBootstrap({platform,loadProgram,seedSource,ui,transport,nonce,sourceFactory}){
 const need=(v,m)=>{if(!v)throw Error(m)};
 const committed=r=>['COMMITTED','ALREADY_COMMITTED'].includes(r?.status);
 const same=(a,b)=>a?.target.sha256===b?.target.sha256&&a?.target.version===b?.target.version&&a?.target.buildCommit===b?.target.buildCommit;
 function verify(mod,target){const d=mod?.describe?.();need(d&&['component','packageId','channel','abi','version','buildCommit'].every(k=>d[k]===target[k])&&typeof mod.run==='function','MANAGER_IDENTITY');const h=mod.health?.();need(h?.ok===true&&h.abi===target.abi,'MANAGER_HEALTH')}
 async function start(){let s=await platform.inspect();if(!s.state.manager.confirmed&&!s.state.manager.pending){const pkg=await seedSource();if(!pkg)return 'CANCELLED';const r=await platform.seed(s.revision,pkg.target,pkg.bytes,nonce());need(committed(r),'SEED_CONFLICT')}
  for(let handoff=0;handoff<8;handoff++){
   const initial=await platform.inspect(),m=initial.state.manager,pending=m.pending?await platform.openPending(m.epoch):null,selected=m.pending||m.confirmed;let session=null,ready=false,confirmAttempted=false;
   const preview=async()=>({identity:selected.target,apps:Object.fromEntries(Object.entries((await platform.inspect()).state.apps).map(([k,v])=>[k,v.installed?.target??null]))});
   const bridge={preview,async ready(){if(session)return session;need(!confirmAttempted,'CONFIRM_ALREADY_ATTEMPTED');if(pending){const before=await platform.inspect();need(before.state.manager.epoch===m.epoch&&same(before.state.manager.pending,selected),'STALE_PENDING');const op=nonce();confirmAttempted=true;
      try{need(committed(await pending.confirm(before.revision,op)),'CONFIRM_CONFLICT')}catch(e){ // Exact receipt, not a speculative rollback or new commit.
       try{need(await pending.receipt(before.revision,'confirm',op)==='COMMITTED','CONFIRM_UNCERTAIN')}catch{throw Error('CONFIRM_UNCERTAIN: '+String(e.message||e))}
      }
     }session=await platform.openManager(m.epoch+(pending?1:0));need((await session.status()).identity.sha256===selected.target.sha256,'STALE_MANAGER');ready=true;return session}};
   let mod;
   try{mod=await loadProgram(selected);verify(mod,selected.target)}catch(e){
    // Automatic restoration is restricted to a definite verification failure,
    // an exact pending identity, and a verified prior. Transport/storage errors
    // are not sufficient grounds to change the committed selection.
    if(!pending||!['MANAGER_IDENTITY','MANAGER_HEALTH','PROGRAM_HASH','PROGRAM_READBACK'].includes(e.message))throw e;
    if(!m.confirmed)return 'SEED_RETRY_REQUIRED';
    const prior=await loadProgram(m.confirmed);verify(prior,m.confirmed.target);
    const before=await platform.inspect();need(before.state.manager.epoch===m.epoch&&same(before.state.manager.pending,selected)&&same(before.state.manager.confirmed,m.confirmed),'RECOVERY_BASELINE_CHANGED');
    const op=nonce();need(committed(await pending.recover(before.revision,op)),'RECOVERY_CONFLICT');await ui.result('RECOVERED');continue;
   }
   try{const result=await mod.run({bridge,ui,transport,nonce,sourceFactory});
    if(result==='EXIT'&&!ready)return 'DEFERRED'; // closed before readiness; retry pending on next open
    need(ready,'MANAGER_NOT_READY');if(result!=='REOPEN')return result;
    const after=await platform.inspect();need(after.state.manager.pending&&!same(after.state.manager.pending,selected),'HANDOFF_STATE');
    if(ui.isOpen?.()===false)return 'DEFERRED'; // durable pending, no recovery prompt
   }finally{session?.close()}
  }
  return 'REOPEN_REQUIRED';
 }
 return {start};
}
module.exports={createBootstrap};
