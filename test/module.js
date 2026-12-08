"use strict";
const modules={"./sha256":(module,exports,require)=>{
'use strict';
// SHA-256 over exact byte arrays, no Node dependency.
const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const R=(x,n)=>(x>>>n)|(x<<(32-n));
function sha256(bytes){const a=Array.from(bytes);if(a.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('BYTES');const len=a.length*8;a.push(128);while(a.length%64!==56)a.push(0);const hi=Math.floor(len/4294967296),lo=len>>>0;for(const word of [hi,lo])for(let s=24;s>=0;s-=8)a.push((word>>>s)&255);const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Int32Array(64);for(let j=0;j<a.length;j+=64){for(let i=0;i<16;i++){const k=j+i*4;w[i]=a[k]<<24|a[k+1]<<16|a[k+2]<<8|a[k+3]}for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(R(x,7)^R(x,18)^(x>>>3))+w[i-7]+(R(y,17)^R(y,19)^(y>>>10)))|0}let [A,B,C,D,E,F,G,H]=h;for(let i=0;i<64;i++){const t1=(H+(R(E,6)^R(E,11)^R(E,25))+((E&F)^(~E&G))+K[i]+w[i])|0,t2=((R(A,2)^R(A,13)^R(A,22))+((A&B)^(A&C)^(B&C)))|0;H=G;G=F;F=E;E=(D+t1)|0;D=C;C=B;B=A;A=(t1+t2)|0}for(const [i,x] of [A,B,C,D,E,F,G,H].entries())h[i]=(h[i]+x)|0}return h.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('')}
module.exports={sha256};

},"./native-race":(module,exports,require)=>{
'use strict';
// Synthetic qualification only. This does not enable a production RPC adapter.
const NS='SAM-L11-native-race-v1', MAX=1024*1024, token=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
function makeRace({fm,hash,kind,clock=Date.now}){
 if(!['documents','library'].includes(kind))throw Error('ROOT');
 const base=fm.joinPath(kind==='documents'?fm.documentsDirectory():fm.libraryDirectory(),NS);
 const p=(run,name)=>fm.joinPath(fm.joinPath(base,run),name);
 const need=(x,m)=>{if(!x)throw Error(m)};
 const ensure=x=>{if(!fm.fileExists(x))fm.createDirectory(x,false);need(fm.isDirectory(x),'DIRECTORY')};
 const encode=b=>{const body=JSON.stringify(b);return JSON.stringify({body,digest:hash(body)})};
 function read(path){try{if(!fm.fileExists(path))return {state:'MISSING'};if(fm.isDirectory(path)||fm.fileSize(path)>MAX)return {state:'INVALID'};const raw=fm.readString(path),x=JSON.parse(raw);need(typeof x.body==='string'&&hash(x.body)===x.digest,'DIGEST');return {state:'VALID',digest:x.digest,body:JSON.parse(x.body)}}catch(e){return {state:'INVALID',error:String(e.message||e).slice(0,120)}}}
 function write(path,b){need(!fm.fileExists(path),'EXISTS');const raw=encode(b);need(raw.length<MAX,'SIZE');fm.writeString(path,raw);const x=read(path);need(x.state==='VALID'&&x.digest===hash(JSON.stringify(b)),'READBACK');return x.digest}
 function manifest(run){need(token(run),'RUN');const x=read(p(run,'manifest'));need(x.state==='VALID'&&x.body.run===run&&x.body.kind===kind&&['race','before','after'].includes(x.body.mode),'MANIFEST');return x.body}
 function prepare(run,mode,size=65536){need(token(run)&&['race','before','after'].includes(mode)&&[1024,65536,262144].includes(size),'INPUT');ensure(base);const dir=fm.joinPath(base,run);need(!fm.fileExists(dir),'RUN_EXISTS');ensure(dir);write(p(run,'manifest'),{run,kind,mode,size,created:clock()});return {run,kind,mode,size}}
 function stage(run,role,attempt){const m=manifest(run);need(['app','widget'].includes(role)&&token(attempt),'ACTOR');need(m.mode==='race'||role==='app','MODE');const path=p(run,'stage-'+role+'-'+attempt);const digest=write(path,{run,kind,mode:m.mode,role,attempt,payload:(role==='app'?'A':'W').repeat(m.size)});write(p(run,'ready-'+role),{run,role,attempt,digest,t:clock()});return {run,role,attempt,digest}}
 function ready(run,role){const x=read(p(run,'ready-'+role));if(x.state!=='VALID')return null;const b=x.body;need(b.run===run&&b.role===role&&token(b.attempt),'READY');const s=read(p(run,'stage-'+role+'-'+b.attempt));need(s.state==='VALID'&&s.digest===b.digest,'STAGE');return b}
 function observe(run){manifest(run);const x=read(p(run,'slot'));if(x.state==='VALID'){const b=x.body;const m=manifest(run);if(b.run!==run||b.kind!==kind||b.mode!==m.mode||!['app','widget'].includes(b.role)||!token(b.attempt)||b.payload!==(b.role==='app'?'A':'W').repeat(m.size))return {state:'INVALID'};return {state:'VALID',digest:x.digest,role:b.role,attempt:b.attempt}}return {state:x.state}}
 function publish(run,role,{omitEnd=false}={}){const m=manifest(run),s=ready(run,role);need(s,'NOT_READY');if(m.mode==='race')need(ready(run,role==='app'?'widget':'app'),'PEER_NOT_READY');need(!fm.fileExists(p(run,'begin-'+role)),'ALREADY_ATTEMPTED');const before=observe(run);write(p(run,'begin-'+role),{run,role,attempt:s.attempt,t:clock(),before});const start=clock();let returned='RETURNED';try{fm.copy(p(run,'stage-'+role+'-'+s.attempt),p(run,'slot'))}catch{returned='THREW'}const end=clock();const after=observe(run);const result={run,role,attempt:s.attempt,digest:s.digest,start,end,returned,before,after};if(!omitEnd)write(p(run,'end-'+role),result);return result}
 function audit(run){const m=manifest(run),slot=observe(run);const get=n=>{const x=read(p(run,n));return x.state==='VALID'?x.body:null};const a=get('end-app'),w=get('end-widget'),ab=get('begin-app'),wb=get('begin-widget'),ar=ready(run,'app'),wr=ready(run,'widget');const names=fm.listContents(fm.joinPath(base,run)),duplicate=['app','widget'].some(role=>names.filter(n=>n.startsWith('stage-'+role+'-')).length>1);let status='INCOMPLETE';if(duplicate)status='AMBIGUOUS_ACTOR';else if(slot.state==='INVALID'||[a,w].some(x=>x&&[x.before,x.after].some(y=>y.state==='INVALID')))status='TORN_OR_INVALID';else if(m.mode==='race'&&a&&w){const winners=[a,w].filter(x=>x.returned==='RETURNED');const stable=slot.state==='VALID'&&[a,w].every(x=>x.after.state==='VALID'&&x.after.digest===slot.digest)&&winners.length===1&&winners[0].digest===slot.digest;const overlap=Math.max(a.start,w.start)<Math.min(a.end,w.end);status=!stable?'EXCLUSIVITY_VIOLATION':overlap&&a.before.state==='MISSING'&&w.before.state==='MISSING'?'OVERLAP_OBSERVED':'SERIAL_OR_UNRESOLVED';}else if(m.mode==='before'&&ar&&!ab&&slot.state==='MISSING')status='STAGED_NOT_PUBLISHED';else if(m.mode==='after'&&a&&a.returned==='RETURNED'&&slot.state==='VALID'&&a.digest===slot.digest)status='PUBLISHED_READBACK';else if(m.mode==='after'&&ab&&!a&&ar&&slot.state==='VALID'&&slot.digest===ar.digest)status='PUBLICATION_OBSERVED_NO_RECEIPT';else if((ab||wb)&&!a&&!w)status='INTERRUPTED_OR_PENDING';return {run,kind,mode:m.mode,status,slot,app:a,widget:w,beginApp:ab,beginWidget:wb,readyApp:ar,readyWidget:wr}}
 return {prepare,stage,ready,publish,observe,audit};
}
module.exports={makeRace,NS};

},"./native-batch":(module,exports,require)=>{
'use strict';
const {makeRace}=require('./native-race');
// Isolated batch; immutable records, never touches finance or the fixed Loader.
const NS='SAM-L11-native-batch-v2', KINDS=['documents','library'], SIZES=[1024,65536], TOKEN=/^[a-f0-9]{32}$/;
function makeBatch({fm,hash,nonce,clock=Date.now,wait}){
 const base=fm.joinPath(fm.documentsDirectory(),NS), path=(...x)=>x.reduce((a,b)=>fm.joinPath(a,b)), p=(id,n)=>path(base,id,n);
 const race=k=>makeRace({fm,hash,kind:k,clock}); const need=(v,m)=>{if(!v)throw Error(m)};
 const ensure=d=>{if(!fm.fileExists(d))fm.createDirectory(d,false);need(fm.isDirectory(d),'DIRECTORY')};
 function read(f){if(!fm.fileExists(f))return null;need(!fm.isDirectory(f)&&fm.fileSize(f)<=32768,'RECORD_SIZE');const x=JSON.parse(fm.readString(f));need(typeof x.body==='string'&&hash(x.body)===x.digest,'RECORD_HASH');return JSON.parse(x.body)}
 function write(f,v){need(!fm.fileExists(f),'RECORD_EXISTS');const body=JSON.stringify(v),raw=JSON.stringify({body,digest:hash(body)});need(raw.length<32768,'RECORD_SIZE');fm.writeString(f,raw);need(JSON.stringify(read(f))===body,'RECORD_READBACK')}
 function manifest(id){need(TOKEN.test(id),'BATCH_ID');const m=read(p(id,'manifest'));need(m&&m.id===id&&m.schema==='sam-native-batch/v2'&&Number.isFinite(m.created)&&m.expires===m.created+90000&&Array.isArray(m.cases)&&m.cases.length===10,'BATCH_MANIFEST');const expected=KINDS.flatMap(kind=>[['serial',1024],['before',65536],['after',65536],...SIZES.map(s=>['race',s])].map(([mode,size])=>({kind,mode,size})));need(m.cases.every((c,i)=>TOKEN.test(c.run)&&c.kind===expected[i].kind&&c.mode===expected[i].mode&&c.size===expected[i].size)&&new Set(m.cases.map(c=>c.run)).size===10,'BATCH_CASES');return m}
 function ids(){if(!fm.fileExists(base))return [];const names=fm.listContents(base).filter(n=>TOKEN.test(n));need(names.length<=64,'BATCH_LIMIT');return names.filter(id=>fm.fileExists(p(id,'manifest')))}
 function active(){const now=clock();return ids().map(manifest).filter(m=>now>=m.created&&now<m.expires&&!fm.fileExists(p(m.id,'app-done'))&&!fm.fileExists(p(m.id,'widget-done'))&&!fm.fileExists(p(m.id,'widget-ready')))}
 function create(){ensure(base);need(fm.listContents(base).filter(n=>TOKEN.test(n)).length<64,'BATCH_LIMIT');need(!ids().map(manifest).some(m=>clock()<m.expires&&(!fm.fileExists(p(m.id,'app-done'))||(fm.fileExists(p(m.id,'widget-ready'))&&!fm.fileExists(p(m.id,'widget-done'))))),'BATCH_ACTIVE');const id=nonce();need(TOKEN.test(id)&&!fm.fileExists(path(base,id)),'BATCH_ID');ensure(path(base,id));const cases=[];
  for(const kind of KINDS){const r=race(kind);for(const [mode,size] of [['serial',1024],['before',65536],['after',65536],...SIZES.map(s=>['race',s])]){const run=nonce(),c={kind,mode,size,run};r.prepare(run,mode==='serial'?'race':mode,size);r.stage(run,'app',nonce());if(mode==='serial'){r.stage(run,'widget',nonce());r.publish(run,'app');r.publish(run,'widget')}if(mode==='after')r.publish(run,'app',{omitEnd:true});cases.push(c)}}
  const created=clock(),m={schema:'sam-native-batch/v2',id,created,expires:created+90000,cases};write(p(id,'manifest'),m);write(p(id,'app-ready'),{id,role:'app',t:clock(),attempt:nonce()});return m;
 }
 function roleReady(id,role){const x=read(p(id,role+'-ready'));if(x)need(x.id===id&&x.role===role&&TOKEN.test(x.attempt)&&Number.isFinite(x.t),'ROLE_READY');return x}
 async function participate(id,role){const m=manifest(id);need(['app','widget'].includes(role),'ROLE');if(clock()>=m.expires)return 'EXPIRED';if(fm.fileExists(p(id,role+'-done')))return 'ALREADY_DONE';const rounds=m.cases.filter(c=>c.mode==='race');if(role==='widget'){if(roleReady(id,'widget'))return 'ALREADY_STAGED';for(const c of rounds){const r=race(c.kind);if(r.ready(c.run,'widget'))return 'PARTIAL_WIDGET_STAGE';r.stage(c.run,'widget',nonce())}write(p(id,'widget-ready'),{id,role,t:clock(),attempt:nonce()})}
  let own=roleReady(id,role);need(own,'ROLE_NOT_READY');const peer=role==='app'?'widget':'app',until=Math.min(m.expires,clock()+(role==='app'?85000:4500));let other;while(clock()<until){other=roleReady(id,peer);if(other)break;await wait(100)}const results=[];
  if(other){const start=Math.max(own.t,other.t)+1200;for(let i=0;i<rounds.length;i++){const c=rounds[i],target=start+i*800;while(clock()<target&&clock()<m.expires)await wait(Math.min(100,target-clock()));if(clock()>=m.expires||clock()>target+600){results.push({run:c.run,status:'MISSED_WINDOW'});continue}try{race(c.kind).publish(c.run,role);results.push({run:c.run,status:'ATTEMPTED'})}catch(e){results.push({run:c.run,status:'ERROR',error:String(e.message||e).slice(0,100)})}}}
  const status=other?'ATTEMPTS_COMPLETE':'PEER_TIMEOUT';write(p(id,role+'-done'),{id,role,t:clock(),status,results});return status;
 }
 function summary(id){const m=manifest(id),cases=m.cases.map(c=>{try{const a=race(c.kind).audit(c.run);const actual=a.status;let verdict='NOT_PROVEN';if(['TORN_OR_INVALID','EXCLUSIVITY_VIOLATION','AMBIGUOUS_ACTOR'].includes(actual))verdict='FAIL';else if(c.mode==='serial'&&actual==='SERIAL_OR_UNRESOLVED'&&a.slot.role==='app')verdict='PASS';else if(c.mode==='before'&&actual==='STAGED_NOT_PUBLISHED'||c.mode==='after'&&actual==='PUBLICATION_OBSERVED_NO_RECEIPT')verdict='STOP_POINT_OBSERVED';else if(c.mode==='race'&&actual==='OVERLAP_OBSERVED')verdict='PASS';const small=x=>x?{returned:x.returned,start:x.start,end:x.end,digest:x.digest,before:x.before,after:x.after}:null;return {...c,verdict,actual,slot:a.slot,app:small(a.app),widget:small(a.widget),beginApp:a.beginApp,beginWidget:a.beginWidget,readyApp:a.readyApp,readyWidget:a.readyWidget}}catch(e){return {...c,verdict:'FAIL',actual:'AUDIT_ERROR',error:String(e.message||e).slice(0,100)}}});return {schema:m.schema,id,created:m.created,expires:m.expires,readAt:clock(),appReady:roleReady(id,'app'),widgetReady:roleReady(id,'widget'),appDone:read(p(id,'app-done')),widgetDone:read(p(id,'widget-done')),counts:cases.reduce((a,c)=>(a[c.verdict]=(a[c.verdict]||0)+1,a),{}),cases}}
 return {create,active,ids,manifest,participate,summary};
}
module.exports={makeBatch,NS};

},"./native-batch-entry":(module,exports,require)=>{
'use strict';
const {makeBatch}=require('./native-batch');
async function main({FileManager,Data,UUID,config,args,Alert,ListWidget,Script,Pasteboard,Timer,hash}){
 const nonce=()=>UUID.string().replace(/-/g,'').toLowerCase();const b=makeBatch({fm:FileManager.local(),hash:s=>hash(Data.fromString(s).getBytes()),nonce,wait:ms=>new Promise(resolve=>Timer.schedule(ms,false,resolve))});
 const pick=async(title,message,actions)=>{const a=new Alert();a.title=title;a.message=message;for(const x of actions)a.addAction(x);a.addCancelAction('取消');return a.presentAlert()};
 const report=async x=>{const a=new Alert();a.title='SAM 整批驗收結果';a.message=JSON.stringify(x,null,2);a.addAction('複製完整結果');a.addCancelAction('關閉');if(await a.presentAlert()===0)Pasteboard.copyString(JSON.stringify(x,null,2))};
 if(config.runsInWidget){const w=new ListWidget();w.addText('SAM 整批驗收 v2');try{if(args?.widgetParameter!=='r6')throw Error('保留 Widget 參數 r6');const active=b.active();if(active.length>1)throw Error('AMBIGUOUS_BATCH');if(!active.length){w.addText('無待參與批次')}else{w.addText(await b.participate(active[0].id,'widget'));w.addText(active[0].id.slice(0,8))}}catch(e){w.addText(String(e.message||e).slice(0,100))}Script.setWidget(w);return}
 const i=await pick('SAM 原生整批驗收','10個場景，隔離合成資料。開始後回到桌面觸發 Widget，再返回 SAM；讀回結果前可強制結束 Scriptable 再開啟。',['開始整批驗收','讀回完整結果']);if(i<0)return;
 if(i===0){const m=b.create();await b.participate(m.id,'app');await report({instruction:'本輪提交前／後停止點已建立；強制結束 Scriptable 再重新開啟 SAM，選讀回完整結果。未真正強制結束則僅算重新讀回。',...b.summary(m.id)});return}
 const ids=b.ids().map(id=>b.manifest(id)).sort((a,z)=>z.created-a.created);if(!ids.length){await report({status:'NO_BATCH'});return}const k=ids.length===1?0:await pick('選擇批次','最近建立的批次在前',ids.map(m=>new Date(m.created).toISOString()+' '+m.id.slice(0,8)));if(k>=0)await report(b.summary(ids[k].id));
}
module.exports={main};

}};
const cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}
await require("./native-batch-entry").main({FileManager,Data,UUID,config,args,Alert,ListWidget,Script,Pasteboard,Timer,hash:require("./sha256").sha256});
