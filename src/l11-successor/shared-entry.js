'use strict';
const {session}=require('./shared-session');
// Same SAM script, explicit widget parameter, no mutable pointer or live data.
async function main({FileManager,Data,UUID,config,args,Alert,ListWidget,Script,Pasteboard,hash}){
 const nonce=()=>UUID.string().replace(/-/g,'').toLowerCase();
 const s=session({fm:FileManager.local(),hash:x=>hash(Data.fromString(x).getBytes()),nonce});
 const token=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
 if(config.runsInWidget){const w=new ListWidget(),run=args.widgetParameter;w.addText('SAM 共用儲存探驗');if(!token(run)){w.addText('需要 32 字元挑戰碼');Script.setWidget(w);return}w.addText(run);for(const r of s.widget(run)){w.addText(r.root+': '+r.status);if(r.status==='RESPONSE_WRITTEN'){w.addText(r.attempt);w.addText(r.publication.returned+' / '+r.publication.observed)}}Script.setWidget(w);return}
 const menu=new Alert();menu.title='SAM 共用儲存探驗';menu.message='合成資料；不操作正式財務。';menu.addAction('建立挑戰');menu.addAction('核對回應');menu.addCancelAction('離開');const choice=await menu.presentAlert();if(choice<0)return;
 let report;if(choice===0){const run=nonce();report={run,observations:s.start(run),note:'Set widget parameter to run; copy exact response tokens.'}}else{const a=new Alert();a.title='核對 Widget 回應';a.addTextField('挑戰碼');a.addTextField('documents 回應碼');a.addTextField('library 回應碼');a.addAction('核對');a.addCancelAction('取消');if(await a.presentAlert()<0)return;const run=a.textFieldValue(0),attempts=[a.textFieldValue(1),a.textFieldValue(2)];if(!token(run))throw Error('INVALID_RUN');report={run,observations:attempts.map((attempt,i)=>token(attempt)?s.verify(run,attempt)[i]:{root:['documents','library'][i],status:'NOT_TESTED'})}}
 const result=new Alert();result.title='探驗結果（非交易資格）';result.message=JSON.stringify(report,null,2);result.addAction('複製完整結果');result.addCancelAction('關閉');if(await result.presentAlert()===0)Pasteboard.copyString(JSON.stringify(report,null,2));
}
module.exports={main};
