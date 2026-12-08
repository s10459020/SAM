'use strict';
const {idbTransaction}=require('./idb-transaction');
const ORIGIN='https://sam-l11-storage.invalid';
// Only the isolated successor fixture. Never share the v0.3.7 probe database
// or any live product namespace. No production activation switch.
const NAMESPACE='sam-l11-candidate-test';
function startCode(id,req){return '(()=>{const slot={id:'+JSON.stringify(id)+',result:""};window.__samL11=slot;('+idbTransaction.toString()+')('+JSON.stringify({...req,db:NAMESPACE})+').then(v=>{slot.result=JSON.stringify({ok:true,value:v})},e=>{slot.result=JSON.stringify({ok:false,error:String(e)})});return "STARTED"})()'}
function readCode(id){return '(()=>{const s=window.__samL11;return s&&s.id==='+JSON.stringify(id)+'?s.result:"STALE"})()'}
async function createNativeRPC(WebView,db,{schedule,now=Date.now,readOnly=false}={}){
 if(db!==NAMESPACE)throw Error('NATIVE_WRITE_NOT_QUALIFIED');
 if(typeof schedule!=='function')throw Error('SCHEDULER_REQUIRED');
 const bounded=async work=>{let stop;try{return await Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{stop=schedule(5000,()=>reject(Error('RPC_TIMEOUT')))})])}finally{stop?.()}};
 const view=new WebView();view.shouldAllowRequest=request=>{const url=typeof request==='string'?request:request?.url;return url===ORIGIN+'/'||url===ORIGIN||url==='about:blank'};
 await bounded(()=>view.loadHTML('<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><title>SAM isolated successor</title>',ORIGIN+'/'));
 if(await bounded(()=>view.evaluateJavaScript('location.origin',false))!==ORIGIN)throw Error('ORIGIN_UNAVAILABLE');
 if(await bounded(()=>view.evaluateJavaScript('typeof indexedDB !== "undefined"',false))!==true)throw Error('IDB_UNAVAILABLE');
 let seq=0,active=false,poisoned=false;
 return async req=>{
  if(readOnly&&!['head','snapshot','read','blob'].includes(req.kind))throw Error('READ_ONLY_CONTEXT');
  if(active||poisoned)throw Error(poisoned?'RPC_REOPEN_REQUIRED':'RPC_BUSY');active=true;const id=String(++seq);
  try{if(await bounded(()=>view.evaluateJavaScript(startCode(id,readOnly?{...req,existingOnly:true}:req),false))!=='STARTED')throw Error('RPC_START');const deadline=now()+5000;
   while(now()<deadline){const raw=await bounded(()=>view.evaluateJavaScript(readCode(id),false));if(typeof raw!=='string'||raw==='STALE')throw Error('RPC_RESPONSE_TYPE');if(raw){const r=JSON.parse(raw);if(r?.ok===true)return r.value;if(r?.ok===false)throw Object.assign(Error(r.error||'IDB_ERROR'),{knownTransactionFailure:true});throw Error('RPC_RESPONSE_SHAPE')}await new Promise(resolve=>schedule(60,resolve))}throw Error('RPC_TIMEOUT');
  }catch(e){if(!e.knownTransactionFailure)poisoned=true;throw e}finally{active=false}
 };
}
module.exports={createNativeRPC,startCode,readCode,NAMESPACE};
