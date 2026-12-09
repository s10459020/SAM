'use strict';
const {validateCatalog,cmp,eq}=require('./source'),{runtime}=require('./runtime');
const need=(v,m)=>{if(!v)throw Error(m)};
// Test-only fixed registration; shares SAM repository but has its own immutable release and receipt.
const debug=Object.freeze({id:'debug',name:'Debug',file:'Debug.js',repo:'s10459020/SAM',repoId:1483096369,contract:'scriptable-script/v1',channels:['test']});
async function manage(e,identity,makeRuntime=runtime){
 need(e.config?.runsInApp&&!e.config?.runsInWidget,'MANAGER_APP_ONLY');
 const ch=identity.channel,{dep,remote,guard}=makeRuntime(e,ch),f=e.FileManager.local(),cache=f.joinPath(f.libraryDirectory(),'SAM-catalog-R5-'+ch+'.json');
 let apps=[],warning='',showDebug=false,debugQueried=false,debugWarning='';const targets=new Map();
 try{if(f.fileExists(cache))apps=validateCatalog(JSON.parse(f.readString(cache)),ch)}catch{}
 try{apps=await remote.catalog();try{f.writeString(cache,JSON.stringify({schema:'sam-catalog/v1',apps}))}catch{};await Promise.all(apps.map(async a=>{try{const t=await remote.latest(a);if(t)targets.set(a.id,t);else warning='部分來源無相容版本'}catch{warning='部分更新資訊無法取得'}}))}catch{warning='無法檢查更新；僅可開啟已驗證程式'}
 const select=async(title,message,actions)=>{const a=new e.Alert();a.title=title;a.message=message;for(const x of actions)a.addAction(x.label);a.addCancelAction('關閉');return actions[await a.presentAlert()]};
 const launch=a=>{e.Safari.open('scriptable:///run/'+encodeURIComponent(a.file.slice(0,-3)))};
 for(;;){
 const lines=['Test · 合成帳本','SAM '+identity.version];if(warning)lines.push(warning);
 const actions=[];
 if(showDebug&&debugWarning)lines.push(debugWarning);
 const visible=showDebug?[...apps,debug]:apps;
 for(const a of visible){
 let s;try{s=dep.status(a)}catch(err){lines.push(a.name+'：'+err.message);continue}
 const t=s.state==='pending'?s.target:targets.get(a.id);
 const can=t&&(s.state==='absent'||s.state==='pending'&&s.recoverable||s.state==='known'&&cmp(t.version,s.version)>0);
 lines.push(a.name+'：'+(s.state==='known'?s.version+(can?' → '+t.version:''):s.state==='absent'?'未安裝':s.state==='pending'?'部署待恢復':'未知程式 · 不覆蓋'));
 if(can)actions.push({label:(s.state==='pending'?'恢復 ':s.state==='absent'?'安裝 ':'更新 ')+a.name,kind:'deploy',a,s,t});
 else if(a.id!=='sam'&&s.state==='known')actions.push({label:'開啟 '+a.name,kind:'open',a,s});
 }
 if(ch==='test'&&!apps.some(a=>a.id==='debug'||a.file.toLowerCase()==='debug.js'))actions.push({label:showDebug?'隱藏測試工具':'顯示測試工具',kind:'debug-toggle'});
 const action=await select('SAM',lines.join('\n'),actions);if(!action)return;
 if(action.kind==='debug-toggle'){showDebug=!showDebug;if(showDebug&&!debugQueried){debugQueried=true;try{const t=await remote.latest(debug);if(t)targets.set(debug.id,t);else debugWarning='Debug：無相容版本'}catch{debugWarning='Debug：無法檢查更新'}}continue}
 const {a,s,t}=action;
 try{
 if(action.kind==='open'){guard();need(dep.status(a).state==='known','NOT_READY');launch(a);return}
 const repair=s.state==='pending'&&s.repairable;
 if(repair&&!await select('恢復 '+a.name,'請先停止其他執行，確認使用已驗證候選恢復程式。',[{label:'確認恢復'}]))continue;
 const bytes=await remote.fetch(a,t);guard();dep.deploy(a,t,bytes,{confirmed:true,expectedSnapshot:s.snapshot,...(repair?{repairObserved:s.observed}:{})});
 const done=dep.status(a);need(done.state==='known'&&eq(done.target,t),'DEPLOY_READBACK');
 if(a.id==='sam'){launch(a);return}
 // Normal install/update returns directly to the menu; never show a completion dialog.
 }catch(err){await select('操作停止',String(err.message||err),[]);return}
 }
}
module.exports={manage};
