'use strict';
const assert=require('node:assert/strict');const {dispatch}=require('./shared-dispatch');
let calls=[],choice=0;class Alert{addAction(){}addCancelAction(){}async presentAlert(){return choice}}
const fs=root=>({documentsDirectory:()=>root,joinPath:(a,b)=>a+'/'+b,fileExists:()=>true});const FileManager={local:()=>fs('/local'),iCloud:()=>fs('/cloud')};const opts={legacy:()=>calls.push('legacy'),probe:()=>calls.push('probe'),hash:()=>''};
const go=(runsInWidget,args,entry='/local/SAM.js')=>dispatch({entry,FileManager,config:{runsInWidget},args,Alert},opts);
(async()=>{await go(false,{});assert.equal(calls.pop(),'probe');console.log('PASS native app selects probe');choice=1;await go(false,{});assert.equal(calls.pop(),'legacy');console.log('PASS native app retains prior suite');choice=-1;await go(false,{});assert.equal(calls.length,0);console.log('PASS native app cancels without dispatch');await go(true,{widgetParameter:'a'.repeat(32)});assert.equal(calls.pop(),'probe');await go(true,{});assert.equal(calls.pop(),'legacy');console.log('PASS same Widget script routes explicit challenge or legacy');await assert.rejects(go(false,{},'/tmp/SAM.js'),/SAME_SAM_ENTRY_REQUIRED/);assert.equal(calls.length,0);console.log('PASS entry identity guard');await go(false,undefined);assert.equal(calls.pop(),'legacy');console.log('PASS legacy harness compatibility');
 const direct=(args,config={runsInWidget:false,runsInApp:true},entry='/local/SAM.js')=>dispatch({entry,FileManager,config,args,Alert},{...opts,update:()=>calls.push('update'),currentCommit:'a'.repeat(40)});
 await direct({queryParameters:{action:'update'}});assert.equal(calls.pop(),'update');
 await assert.rejects(direct({queryParameters:{action:'unknown'}}),/UPDATE_ROUTE_UNAVAILABLE/);
 await assert.rejects(direct({queryParameters:{action:'update'}},{runsInWidget:false,runsInApp:false}),/UPDATE_ROUTE_UNAVAILABLE/);
 await direct({queryParameters:{action:'update'}},{runsInWidget:true,runsInApp:false});assert.equal(calls.pop(),'legacy');
 await assert.rejects(direct({queryParameters:{action:'update'}},undefined,'/tmp/SAM.js'),/SAME_SAM_ENTRY_REQUIRED/);
 assert.equal(calls.length,0);console.log('PASS direct update route: 5 cases');})().catch(e=>{console.error(e);process.exitCode=1});
