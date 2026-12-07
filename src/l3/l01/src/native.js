'use strict';
const {createLoader}=require('./loader');
const {sha256Hex}=require('./hash');
const {must,finalOK}=require('./source');

// Local-only progress: phase evidence, not fabricated byte percentages.
// WebView.present resolves on dismissal. The user closes it before the next native UI.
const labels={SOURCE:'核對版本與來源',MANIFEST:'下載並驗證版本清單',DOWNLOAD:'下載 SAM 程式',HASH:'驗證程式大小與 SHA-256',COMMIT:'寫入、健康檢查及確認版本'};
const stages=Object.keys(labels);
function progressHTML(){return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline'"><style>:root{color-scheme:light dark;background:#f4f5f7;color:#18202b}body{font:17px -apple-system,system-ui,sans-serif;margin:24px}li{padding:9px 0}progress{width:100%;height:12px}small{opacity:.8}@media(prefers-color-scheme:dark){:root{background:#171a20;color:#f4f5f7}}</style></head><body><h1>SAM 安裝／更新</h1><progress id="bar" aria-label="處理中"></progress><p id="status" role="status">準備核對來源…</p><ol id="steps"></ol><small>顯示實際階段，不代表下載百分比。提交前關閉可停止；提交中請勿關閉或清鎖。</small><script>const labels=${JSON.stringify(labels)},keys=Object.keys(labels),statusEl=document.getElementById('status'),steps=document.getElementById('steps'),bar=document.getElementById('bar');window.stage=(key,message)=>{const n=keys.indexOf(key);statusEl.textContent=message||labels[key];steps.replaceChildren();for(let i=0;i<keys.length;i++){const li=document.createElement('li');li.textContent=(key==='DONE'||i<n?'✓ ':i===n?'▶ ':'○ ')+labels[keys[i]];steps.append(li)}if(key==='DONE'){bar.max=keys.length;bar.value=keys.length}else if(key==='ERROR'){bar.hidden=true}else{bar.removeAttribute('value')}return true};</script></body></html>`}
function bounded(p,work){let stop;return Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{stop=p.schedule(4000,()=>reject(Error('UI_TIMEOUT')))})]).finally(()=>stop?.())}
async function withProgress(p,work){const w=new WebView();let closed=false,presentError=null,done;const check=()=>{if(presentError)throw presentError;must(!closed,'INSTALL_CANCELLED')};
 await bounded(p,()=>w.loadHTML(progressHTML()));must(await bounded(p,()=>w.evaluateJavaScript("typeof window.stage==='function'",false))===true,'PROGRESS_PAGE_NOT_READY');
 done=Promise.resolve(w.present(false)).then(()=>{closed=true},e=>{presentError=e;closed=true});
 const show=async(key,message)=>{check();const ok=await bounded(p,()=>w.evaluateJavaScript('window.stage('+JSON.stringify(key)+','+JSON.stringify(message||'')+')',false));check();must(ok===true,'PROGRESS_RENDER')};
 let result;
 try{result=await work(show,check)}catch(e){if(!closed){try{await show('ERROR',String(e.message)+'；未確認新版本。請關閉此頁。')}catch(ui){console.error(String(ui))}await done}if(e.message==='INSTALL_CANCELLED')return {status:'CANCELLED'};throw e}
 // Adoption has already been confirmed. A late dismiss/render failure cannot undo it.
 if(!closed){try{await show('DONE','SAM '+result.version+' 已確認安裝。請關閉此頁繼續。')}catch(e){console.error('PROGRESS_AFTER_COMMIT '+String(e))}await done}return result
}

function native(entry){const fm=FileManager.local(),cloud=FileManager.iCloud(),matches=[[fm,'local'],[cloud,'icloud']].filter(([f])=>entry===f.joinPath(f.documentsDirectory(),'SAM.js'));must(matches.length===1,'ENTRY_UNKNOWN');const [ef,storage]=matches[0];must(ef.fileExists(entry),'ENTRY_MISSING');const fingerprint=sha256Hex(Array.from(ef.read(entry).getBytes()));
 const p={documents:fm.documentsDirectory(),entry:{path:entry,storage},entryValid:()=>ef.fileExists(entry)&&sha256Hex(Array.from(ef.read(entry).getBytes()))===fingerprint,
 join:(a,b)=>fm.joinPath(a,b),exists:x=>fm.fileExists(x),isDir:x=>fm.isDirectory(x),list:x=>fm.listContents(x),mkdir:x=>fm.createDirectory(x,false),read:x=>Array.from(fm.read(x).getBytes()),readText:x=>fm.readString(x),write:(x,b)=>fm.write(x,Data.fromBytes(b)),writeText:(x,s)=>fm.writeString(x,s),copy:(a,b)=>fm.copy(a,b),remove:x=>fm.remove(x),encode:s=>Array.from(Data.fromString(s).getBytes()),decode:b=>Data.fromBytes(b).toRawString('UTF-8'),load:x=>importModule(x),nonce:()=>UUID.string().replace(/-/g,'').toLowerCase(),schedule:(ms,fn)=>{const t=Timer.schedule(ms,false,fn);return ()=>t.invalidate()},
 request:async(u,accept)=>{const r=new Request(u);r.headers={'Accept':accept,'User-Agent':'SAM-L3-loader'};r.allowInsecureRequest=false;r.timeoutInterval=4;r.onRedirect=v=>finalOK(u,v.url,accept)?v:null;const d=await r.load();return {status:r.response.statusCode,url:r.response.url,bytes:Array.from(d.getBytes())}},
 withProgress:work=>withProgress(p,work),approve:async(t,old)=>{const a=new Alert();a.title=old?'SAM 更新':'SAM 初次安裝';a.message=`${t.channel}\n${old||'未安裝'} → ${t.version}\n${t.repository}\nCommit ${t.buildCommit}\nRelease ${t.releaseId} / Asset ${t.asset.id}\nSHA-256 ${t.asset.sha256}`;a.addAction('確認');a.addCancelAction('取消');return await a.presentAlert()===0}};return p
}
async function main(entry){const a=new Alert();a.title='SAM';a.message='選擇版本通道。正式通道優先；檢查來源最多等待四秒。若測試版曾黑畫面，可直接檢查測試 SAM 更新。';a.addAction('正式');a.addAction('測試');a.addAction('檢查測試 SAM 更新');a.addCancelAction('離開');const i=await a.presentAlert();if(i<0)return;const p=native(entry),ch=i===0?'official':'test',r=await createLoader(p,ch).launch({updateOnly:i===2});if(r.status==='EXIT')return;const b=new Alert();b.title='SAM '+r.status;b.message=r.status==='UPDATED'?'已確認新版 '+r.version+'，請重新開啟 SAM。':r.status==='NO_RELEASE'?'此通道尚無相容的 SAM 發行版本。':'未修改已確認版本。';b.addAction('OK');await b.presentAlert()}
module.exports={native,main,withProgress,progressHTML};
