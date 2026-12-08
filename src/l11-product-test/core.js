'use strict';
// Immutable snapshots. Only publication needs atomic, exclusive semantics.
// A retry is bound to its original revision and operation ID.
function createCore(store) {
 function read(revision) {
  const raw=store.read(revision);
  if(raw===null)return null;
  let record;
  try{record=JSON.parse(raw)}catch{throw Error('CORRUPT_SNAPSHOT')}
  if(!record||typeof record.op!=='string'||!Object.prototype.hasOwnProperty.call(record,'value'))throw Error('CORRUPT_SNAPSHOT');
  return {revision,op:record.op,value:record.value};
 }
 function state(){const revision=store.latest();return revision===null?null:read(revision)}
 function commit(expected,value,op){
  if(!Number.isSafeInteger(expected)||expected< -1||typeof op!=='string'||!op||value===undefined)throw Error('INVALID_TRANSACTION');
  const revision=expected+1,raw=JSON.stringify({op,value});
  const existing=()=>{const data=store.read(revision);if(data===null)return null;if(data===raw)return {status:'ALREADY_COMMITTED',revision};read(revision);return {status:'CONFLICT'}};
  const prior=existing();if(prior)return prior;
  if((state()?.revision??-1)!==expected)return {status:'CONFLICT'};
  try{store.publish(revision,raw)}catch(e){const result=existing();if(result)return result;throw e}
  return {status:'COMMITTED',revision};
 }
 return {state,commit};
}
module.exports={createCore};
