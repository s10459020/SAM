'use strict';
const {sourceV3}=require('./source-v3');
function createManager(identity){
 function describe(){return {...identity}}
 function health(){return {ok:true,abi:identity.abi}}
 async function run({bridge,ui,transport,nonce,sourceFactory}){
  let session=null;const isOpen=()=>ui.isOpen?.()!==false;
  try{
   for(;;){const s=session?await session.status():await bridge.preview();
    // Native adapter calls onReady only after a successful visible render.
    // Legacy desktop fixtures have a menu-return readiness witness.
    const onReady=async()=>{if(!session)session=await bridge.ready()};
    const action=await ui.menu({identity:s.identity,apps:s.apps},onReady);
    if(!session&&ui.requiresRenderWitness!==true&&isOpen())await onReady();
    if(!action||action==='exit'||!isOpen())return 'EXIT';
    if(!session)throw Error('UI_NOT_READY');
    try{
     const old=await session.status();if(action==='remove'){if(old.apps.moneywidget&&await ui.confirm('remove',old.apps.moneywidget)&&isOpen()){const r=await session.changeApp(old.revision,'moneywidget','REMOVE',null,null,nonce());if(isOpen())await ui.result(r.status)}continue}
     const kind=action==='manager'?'manager':'app';if(!['manager','install','update'].includes(action))throw Error('ACTION');const prior=kind==='manager'?old.identity:old.apps.moneywidget;
     const source=sourceFactory?sourceFactory(kind,identity.channel):sourceV3(transport,kind,identity.channel);await ui.progress('DISCOVER');const t=await source.discover(prior);if(!isOpen())return 'EXIT';if(!t){await ui.result('UP_TO_DATE');continue}if(!await ui.confirm(kind,t)||!isOpen()){if(!isOpen())return 'EXIT';await ui.result('CANCELLED');continue}
     await ui.progress('DOWNLOAD_VERIFY');const pkg=await source.fetch(t);if(!isOpen())return 'EXIT';await ui.progress('COMMIT');if(!isOpen())return 'EXIT';const op=nonce();const r=kind==='manager'?await session.adopt(old.revision,pkg.target,pkg.bytes,op):await session.changeApp(old.revision,'moneywidget',action.toUpperCase(),pkg.target,pkg.bytes,op);
     if(kind==='manager'&&['COMMITTED','ALREADY_COMMITTED'].includes(r.status))return 'REOPEN';
     if(isOpen())await ui.result(r.status);else return 'EXIT';
    }catch(e){if(!isOpen())return 'EXIT';await ui.result('ERROR: '+String(e.message||e));try{await session.status()}catch{return 'STALE'}}
   }
  }finally{session?.close()}
 }
 return {describe,health,run};
}
module.exports={createManager};
