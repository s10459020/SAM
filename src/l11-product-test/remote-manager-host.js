'use strict';
const {sha256}=require('./sha256'),{nativeRPC,catalogSource}=require('./native-test-host'),{createAsyncPlatform}=require('./async-platform'),{createBootstrap}=require('./bootstrap-async'),{remoteAppSource,nativeTransport}=require('./remote-app-source');
// Manager seed is platform-owned. All App packages come exclusively from the App's release source.
function createRemoteHost({fm,Data,Request,nonce,packages,ui,compile,beforeAppFetch}){
 const encode=s=>Data.fromString(s).getBytes(),decode=b=>Data.fromBytes(Array.from(b)).toRawString();
 if(!packages||Object.keys(packages).join('|')!=='manager')throw Error('MANAGER_SEED_ONLY');
 const catalog=catalogSource(packages,encode),transport=nativeTransport({Request,Data});
 const sourceFactory=(kind,ch)=>{if(kind==='manager')return catalog(kind,ch);if(kind!=='app')throw Error('SOURCE_KIND');const s=remoteAppSource(transport,ch);return {...s,async fetch(t){const pkg=await s.fetch(t);const code=decode(pkg.bytes);if(sha256(encode(code))!==pkg.target.sha256)throw Error('APP_ENCODING');new Function('module','Alert','Script','WebView',code);await beforeAppFetch();return pkg}}};
 const platform=createAsyncPlatform({rpc:nativeRPC({fm,readOnly:false,encode,nonce}),channel:'test',hash:sha256,encodeText:encode});
 const loadProgram=async selected=>{const b=await platform.readProgram(selected),code=decode(b);if(sha256(encode(code))!==selected.target.sha256)throw Error('PROGRAM_ENCODING');return compile(code)};
 const seedSource=async()=>{const source=sourceFactory('manager','test'),target=await source.discover(null);if(!await ui.confirm('manager',target)||!ui.isOpen())return null;return source.fetch(target)};
 const boot=createBootstrap({platform,loadProgram,seedSource,ui,nonce,sourceFactory,transport:null});
 return {inspect:()=>platform.inspect(),startManager:()=>boot.start()};
}
module.exports={createRemoteHost};
