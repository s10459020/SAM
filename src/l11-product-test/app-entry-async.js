'use strict';
function createAppEntry({platform,loadProgram,appId}){
 async function start(context={}){const session=await platform.openApp(appId);try{const module=await loadProgram({target:session.identity,ref:session.programRef});const d=module?.describe?.();if(!d||!['component','packageId','channel','abi','version','buildCommit'].every(k=>d[k]===session.identity[k])||typeof module.run!=='function')throw Error('APP_IDENTITY');await session.assertCurrent();return await module.run({...context,data:session.data,actionScope:session.actionScope})}finally{session.close()}}
 return {start};
}
module.exports={createAppEntry};
