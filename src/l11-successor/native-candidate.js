'use strict';
const {createNativeRPC,NAMESPACE}=require('./native-rpc');const {createAsyncPlatform}=require('./async-platform');const {createBootstrap}=require('./bootstrap-async');const {createAppEntry}=require('./app-entry-async');const {createNativeUI}=require('./native-ui');const {transport,makeLoader}=require('./native-adapters');
async function assemble({WebView,Timer,Request,Data,fm,nonce,importModule,seedSource,fixtureOnly}){
 if(fixtureOnly!==true)throw Error('PRODUCT_ACTIVATION_DISABLED');
 const schedule=(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()};
 const rpc=await createNativeRPC(WebView,NAMESPACE,{schedule});const net=transport({Request,Data});
 const platform=createAsyncPlatform({rpc,channel:'test',hash:net.hash,encodeText:net.encodeText});
 const loadProgram=makeLoader({fm,Data,nonce,importModule,readProgram:platform.readProgram});
 // No external production source: synthetic fixed payloads supplied by harness.
 if(typeof seedSource!=='function')throw Error('FIXTURE_SEED_REQUIRED');
 const ui=createNativeUI({WebView,schedule});const bootstrap=createBootstrap({platform,loadProgram,seedSource,ui,transport:{...net,request:async()=>{throw Error('FIXTURE_NETWORK_DISABLED')}},nonce});
 return {start:()=>bootstrap.start(),inspect:()=>platform.inspect(),app:()=>createAppEntry({platform,loadProgram,appId:'moneywidget'}).start({fixtureOnly:true})};
}
module.exports={assemble};
