'use strict';
const {makeBatch}=require('./native-batch');
async function main({FileManager,Data,UUID,config,args,Alert,ListWidget,Script,Pasteboard,Timer,hash}){
 const nonce=()=>UUID.string().replace(/-/g,'').toLowerCase();const b=makeBatch({fm:FileManager.local(),hash:s=>hash(Data.fromString(s).getBytes()),nonce,wait:ms=>new Promise(resolve=>Timer.schedule(ms,false,resolve))});
 const pick=async(title,message,actions)=>{const a=new Alert();a.title=title;a.message=message;for(const x of actions)a.addAction(x);a.addCancelAction('取消');return a.presentAlert()};
 const report=async x=>{const a=new Alert();a.title='SAM 整批驗收結果';a.message=JSON.stringify(x,null,2);a.addAction('複製完整結果');a.addCancelAction('關閉');if(await a.presentAlert()===0)Pasteboard.copyString(JSON.stringify(x,null,2))};
 if(config.runsInWidget){const w=new ListWidget();w.addText('SAM 整批驗收 v2');try{if(args?.widgetParameter!=='r6')throw Error('保留 Widget 參數 r6');const active=b.active();if(active.length>1)throw Error('AMBIGUOUS_BATCH');if(!active.length){w.addText('無待參與批次')}else{w.addText(await b.participate(active[0].id,'widget'));w.addText(active[0].id.slice(0,8))}}catch(e){w.addText(String(e.message||e).slice(0,100))}Script.setWidget(w);return}
 const i=await pick('SAM 原生整批驗收','10個場景，隔離合成資料。開始後回到桌面觸發 Widget，再返回 SAM；讀回結果前可強制結束 Scriptable 再開啟。',['開始整批驗收','讀回完整結果']);if(i<0)return;
 if(i===0){const m=b.create();await b.participate(m.id,'app');await report({instruction:'本輪提交前／後停止點已建立；強制結束 Scriptable 再重新開啟 SAM，選讀回完整結果。未真正強制結束則僅算重新讀回。',...b.summary(m.id)});return}
 const ids=b.ids().map(id=>b.manifest(id)).sort((a,z)=>z.created-a.created);if(!ids.length){await report({status:'NO_BATCH'});return}const k=ids.length===1?0:await pick('選擇批次','最近建立的批次在前',ids.map(m=>new Date(m.created).toISOString()+' '+m.id.slice(0,8)));if(k>=0)await report(b.summary(ids[k].id));
}
module.exports={main};
