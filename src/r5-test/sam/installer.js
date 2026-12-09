'use strict';
const {runtime}=require('./runtime'),{eq}=require('./source'),{createNativeUI}=require('./ui');const need=(x,m)=>{if(!x)throw Error(m)};
async function install(e,ch){need(e.config?.runsInApp&&!e.config?.runsInWidget,'INSTALLER_APP_ONLY');const {dep,remote,guard}=runtime({...e,installing:true},ch);
 const ui=createNativeUI({WebView:e.WebView,schedule:(ms,fn)=>{const t=e.Timer.schedule(ms,false,fn);return ()=>t.invalidate()}});const frame=(message,actions=[])=>ui.frame('SAM Installer｜Test',message,actions),result=async message=>ui.choose(await frame(message,[['ok','完成']]));
 try{await frame('正在檢查可信 Catalog 與發布來源…\n關閉頁面即可取消，尚未寫入任何程式。');if(!ui.open())return;
 const list=await remote.catalog();if(!ui.open())return;const a=list.find(x=>x.id==='sam');need(a,'SAM_ROOT');const local=dep.status(a);if(local.state==='pending')need(local.recoverable,'INTENT_UNKNOWN');const t=local.state==='pending'?local.target:await remote.latest(a);if(!ui.open())return;need(t,'NO_RELEASE');
 const repair=local.state==='pending'&&local.repairable;const msg=(local.state==='pending'?'恢復':'安裝')+' SAM '+t.version+'\n'+t.repo+'｜Test\n'+(repair?'目前程式與交易紀錄不一致。已驗證候選及原件備份；請確認其他 SAM/App/Widget 均停止，明確同意以固定候選修復程式（不變更帳本）。':'將一次性 Installer 替換為完整 SAM.js，保留所有 App 與資料。')+'\n勿使用真實財務資料。';
 if(await ui.choose(await frame(msg,[['yes','確認'],['no','取消']]))!=='yes'||!ui.open()){if(ui.open())await result('已取消，未寫入程式。');return}
 await frame('正在重新核對固定來源與下載程式…\n關閉頁面可取消。');if(!ui.open())return;const current=(await remote.catalog()).find(x=>x.id==='sam');if(!ui.open())return;need(current&&eq(current,a),'CATALOG_CHANGED');if(local.state!=='pending'){const latest=await remote.latest(current);if(!ui.open())return;need(latest&&eq(latest,t),'RELEASE_CHANGED')}
 const bytes=await remote.fetch(current,t);if(!ui.open())return;await frame('已驗證完整性，準備提交固定程式。');if(!ui.open())return;guard();dep.deploy(a,t,bytes,{confirmed:true,expectedSnapshot:local.snapshot,...(repair?{repairObserved:local.observed}:{})});if(ui.open())await result('安裝完成：SAM '+t.version+'。請關閉 Installer，重新開啟 SAM。');
 }catch(err){if(ui.open())await result('停止：'+err.message+'。如交易未完成，請先核對實際狀態，勿盲目重送。')}finally{await ui.finish()}}
module.exports={install};
