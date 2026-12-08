'use strict';
const {makeProbe}=require('./shared-file-probe');
// Explicit run ID: no mutable discovery pointer and no real financial data.
function session({fm,hash,nonce}){
 const roots=['documents','library'];
 const perform=(fn)=>roots.map(root=>{try{return {root,...fn(makeProbe({fm,hash,rootKind:root}))}}catch(e){return {root,status:'ERROR',error:String(e.message||e)}}});
 return {
 start(run){return perform(p=>{const challenge=p.prepare(run);return {status:'PREPARED',challenge,first:p.attempt(run,nonce(),'app')}})},
 widget(run){return perform(p=>{const attempt=nonce(),response=p.respond(run,attempt);return {status:response.status,attempt,response,publication:response.status==='RESPONSE_WRITTEN'?p.attempt(run,nonce(),'widget'):null}})},
 verify(run,attempt){return perform(p=>({response:p.verifyResponse(run,attempt),publication:p.publication(run)}))},
 discoverRuns(){const roots=perform(p=>({runs:p.runs()}));return {roots,runs:[...new Set(roots.flatMap(x=>x.runs||[]))].sort()}},
 discover(run){return perform(p=>p.discover(run))}
 };
}
module.exports={session};
