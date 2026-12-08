'use strict';
const {sha256}=require('./sha256'),{createHost,makeReadOnlyWidget}=require('./native-test-host'),{createNativeUI}=require('./manager-ui-v5'),{makeEntry}=require('./independent-entry');
async function launch(env,packages,entry){const {FileManager,module,Data,UUID,config,args,Alert,ListWidget,Script,WebView,Timer,Safari}=env;const fm=FileManager.local(),nonce=()=>UUID.string().replace(/-/g,'').toLowerCase();const compile=code=>{const m={exports:{}};new Function('module','Alert','Script','WebView',code)(m,Alert,Script,WebView);return m.exports};
 if(config.runsInWidget){const w=new ListWidget();w.addText('SAM · 管理平台');w.addText('請改綁 MoneyWidget');Script.setWidget(w);return}
 if(config.runsInApp!==true||args?.widgetAction!=null)throw Error('APP_CONTEXT');const owned=makeEntry({FileManager,module,Data,nonce,hash:sha256,code:entry});
 const schedule=(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()};
 let openApp=false;
 const ui=createNativeUI({WebView,schedule,entry:owned,onUpdate:env.samUpdate,onOpen:async()=>{owned.ensure();openApp=true}});
 const host=createHost({fm,Data,nonce,readOnly:false,packages,ui,compile,beforeAppFetch:()=>owned.ensure()});
 try{await host.startManager()}catch(e){if(ui.isOpen())await ui.result('安全停止：'+String(e.message))}finally{await ui.finish()}
 if(openApp)Safari.open('scriptable:///run/MoneyWidget');
}
module.exports={launch};
