'use strict';
const {runtime,alert}=require('./runtime');const {eq}=require('./source');const need=(x,m)=>{if(!x)throw Error(m)};
async function install(e,ch){const {dep,remote,guard}=runtime(e,ch);const list=await remote.catalog(),a=list.find(x=>x.id==='sam');need(a,'SAM_ROOT');const local=dep.status(a);if(local.state==='pending')need(local.recoverable,'INTENT_UNKNOWN');const t=local.state==='pending'?local.target:await remote.latest(a);need(t,'NO_RELEASE');
 const repair=local.state==='pending'&&local.repairable;const msg=repair?'隔離測試：目前程式與交易紀錄不一致。已驗證候選及原件備份；請確認其他 SAM/App/Widget 均停止，明確同意以固定候選修復程式（不變更帳本）。':'隔離測試｜覆蓋 SAM.js，保留所有 App 與資料。';
 if(!await alert(e,(local.state==='pending'?'恢復':'安裝')+' SAM '+t.version,msg,true))return;const current=(await remote.catalog()).find(x=>x.id==='sam');need(current&&eq(current,a),'CATALOG_CHANGED');if(local.state!=='pending'){const latest=await remote.latest(current);need(latest&&eq(latest,t),'RELEASE_CHANGED')}
 const bytes=await remote.fetch(current,t);guard();dep.deploy(a,t,bytes,{confirmed:true,...(repair?{repairObserved:local.observed}:{})});await alert(e,'安裝完成','請結束 Installer，重新開啟 SAM。')}
module.exports={install};
