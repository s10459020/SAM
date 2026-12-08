'use strict';
const {createHost,makeReadOnlyWidget}=require('./native-test-host');
async function launchApp(env){const {FileManager,Data,UUID,config,args,Alert,ListWidget,Script,WebView,Timer,module}=env;const readOnly=config.runsInWidget===true;const fm=FileManager.local(),nonce=()=>UUID.string().replace(/-/g,'').toLowerCase();const compile=code=>{const m={exports:{}};new Function('module','Alert','Script','WebView',code)(m,Alert,Script,WebView);return m.exports};
 const roots=[fm,FileManager.iCloud()].filter(f=>f.joinPath(f.documentsDirectory(),'MoneyWidget.js')===module.filename);if(roots.length!==1||!roots[0].fileExists(module.filename))throw Error('APP_ENTRY_IDENTITY');
 const host=createHost({fm,Data,nonce,readOnly,packages:{},ui:null,compile});
 async function ask(title,message,actions){const a=new Alert();a.title=title;a.message=message;for(const x of actions)a.addAction(x);a.addCancelAction('取消');return a.presentAlert()}
 const widget=(s,msg)=>Script.setWidget(makeReadOnlyWidget(s,env,msg));
 if(readOnly){try{if(config.widgetFamily!=='large')return widget(null,'請使用大型 4×4');if(args?.widgetAction!=null)return widget(null,'目前禁止桌面扣款');if(!(await host.inspect()).state.apps.moneywidget.installed)return widget(null,'請在 SAM 安裝 MoneyWidget');await host.startApp({config,args,renderReadOnly:s=>widget(s,'唯讀 · 最後保存資料')})}catch(e){widget(null,'安全停止：'+String(e.message).slice(0,80))}return}
 if(config.runsInApp!==true||args?.widgetAction!=null)throw Error('APP_CONTEXT');if(!(await host.inspect()).state.apps.moneywidget.installed){await ask('MoneyWidget','尚未安裝，請開啟 SAM 管理。',['關閉']);return}await host.startApp({config,args,nativeWait:ms=>new Promise(r=>Timer.schedule(ms,false,r)),confirm:async(t,m)=>await ask(t,'僅建立虛構測試預算；'+m,['確認'])===0,notice:m=>ask('安全停止',m,['關閉'])});}
module.exports={launchApp};
