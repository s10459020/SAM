'use strict';
// Test-only assisted replacement. No automatic overwrite or execution.
const ROOT='https://s10459020.github.io/SAM/',MANIFEST=ROOT+'test/manifest.json',PROGRAM=ROOT+'test/SAM.js',EDITOR='scriptable:///open/SAM';
async function verifiedUpdate({fetchBytes,decode,encode,hash,currentCommit}){
 const mb=await fetchBytes(MANIFEST);if(!mb||mb.length>4096)throw Error('MANIFEST_SIZE');
 const m=JSON.parse(decode(mb));
 if(m.schema!=='sam-l11-acceptance/v1'||m.scope!=='synthetic-test-only'||!(/^[a-f0-9]{40}$/).test(m.sourceCommit)||!(/^[a-f0-9]{64}$/).test(m.sha256)||!Number.isSafeInteger(m.bytes)||m.bytes<1||m.bytes>1048576)throw Error('MANIFEST_IDENTITY');
 if(m.sourceCommit===currentCommit)return {status:'CURRENT',manifest:m};
 const bytes=await fetchBytes(PROGRAM);
 if(bytes.length!==m.bytes||hash(bytes)!==m.sha256)throw Error('PROGRAM_HASH');
 const code=decode(bytes),roundtrip=encode(code);
 if(roundtrip.length!==bytes.length||hash(roundtrip)!==m.sha256)throw Error('PROGRAM_ENCODING');
 return {status:'VERIFIED',manifest:m,code};
}
async function assist(env,hash,currentCommit){
 const {Request,Data,Alert,Pasteboard,Safari}=env;
 async function fetchBytes(url){const r=new Request(url);r.timeoutInterval=20;r.headers={'Cache-Control':'no-cache'};r.onRedirect=()=>null;const d=await r.load();if(!d||r.response?.statusCode!==200||r.response.url!==url)throw Error('HTTP_OR_REDIRECT');return d.getBytes()}
 async function ask(title,message,actions,cancel){const a=new Alert();a.title=title;a.message=message;for(const s of actions)a.addAction(s);if(cancel)a.addCancelAction(cancel);return a.presentAlert()}
 const x=await verifiedUpdate({fetchBytes,decode:b=>Data.fromBytes(Array.from(b)).toRawString(),encode:s=>Data.fromString(s).getBytes(),hash,currentCommit});
 if(x.status==='CURRENT'){await ask('SAM Test','目前已是發布版本。',['完成']);return 'CURRENT'}
 if(await ask('SAM Test 更新','固定來源 '+x.manifest.sourceCommit.slice(0,12)+'；完整性已驗證。只複製程式，不自動覆寫。',['複製並開啟 SAM 編輯器'],'取消')!==0)return 'CANCELLED';
 Pasteboard.copyString(x.code);
 await ask('已複製','接下來開啟 SAM 編輯器，全選並貼上。若無法跳轉，可手動開啟。',['開啟編輯器']);
 try{Safari.open(EDITOR)}catch(e){await ask('已複製','請手動開啟 SAM 編輯器，全選並貼上。',['完成'])}
 return 'COPIED';
}
module.exports={verifiedUpdate,assist,ROOT,EDITOR};
