'use strict';
const {makeRace}=require('./native-race');
async function main({FileManager,Data,UUID,config,args,Alert,ListWidget,Script,Pasteboard,Timer,hash}){
 const nonce=()=>UUID.string().replace(/-/g,'').toLowerCase(), fm=FileManager.local();
 const race=kind=>makeRace({fm,kind,hash:s=>hash(Data.fromString(s).getBytes())});
 const wait=ms=>new Promise(resolve=>Timer.schedule(ms,false,resolve));
 const pick=async(title,message,choices)=>{const a=new Alert();a.title=title;a.message=message;for(const x of choices)a.addAction(x);a.addCancelAction('取消');return a.presentAlert()};
 const report=async obj=>{const a=new Alert();a.title='R6 原生探驗（非正式交易資格）';a.message=JSON.stringify(obj,null,2);a.addAction('複製結果');a.addCancelAction('關閉');if(await a.presentAlert()===0)Pasteboard.copyString(JSON.stringify(obj,null,2))};
 const parse=s=>{const m=/^r6:(documents|library):([a-f0-9]{32})$/.exec(s||'');if(!m)throw Error('RUN_PARAMETER');return {kind:m[1],run:m[2]}};
 async function compete(r,run,role){if(!r.ready(run,role))r.stage(run,role,nonce());const peer=role==='app'?'widget':'app',until=Date.now()+(role==='app'?25000:4500);while(Date.now()<until){if(r.ready(run,peer)){if(r.observe(run).state!=='MISSING')return {status:'TARGET_NOT_EMPTY',audit:r.audit(run)};return {status:'ATTEMPTED',result:r.publish(run,role),audit:r.audit(run)}}await wait(50)}return {status:'PEER_TIMEOUT',audit:r.audit(run)}}
 if(config.runsInWidget){const w=new ListWidget();w.addText('SAM R6');try{let selected;if(args.widgetParameter==='r6'){const now=Date.now(),active=['documents','library'].flatMap(kind=>race(kind).discover().map(run=>({kind,run}))).filter(({kind,run})=>{const a=race(kind).audit(run);return a.mode==='race'&&a.readyApp&&!a.beginApp&&!a.beginWidget&&now-a.readyApp.t>=0&&now-a.readyApp.t<30000});if(active.length!==1)throw Error(active.length?'AMBIGUOUS_RUN':'NO_ACTIVE_RACE');selected=active[0]}else selected=parse(args.widgetParameter);const {kind,run}=selected,x=await compete(race(kind),run,'widget');w.addText(x.status);w.addText(x.audit.status)}catch(e){w.addText(String(e.message||e).slice(0,100))}Script.setWidget(w);return}
 const i=await pick('R6 原生交易探驗','只使用隔離合成資料，不接入正式財務。',['建立測試','App 競爭','讀回／中斷核對','提交後中斷點']);if(i<0)return;
 if(i===0){const k=await pick('儲存位置','選擇先前已證實共用的根目錄',['documents','library']);if(k<0)return;const kind=['documents','library'][k],m=await pick('測試類型','每次使用新 run，不覆寫既有紀錄',['首次發布競爭','提交前中斷','提交後中斷']);if(m<0)return;const mode=['race','before','after'][m],r=race(kind),run=nonce();r.prepare(run,mode,mode==='race'?262144:65536);if(mode==='before'||mode==='after')r.stage(run,'app',nonce());await report({parameter:`r6:${kind}:${run}`,mode,audit:r.audit(run),instruction:mode==='race'?'既有 Widget 參數固定設為 r6；執行 App 競爭並觸發 Widget。未同時執行則不算通過。':mode==='before'?'在此刻強制關閉 App，再開啟讀回核對；不要提交。':'接著選提交後中斷點，再強制關閉 App。'});return}
 const found=['documents','library'].flatMap(kind=>race(kind).discover().map(run=>({kind,run})));if(!found.length){await report({status:'NO_RUNS'});return}const chosen=found.length===1?0:await pick('選擇既有 R6 run','不假定目錄順序等於時間。',found.map(x=>x.kind+':'+x.run));if(chosen<0)return;const {kind,run}=found[chosen],r=race(kind);
 if(i===1){await report(await compete(r,run,'app'));return}if(i===2){await report(r.audit(run));return}
 if(r.audit(run).mode!=='after')throw Error('MODE');r.publish(run,'app',{omitEnd:true});await report({status:'PUBLICATION_STOP_POINT_NO_RECEIPT',instruction:'強制關閉 App，重新開啟並讀回同一 run。',parameter:`r6:${kind}:${run}`,audit:r.audit(run)});
}
module.exports={main};
