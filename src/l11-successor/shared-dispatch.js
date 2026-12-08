'use strict';
// Same installed SAM entry; original acceptance remains available.
// No native writes except the explicitly selected isolated probe.
async function dispatch(env,{legacy,probe,hash,update,currentCommit,race}){
 const {entry,FileManager,config,args,Alert}=env;
 const roots=[FileManager.local(),FileManager.iCloud()].filter(f=>f.joinPath(f.documentsDirectory(),'SAM.js')===entry);
 if(roots.length!==1||!roots[0].fileExists(entry))throw Error('SAME_SAM_ENTRY_REQUIRED');
 if(config.runsInWidget){if((args?.widgetParameter==='r6'||args?.widgetParameter?.startsWith('r6:'))&&race)return race({...env,hash});if(args?.widgetParameter)return probe({...env,hash});return legacy(env)}
 // Legacy automated harnesses have no Scriptable args. Native always supplies args.
 if(args==null)return legacy(env);
 const action=args.queryParameters?.action;
 if(action!==undefined){if(action!=='update'||typeof update!=='function'||config.runsInApp!==true)throw Error('UPDATE_ROUTE_UNAVAILABLE');return update(env,hash,currentCommit)}
 const a=new Alert();a.title='SAM 集中驗收';a.message='選擇隔離測試；不修改正式財務資料。';a.addAction('共用儲存探驗');a.addAction('原平台集中驗收');if(update)a.addAction('檢查 Test 更新');if(race)a.addAction('R6 原生競爭／恢復探驗');a.addCancelAction('離開');const choice=await a.presentAlert();
 if(choice===0)return probe({...env,hash});if(choice===1)return legacy(env);if(choice===2&&update)return update(env,hash,currentCommit);if(race&&choice===(update?3:2))return race({...env,hash});
}
module.exports={dispatch};
