'use strict';
const {validateCatalog,cmp,eq}=require('./source'),{runtime}=require('./runtime');
const need=(v,m)=>{if(!v)throw Error(m)};
const debug=Object.freeze({id:'debug',name:'Debug',file:'Debug.js',repo:'s10459020/SAM',repoId:1483096369,contract:'scriptable-script/v1',channels:['test']});
const ORIGIN='https://sam-minimal-ui.invalid/';
const HTML=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline'"><style>
:root{color-scheme:light dark;--bg:#f5f5f7;--fg:#171717;--muted:#77777c;--line:#dedee3;--soft:#e5e5ea;--blue:#0066cc;--warn:#a33b29;--tile:#222}
@media(prefers-color-scheme:dark){:root{--bg:#171719;--fg:#f5f5f7;--muted:#aaaab0;--line:#38383c;--soft:#303034;--blue:#8cc4ff;--warn:#ffaaaa;--tile:#333}}
*{box-sizing:border-box}body{margin:0 auto;padding:24px 20px;max-width:580px;background:var(--bg);color:var(--fg);font:16px -apple-system,system-ui,sans-serif}header,.row,.tools{display:flex;align-items:center;gap:12px}header{padding-bottom:18px;border-bottom:1px solid var(--line)}h1{font-size:28px;margin:0;letter-spacing:-.6px}.info{flex:1;min-width:0;overflow-wrap:anywhere}strong,small{display:block}small{color:var(--muted);font-size:13px;margin-top:3px}.row{padding:16px 0;border-bottom:1px solid var(--line)}.tile{display:grid;place-items:center;width:44px;height:44px;flex:none;border-radius:11px;background:var(--tile);color:white}.tile.debug{background:var(--soft);color:var(--fg)}svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}button{border:0;border-radius:20px;min-height:44px;padding:0 14px;background:var(--soft);color:var(--blue);font:600 15px -apple-system,system-ui,sans-serif;white-space:nowrap}button.toggle{width:44px;padding:0;display:grid;place-items:center;color:var(--muted);border-radius:10px}button.toggle.on{color:var(--blue)}button:disabled{opacity:.5}.check{display:grid;place-items:center;width:44px;height:44px;color:var(--muted)}#note{font-size:13px;color:var(--warn);white-space:pre-wrap;overflow-wrap:anywhere}#note:empty{display:none}</style><body><header><div class="info"><h1>SAM</h1><small id="version"></small></div><div class="tools" id="tools"></div></header><main id="rows"></main><p id="note" role="status"></p><script>
let event='',stamp='';const $=id=>document.getElementById(id);const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const paths={wallet:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 10h-6a2 2 0 0 0 0 4h6"/>',bug:'<rect x="7" y="7" width="10" height="14" rx="5"/><path d="M9 7 7 4m8 3 2-3M3 10h4m10 0h4M3 15h4m10 0h4M5 21l3-3m11 3-3-3M12 10v7"/>',app:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12h8m-4-4v8"/>',check:'<path d="m5 12 4 4 10-10"/>'};
function icon(n,k){n.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[k]+'</svg>';return n}
function button(key,label,cls){const b=el('button',label,cls);b.setAttribute('aria-label',label);b.onclick=()=>{if(!event){event=stamp+':'+key;for(const x of document.querySelectorAll('button'))x.disabled=true}};return b}
function operation(row){if(row.action)return button('deploy-'+row.id,row.action);if(row.current){const n=icon(el('span',undefined,'check'),'check');n.setAttribute('aria-label','已是最新版本');return n}return el('span')}
window.render=f=>{event='';stamp=f.id;$('version').textContent=f.version;$('note').textContent=f.note||'';const top=$('tools'),rows=$('rows');top.replaceChildren();rows.replaceChildren();if(f.sam?.action)top.append(operation(f.sam));if(f.debugAllowed){const b=icon(button('debug-toggle',f.showDebug?'隱藏測試工具':'顯示測試工具','toggle'+(f.showDebug?' on':'')),'bug');b.setAttribute('aria-pressed',String(f.showDebug));top.append(b)}for(const item of f.rows){const row=el('section',undefined,'row'),tile=icon(el('div',undefined,'tile'+(item.id==='debug'?' debug':'')),item.id==='debug'?'bug':item.id==='moneywidget'?'wallet':'app'),info=el('div',undefined,'info');info.append(el('strong',item.name),el('small',item.status));row.append(tile,info,operation(item));rows.append(row)}if(f.busy)for(const x of document.querySelectorAll('button'))x.disabled=true;return 'RENDERED:'+stamp};window.take=()=>{const e=event;event='';return e};</script></body></html>`;
function gui(e){
 let w,live=true,seq=0,presentation;
 const sleep=ms=>new Promise(r=>e.Timer.schedule(ms,false,r));
 const bounded=async fn=>{let timer;try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=e.Timer.schedule(5000,false,()=>reject(Error('UI_TIMEOUT')))})])}finally{timer?.invalidate()}};
 const open=()=>live;
 async function start(){w=new e.WebView();w.shouldAllowRequest=x=>{const u=typeof x==='string'?x:x?.url;return u===ORIGIN||u===ORIGIN.slice(0,-1)||u==='about:blank'};await bounded(()=>w.loadHTML(HTML,ORIGIN));presentation=Promise.resolve(w.present(false)).then(()=>{live=false},()=>{live=false});await sleep(150)}
 async function frame(data){if(!live)return null;const id=String(++seq),f={...data,id};const r=await bounded(()=>w.evaluateJavaScript('window.render('+JSON.stringify(f).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+')',false));if(!live)return null;need(r==='RENDERED:'+id,'UI_RENDER_WITNESS');return id}
 async function choose(id,keys){while(live&&id){const v=await bounded(()=>w.evaluateJavaScript('window.take()',false));if(!live)return null;need(typeof v==='string','UI_EVENT_TYPE');if(v){const [stamp,key,...extra]=v.split(':');if(stamp===id&&!extra.length&&keys.includes(key))return key}await sleep(150)}return null}
 return {start,open,frame,choose};
}
async function manage(e,identity,makeRuntime=runtime,makeGui=gui){
 need(e.config?.runsInApp&&!e.config?.runsInWidget,'MANAGER_APP_ONLY');
 const ch=identity.channel,{dep,remote,guard}=makeRuntime(e,ch),f=e.FileManager.local(),cache=f.joinPath(f.libraryDirectory(),'SAM-catalog-R5-'+ch+'.json'),ui=makeGui(e);
 let apps=[],warning='',showDebug=false,debugQueried=false,debugWarning='';const targets=new Map();
 try{if(f.fileExists(cache))apps=validateCatalog(JSON.parse(f.readString(cache)),ch)}catch{}
 try{apps=await remote.catalog();try{f.writeString(cache,JSON.stringify({schema:'sam-catalog/v1',apps}))}catch{};await Promise.all(apps.map(async a=>{try{const t=await remote.latest(a);if(t)targets.set(a.id,t);else warning='部分來源無相容版本'}catch{warning='部分更新資訊無法取得'}}))}catch{warning='無法檢查更新'}
 const debugAllowed=ch==='test'&&!apps.some(a=>a.id==='debug'||a.file.toLowerCase()==='debug.js');
 await ui.start();
 for(;ui.open();){
 const actions=new Map(),rows=[];let sam=null;const visible=showDebug&&debugAllowed?[...apps,debug]:apps;
 for(const a of visible){let s;try{s=dep.status(a)}catch(err){const row={id:a.id,name:a.name,status:String(err.message)};if(a.id==='sam')sam=row;else rows.push(row);continue}
 const t=s.state==='pending'?s.target:targets.get(a.id);
 const can=t&&(s.state==='absent'||s.state==='pending'&&s.recoverable||s.state==='known'&&cmp(t.version,s.version)>0);
 const row={id:a.id,name:a.name,status:s.state==='known'?s.version+(can?' → '+t.version:''):s.state==='absent'?(t?t.version:'未安裝'):s.state==='pending'?'部署待恢復':'未知程式 · 不覆蓋',current:!!(s.state==='known'&&t&&cmp(t.version,s.version)===0)};
 if(can){row.action=s.state==='pending'?'恢復':s.state==='absent'?'安裝':'更新';actions.set('deploy-'+a.id,{a,s,t})}
 if(a.id==='sam')sam=row;else rows.push(row);
 }
 if(debugAllowed)actions.set('debug-toggle',null);
 const data={version:identity.version,sam,rows,debugAllowed,showDebug,note:[warning,showDebug?debugWarning:'',sam&&!sam.action&&!sam.current?sam.status:''].filter(Boolean).join('\n')};
 const id=await ui.frame(data),key=await ui.choose(id,[...actions.keys()]);if(!key||!ui.open())return;
 if(key==='debug-toggle'){showDebug=!showDebug;if(showDebug&&!debugQueried){debugQueried=true;try{const t=await remote.latest(debug);if(t)targets.set(debug.id,t);else debugWarning='Debug：無相容版本'}catch{debugWarning='Debug：無法檢查更新'}}continue}
 const {a,s,t}=actions.get(key);
 try{
 const repair=s.state==='pending'&&s.repairable;
 if(repair){const alert=new e.Alert();alert.title='恢復 '+a.name;alert.message='請先停止其他執行。以原發布版本恢復目前未確認的程式檔；保留原程式備份及帳本資料。';alert.addAction('確認恢復');alert.addCancelAction('取消');if(await alert.presentAlert()!==0)continue}
 if(!ui.open())return;
 await ui.frame({...data,busy:true,note:'正在'+(s.state==='absent'?'安裝':'更新')+' '+a.name+'…'});
 if(!ui.open())return;
 const bytes=await remote.fetch(a,t);if(!ui.open())return;guard();dep.deploy(a,t,bytes,{confirmed:true,expectedSnapshot:s.snapshot,...(repair?{repairObserved:s.observed}:{})});
 const done=dep.status(a);need(done.state==='known'&&eq(done.target,t),'DEPLOY_READBACK');
 if(a.id==='sam'){if(ui.open())await ui.frame({...data,version:t.version,sam:null,debugAllowed:false,rows:[],note:'',busy:true});e.Safari.open('scriptable:///run/SAM');return}
 }catch(err){warning='操作停止：'+String(err.message||err)}
 }
}
module.exports={manage,gui,HTML};
