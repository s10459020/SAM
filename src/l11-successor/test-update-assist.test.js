'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {verifiedUpdate,assist,EDITOR}=require('./test-update-assist');
const hash=b=>createHash('sha256').update(Buffer.from(b)).digest('hex'),encode=s=>Array.from(Buffer.from(s)),decode=b=>Buffer.from(b).toString('utf8');
const code='// SAM 測試\n',body=encode(code),commit='a'.repeat(40),manifest={schema:'sam-l11-acceptance/v1',scope:'synthetic-test-only',sourceCommit:commit,bytes:body.length,sha256:hash(body)};
const opts=(m=manifest,b=body)=>({fetchBytes:async u=>u.endsWith('manifest.json')?encode(JSON.stringify(m)):b,hash,encode,decode,currentCommit:'b'.repeat(40)});
(async()=>{
 assert.equal((await verifiedUpdate(opts())).code,code);
 assert.equal((await verifiedUpdate({...opts(),currentCommit:commit})).status,'CURRENT');
 await assert.rejects(verifiedUpdate(opts({...manifest,scope:'official'})),/MANIFEST_IDENTITY/);
 await assert.rejects(verifiedUpdate(opts({...manifest,bytes:0})),/MANIFEST_IDENTITY/);
 await assert.rejects(verifiedUpdate(opts(manifest,encode('bad'))),/PROGRAM_HASH/);
 await assert.rejects(verifiedUpdate({...opts(),encode:()=>[]}),/PROGRAM_ENCODING/);
 let copied=[],opened=[],choice=0;
 class Request{constructor(url){this.url=url;this.response={statusCode:200,url}}async load(){return {getBytes:()=>this.url.endsWith('manifest.json')?encode(JSON.stringify(manifest)):body}}}
 class Alert{addAction(){}addCancelAction(){}async presentAlert(){return choice}}
 const env={Request,Alert,Data:{fromBytes:b=>({toRawString:()=>decode(b)}),fromString:s=>({getBytes:()=>encode(s)})},Pasteboard:{copyString:s=>copied.push(s)},Safari:{open:u=>opened.push(u)}};
 assert.equal(await assist(env,hash,'b'.repeat(40)),'COPIED');assert.deepEqual(copied,[code]);assert.deepEqual(opened,[EDITOR]);
 choice=-1;assert.equal(await assist(env,hash,'b'.repeat(40)),'CANCELLED');assert.equal(copied.length,1);
 env.Request=class extends Request{constructor(url){super(url);this.response.url='https://example.com/'}};
 await assert.rejects(assist(env,hash,'b'.repeat(40)),/HTTP_OR_REDIRECT/);assert.equal(copied.length,1);
 console.log('PASS assisted update: 9 scenarios');
})().catch(e=>{console.error(e);process.exitCode=1});
