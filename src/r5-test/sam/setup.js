'use strict';
const {source,nativeTransport,eq}=require('./source'),{runtime}=require('./runtime'),{temporaryRuntime}=require('./temporary-installer'),{scan,execute,selfRecord,sameSelf,signature}=require('./setup-reset'),{verify}=require('./script-body'),{sha256}=require('./sha256');
const need=(x,m)=>{if(!x)throw Error(m)},ASYNC=Object.getPrototypeOf(async function(){}).constructor;
const HOME='https://s10459020.github.io/SAM/';
function self(e){const r=selfRecord(e.FileManager,e.module.filename),code=e.Data.fromBytes(r.bytes).toRawString();need(sha256(e.Data.fromString(code).getBytes())===sha256(r.bytes),'SELF_ENCODING');verify(code,e.entryId,'SAM_ENTRY_ID',s=>sha256(e.Data.fromString(s).getBytes()));return r}
async function message(e,title,text,action='完成'){const a=new e.Alert();a.title=title;a.message=text;a.addAction(action);await a.presentAlert()}
async function confirm(e,title,text,destructive=false){const a=new e.Alert();a.title=title;a.message=text;if(destructive)a.addDestructiveAction('確認清空');else a.addAction('確認');a.addCancelAction('取消');return await a.presentAlert()===0}
async function main(e){
 need(e.config?.runsInApp&&!e.config?.runsInWidget,'請在 Scriptable 內執行');
 need(!e.args?.queryParameters?.action,'不支援外部指定操作');
 const rec=self(e),F=e.FileManager,filename=e.module.filename,canonical=filename.endsWith('/SAM.js');
 const a=new e.Alert();a.title='Scriptable Setup';a.message='選擇操作。安裝不會清除帳本；清空會永久刪除其他 Scriptable 專案及 iCloud 檔案。';a.addAction('安裝／更新 SAM');a.addDestructiveAction('清空並重裝 SAM');a.addDestructiveAction('清空 Scriptable');a.addCancelAction('取消');const choice=await a.presentAlert();if(![0,1,2].includes(choice))return 'CANCELLED';
 const wipe=choice!==0,install=choice!==2,plan=wipe?scan(F,filename):null;
 if(wipe)need(plan.selfFound&&!plan.errors.length,'無法完整檢查本機及 iCloud；未清除任何檔案。');
 // Resolve and verify all installation bytes before authorizing destructive cleanup.
 const rt=()=>canonical?runtime({...e,installing:true},'test'):temporaryRuntime(e,'test');
 let r=install&&!wipe?rt():null,remote=r?.remote||(install?source(nativeTransport(e),'test'):null),app,target,bytes,prior;
 if(install){const list=await remote.catalog();app=list.find(x=>x.id==='sam');need(app,'SAM_ROOT');if(!canonical)need(!list.some(x=>x.file.toLowerCase()===filename.slice(filename.lastIndexOf('/')+1).toLowerCase()),'INSTALLER_NAME_RESERVED');prior=r?r.dep.status(app):null;if(prior){need(prior.state!=='unknown'||canonical,'TEST_TARGET_UNVERIFIED');if(prior.state==='pending')need(prior.recoverable,'INTENT_UNKNOWN')}
 target=prior?.state==='pending'?prior.target:await remote.latest(app);need(target,'NO_RELEASE');bytes=await remote.fetch(app,target);new ASYNC(e.Data.fromBytes(Array.from(bytes)).toRawString());}
 const detail=wipe?'永久刪除所有可存取的 Scriptable 程式及資料（'+plan.targets.length+' 個檔案／目錄），包含其他專案及 iCloud。先備份並停止其他執行。'+(install?'\n已驗證 SAM '+target.version+' 安裝原件；清空成功才安裝。':''):'安裝 SAM '+target.version+'（Test），保留其他程式與資料。';
 if(!await confirm(e,wipe?'確認清空':'安裝 SAM',detail,wipe))return 'CANCELLED';
 need(sameSelf(rec),'SELF_CHANGED');
 if(wipe){const current=scan(F,filename);need(signature(current)===signature(plan)&&!current.errors.length,'RESET_SCOPE_CHANGED');const result=execute(F,filename,plan);need(result.status==='CLEAN_FILES','清除未完整；保留 Setup，未安裝。');}
 if(!install){need(sameSelf(rec),'SELF_CHANGED');const last=scan(F,filename);need(last.selfFound&&!last.errors.length&&!last.targets.length,'RESET_REMAINDER');rec.fm.remove(rec.self);need(!rec.fm.fileExists(rec.self),'SELF_REMOVE_UNCONFIRMED');e.Safari.open(HOME);return 'CLEAN_FILES'}
 if(wipe)r=rt();
 const state=r.dep.status(app);
 if(!wipe)need(eq(state.snapshot,prior.snapshot),'CONFIRMATION_STALE');
 if(wipe)need(state.state==='absent'||canonical&&state.state==='unknown','RESET_TARGET_CHANGED');
 r.guard();r.dep.deploy(app,target,bytes,{confirmed:true,expectedSnapshot:state.snapshot,...(state.state==='pending'&&state.repairable?{repairObserved:state.observed}:{})});
 if(!canonical)r.cleanup(app,target);else{const done=r.dep.status(app);need(done.state==='known'&&eq(done.target,target),'SAM_READBACK')}
 await message(e,'安裝完成','SAM '+target.version+' 已驗證。請開啟 SAM；一次性工具已完成。','開啟 SAM');
 try{e.Safari.open('scriptable:///run/SAM')}catch(err){await message(e,'安裝完成','請從 Scriptable 清單開啟 SAM。')}
 return 'INSTALLED';
}
module.exports={main};
