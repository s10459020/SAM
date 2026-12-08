'use strict';
const {createNativeRPC,NAMESPACE}=require('./native-rpc'),{createAsyncPlatform}=require('./async-platform'),{transport,makeLoader}=require('./native-adapters'),{createNativeUI}=require('./native-ui'),{legacyInventory}=require('./legacy-inventory'),{runBatch}=require('./acceptance-batch');
async function main({entry,packages,WebView,Timer,Request,Data,FileManager,UUID,importModule,config,Script,ListWidget,Pasteboard,Alert}){
 const fm=FileManager.local(),cloud=FileManager.iCloud(),pairs=[[fm,'local'],[cloud,'icloud']].filter(([f])=>f.joinPath(f.documentsDirectory(),'SAM.js')===entry);
 if(pairs.length!==1||!pairs[0][0].fileExists(entry))throw Error('SAME_SAM_ENTRY_REQUIRED');
 const nonce=()=>UUID.string().replace(/-/g,'').toLowerCase(),schedule=(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()},net=transport({Request,Data});
 const newRPC=(readOnly=false)=>createNativeRPC(WebView,NAMESPACE,{schedule,readOnly}),make=rpc=>createAsyncPlatform({rpc,channel:'test',hash:net.hash,encodeText:net.encodeText});
 // Widget has no write capability and may not initialize a missing database.
 if(config.runsInWidget){const w=new ListWidget();w.addText('SAM 交易驗收');try{const p=make(await newRPC(true)),x=await p.openApp('moneywidget');try{const d=await x.data.read();if(d.data?.phase!=='durable')throw Error('NO_DURABLE_RECEIPT');w.addText('READ PASS');w.addText('Rev '+d.revision);w.addText(d.data.run.slice(0,12))}finally{x.close()}}catch(e){w.addText('UNQUALIFIED');w.addText(String(e.message||e).slice(0,80))}Script.setWidget(w);return}
 const ui=createNativeUI({WebView,schedule});
 try{const f=await ui.acceptanceFrame('SAM 後繼平台驗收','合成資料專用。舊版與財務資料不修改。',[['run','執行集中驗收']]);if(await ui.acceptanceChoose(f)!=='run')return;
 let report;
 try{const r=await newRPC(),a=make(r),b=make(await newRPC());const loadProgram=makeLoader({fm,Data,nonce,importModule,readProgram:a.readProgram});report=await runBatch({platform:a,other:b,loadProgram,packages,nonce,rawRPC:await newRPC(),inventory:()=>legacyInventory({fm,entry,storage:pairs[0][1],hash:net.hash,encode:net.encodeText}),witness:async s=>!!await ui.acceptanceFrame('SAM '+s.identity.version,'確認版本介面就緒')})}catch(e){report={suite:'L11-install-acceptance-v1',result:'UNQUALIFIED',error:String(e.message||e)}}
 const msg=report.result+'\n'+(report.checks??[]).map(x=>x.status+' '+x.label+(x.error?'：'+x.error:'')).join('\n')+(report.observations?.durable?'\n可關閉並重新開啟，或核對 SAM Widget。':'');
 let copied=false;while(ui.isOpen()){const frame=await ui.acceptanceFrame(copied?'已複製':'集中驗收結果',msg,[['copy',copied?'再次複製':'一鍵複製完整結果']]);if(await ui.acceptanceChoose(frame)!=='copy')break;Pasteboard.copyString(JSON.stringify(report,null,2));copied=true}
 }finally{await ui.finish()}
}
module.exports={main};
