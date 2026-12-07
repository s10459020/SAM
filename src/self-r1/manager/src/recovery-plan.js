'use strict';
// Pure recovery classification. No filesystem mutation or liveness inference.
// Only exact recorded hashes qualify; unknown bytes must remain untouched.
function recoveryPlan(journal, observed) {
 const validHash=x=>x===null||typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const stop=reason=>({status:'STOP',reason});
 if(!journal||journal.schema!=='sam-recovery/v1'||!Array.isArray(journal.files)||!journal.files.length||!observed||typeof observed!=='object')return stop('INVALID_JOURNAL');
 if(!['PREPARED','COMMITTED'].includes(journal.phase))return stop('INVALID_PHASE');
 const seen=new Set(), actions=[];
 for(const f of journal.files){
  if(!f||typeof f.name!=='string'||!['program.js','installed.json','entry','l3-prior.js','l3-prior.json'].includes(f.name)||seen.has(f.name)||!validHash(f.before)||!validHash(f.after)||!Object.prototype.hasOwnProperty.call(observed,f.name))return stop('INVALID_FILE');
  seen.add(f.name);
  const actual=observed[f.name], target=journal.phase==='COMMITTED'?f.after:f.before;
  if(actual!==f.before&&actual!==f.after)return stop('UNKNOWN_BYTES');
  if(actual!==target)actions.push({name:f.name,expected:actual,target});
 }
 return {status:actions.length?'RECOVER':'CONSISTENT',actions};
}
module.exports={recoveryPlan};
