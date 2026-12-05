// SAM-20 Test-only repair; no Core or App execution.
"use strict";
const IDENTITY=Object.freeze({component:"updater",channel:"test",version:"0.1.1",buildCommit:"__BUILD_COMMIT__",api:1});
function describe(){return {...IDENTITY,filename:module.filename};}
function health(context){
  if(!context||context.component!=="updater"||context.channel!=="test"||context.api!==1||typeof context.nonce!=="string"||!context.nonce||context.expectedBuild!==IDENTITY.buildCommit||context.expectedVersion!==IDENTITY.version)throw Error("Updater handshake rejected");
  return {...describe(),nonce:context.nonce,healthy:true};
}
// Contract only: fixed namespace and exact package identity, no arbitrary paths/URLs or writes.
function packageIntent(x){
  const keys=["component","channel","packageId","version","releaseId","assetId","sha256","bytes","api"];
  if(!x||Object.keys(x).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(x,k))||!['core','test-package','app'].includes(x.component)||x.channel!=="test"||typeof x.packageId!=="string"||!/^[a-z][a-z0-9-]{0,47}$/.test(x.packageId)||(x.component==='core'&&x.packageId!=='sam-core')||typeof x.version!=="string"||!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(x.version)||!x.version.split('.').every(v=>Number.isSafeInteger(Number(v)))||![x.releaseId,x.assetId,x.bytes].every(v=>Number.isSafeInteger(v)&&v>0)||x.bytes>128*1024||typeof x.sha256!=="string"||!/^[0-9a-f]{64}$/.test(x.sha256)||x.api!==1)throw Error("PACKAGE_INTENT_REJECTED");
  return Object.freeze({...x});
}
async function run(context){
  const result=health(context),alert=new Alert();
  alert.title="SAM Updater "+IDENTITY.version;
  alert.message="Isolated Test · Repair\n"+IDENTITY.buildCommit+"\nAPI 1\n"+(context.confirmationOnly?"Loaded identity confirmed.":"Core/App installation not yet implemented.");
  alert.addAction("OK");
  if(!context.confirmationOnly&&typeof context.discoverUpdater==="function")alert.addAction("Check exact version");
  if(await alert.presentAlert()!==1||context.confirmationOnly||typeof context.discoverUpdater!=="function")return result;
  const select=new Alert();select.title="Exact approved Test version";select.addTextField("0.1.2","");select.addAction("Check");select.addCancelAction("Cancel");
  if(await select.presentAlert()!==0)return result;
  const target=await context.discoverUpdater(select.textFieldValue(0).trim());
  return {...result,nextUpdater:target};
}
module.exports=Object.freeze({describe,health,run,packageIntent});
