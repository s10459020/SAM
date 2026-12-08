'use strict';
const {sha256}=require('./sha256'),{createHost,makeReadOnlyWidget}=require('./native-test-host'),{createNativeUI}=require('./native-ui'),{makeEntry}=require('./independent-entry');
async function launch(env,packages,entry){const {FileManager,module,Data,UUID,config,args,Alert,ListWidget,Script,WebView,Timer,Safari}=env;const fm=FileManager.local(),nonce=()=>UUID.string().replace(/-/g,'').toLowerCase();const compile=code=>{const m={exports:{}};new Function('module','Alert','Script','WebView',code)(m,Alert,Script,WebView);return m.exports};
 if(config.runsInWidget){const w=new ListWidget();w.addText('SAM · 管理平台');w.addText('請改綁 MoneyWidget');Script.setWidget(w);return}
 if(config.runsInApp!==true||args?.widgetAction!=null)throw Error('APP_CONTEXT');const owned=makeEntry({FileManager,module,Data,nonce,hash:sha256,code:entry});
 const schedule=(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()};const ui=createNativeUI({WebView,schedule});
 const host=createHost({fm,Data,nonce,readOnly:false,packages,ui,compile,beforeAppFetch:()=>owned.ensure()});
 async function ask(title,message,actions){const a=new Alert();a.title=title;a.message=message;for(const x of actions)a.addAction(x);a.addCancelAction('取消');return a.presentAlert()}
 const s=await host.inspect(),installed=!!s.state.apps.moneywidget.installed,actions=['管理 SAM'];if(installed)actions.push('建立／開啟 MoneyWidget');
 const choice=await ask('SAM 產品測試','獨立 App 入口 · 隔離測試資料。MoneyWidget '+(installed?'已安裝':'未安裝')+'；入口 '+owned.inspect(),actions);
 if(choice===0){try{await host.startManager()}catch(e){if(ui.isOpen())await ui.result('安全停止：'+String(e.message))}finally{await ui.finish()}}else if(choice===1&&installed){try{owned.ensure();Safari.open('scriptable:///run/MoneyWidget')}catch(e){await ask('獨立入口未開啟','保留既有腳本：'+String(e.message),['關閉'])}}
}
module.exports={launch};
