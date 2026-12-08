'use strict';
// Standalone, manually invoked maintenance only. Never imported by SAM or MoneyWidget.
const DIRS=new Set(['SAM-L11-shared-probe-v1','SAM-L11-native-race-v1','SAM-L11-native-batch-v2','SAM-test-module-v1','SAM-L11-product-synthetic-v3']);
const SCRIPTS=new Set(['SAM.js','MoneyWidget.js','MoneyWidget-Test.js','SAM-acceptance.js']);
const STAGE=/^\.sam-entry-[a-f0-9]{32}\.tmp$/;
const LOAD=/^SAM-L11-load-[A-Za-z0-9-]{1,100}\.js$/;
const related=n=>/^(?:\.?SAM(?:[-_.]|$)|MoneyWidget(?:[-_.]|$)|sam[-_])/i.test(n);
const validName=n=>typeof n==='string'&&n.length>0&&n!=='.'&&n!=='..'&&!/[\/\\\x00-\x1f]/.test(n);
function roots(FileManager){const out=[],errors=[],seen=new Set();function add(fm,method,label){try{const dir=fm[method]();if(typeof dir!=='string'||!dir||dir==='/'||!fm.fileExists(dir)||!fm.isDirectory(dir))throw Error('ROOT_UNAVAILABLE');if(!seen.has(dir)){seen.add(dir);out.push({fm,dir,label})}}catch(e){errors.push(label+': '+String(e.message||e))}}try{const fm=FileManager.local();for(const [m,l] of [['documentsDirectory','本機 Documents'],['libraryDirectory','本機 Library'],['temporaryDirectory','本機 Temporary'],['cacheDirectory','本機 Cache']])add(fm,m,l)}catch(e){errors.push('本機: '+String(e.message||e))}try{add(FileManager.iCloud(),'documentsDirectory','iCloud Documents')}catch(e){errors.push('iCloud: '+String(e.message||e))}return {out,errors}}
const WEBSITE='https://s10459020.github.io/SAM/';
const VERSION='1.0.1';
const FULL_SCRIPTS=new Set([...SCRIPTS,'SAM-R4-Check.js']);
const CORE_FILES=new Set(['SAM.js.stage','SAM.js.backup','SAM.js.receipt','SAM.js.intent']);
const APP_FILES=new Set(['MoneyWidget.js.stage','MoneyWidget.js.backup','MoneyWidget.js.receipt','MoneyWidget.js.intent','MoneyWidget-Test.js.stage','MoneyWidget-Test.js.backup','MoneyWidget-Test.js.receipt','MoneyWidget-Test.js.intent']);
const R4_FILES=new Set(['SAM-R4-Check.js.stage','SAM-R4-Check.js.backup','SAM-R4-Check.js.intent','SAM-R4-Check.js.receipt','.sam-r4-install.tmp']);
function scan(FileManager,self,mode){
 if(!['reinstall','full'].includes(mode))throw Error('MODE');
 const {out,errors}=roots(FileManager),targets=[],review=[],preserved=[];
 for(const r of out){try{for(const n of r.fm.listContents(r.dir).sort()){
  if(!validName(n))continue;
  const p=r.fm.joinPath(r.dir,n),label=r.label+' / '+n;
  if(p===self||['SAM Reset.js','SAM Bootstrap.js','SAM-Bootstrap.js','SAM-Reset.js'].includes(n)){preserved.push(label);continue}
  if(!r.fm.fileExists(p)){if(related(n))errors.push(label+': LISTED_BUT_UNAVAILABLE');continue}
  const isDir=r.fm.isDirectory(p),doc=r.label.endsWith('Documents');let kind=null;
  if(!isDir&&doc&&STAGE.test(n))kind='entry-stage';
  else if(!isDir&&r.label==='本機 Temporary'&&LOAD.test(n))kind='load-stage';
  else if(!isDir&&doc&&n==='SAM.js')kind='sam-entry';
  else if(!isDir&&doc&&CORE_FILES.has(n))kind='sam-deployment-record';
  else if(mode==='full'&&!isDir&&doc&&APP_FILES.has(n))kind='app-deployment-record';
  else if(mode==='full'&&isDir&&DIRS.has(n))kind='approved-test-directory';
  else if(mode==='full'&&!isDir&&doc&&(FULL_SCRIPTS.has(n)||R4_FILES.has(n)))kind='approved-test-script';
  if(kind)targets.push({r,n,p,isDir,kind,label});
  else if(mode==='reinstall'&&(DIRS.has(n)&&isDir||doc&&!isDir&&(FULL_SCRIPTS.has(n)||R4_FILES.has(n)||APP_FILES.has(n))))preserved.push(label);
  else if(related(n))review.push(label);
 }}catch(e){errors.push(r.label+': '+String(e.message||e))}}
 return {targets,review,errors,preserved};
}
function signature(s){return JSON.stringify({targets:s.targets.map(t=>[t.p,t.isDir,t.kind]).sort(),review:s.review.slice().sort(),errors:s.errors.slice().sort(),preserved:s.preserved.slice().sort()})}
function execute(FileManager,self,mode,approved){const now=scan(FileManager,self,mode);if(signature(now)!==signature(approved))return {status:'CHANGED_REVIEW_AGAIN',removed:[],failed:[],remaining:now.targets.map(t=>t.label),review:now.review,errors:now.errors,preserved:now.preserved};const removed=[],failed=[];for(const t of now.targets){try{if(!t.r.fm.fileExists(t.p)){removed.push(t.label+'（已不存在）');continue}if(t.r.fm.isDirectory(t.p)!==t.isDir)throw Error('TYPE_CHANGED');t.r.fm.remove(t.p);if(t.r.fm.fileExists(t.p))throw Error('REMOVE_NOT_CONFIRMED');removed.push(t.label)}catch(e){failed.push(t.label+': '+String(e.message||e));break}}const after=scan(FileManager,self,mode);return {status:failed.length||after.targets.length||after.errors.length||after.review.length?'PARTIAL_OR_REVIEW_REQUIRED':'CLEAN_KNOWN_SCOPE',removed,failed,remaining:after.targets.map(t=>t.label),review:after.review,errors:after.errors,preserved:after.preserved}}
function report(r){return ['狀態：'+r.status,'已移除 '+r.removed.length+' 項',...r.removed,'失敗 '+r.failed.length+' 項',...r.failed,'尚待清理 '+r.remaining.length+' 項',...r.remaining,'按模式保留 '+r.preserved.length+' 項',...r.preserved,'保留／需人工核對 '+r.review.length+' 項',...r.review,'無法檢查 '+r.errors.length+' 項',...r.errors,'範圍：僅明確允許的 SAM 檔案；不清除 Keychain、WebView/IndexedDB 或整個 iOS 沙盒。'].join('\n')}
async function main({FileManager,module,config,Alert,Pasteboard,Safari}){
 if(config.runsInApp!==true||config.runsInWidget===true)throw Error('APP_ONLY');
 const ask=async(title,message,actions)=>{const a=new Alert();a.title=title;a.message=message;for(const t of actions)a.addAction(t);a.addCancelAction('取消');return a.presentAlert()};
 const open=()=>Safari.open(WEBSITE);
 const choice=await ask('SAM Bootstrap '+VERSION,'獨立恢復入口。開啟官網不清理、不安裝。清理前請結束其他 SAM／MoneyWidget 執行並暫停相關 Widget；不保證原生排他。iCloud 刪除可能同步其他裝置。',['開啟 SAM 官網','清理並重新安裝 SAM（保留 Apps 與資料）','完整重設（指定腳本與隔離測試資料）']);
 if(choice===0){await open();return {status:'OPEN_ONLY'}}
 if(choice!==1&&choice!==2)return {status:'CANCELLED'};
 const mode=choice===1?'reinstall':'full';
 const plan=scan(FileManager,module.filename,mode);
 const preview=['將刪除：',...plan.targets.map(t=>t.label),'按模式保留：',...plan.preserved,'未知／保留：',...plan.review,'無法檢查：',...plan.errors].join('\n');
 if(await ask('清理預覽',preview,['確認範圍'])!==0)return {status:'CANCELLED'};
 const word=mode==='full'?'RESET':'REINSTALL';const c=new Alert();c.title='確認永久刪除';
 c.message=(mode==='full'?'完整重設包含明列合成測試目錄、App 腳本及其程式部署紀錄（含程式備份），確認其中沒有真實帳本、已備份所需資料。':'只清理 SAM.js、明列暫存及 SAM 的程式部署紀錄（含程式備份）。若需保留舊程式備份，請取消並先備份。保留 Apps、其部署紀錄及所有資料目錄。')+' iCloud 刪除會同步；確認其他執行已退出。輸入 '+word+' 才執行。';
 c.addTextField(word,'');c.addDestructiveAction('執行清理');c.addCancelAction('取消');
 if(await c.presentAlert()!==0||c.textFieldValue(0)!==word)return {status:'CANCELLED'};
 const r=execute(FileManager,module.filename,mode,plan),msg=report(r);
 if(r.status==='CLEAN_KNOWN_SCOPE'){
  await open();
 }else{
  const next=await ask('清理未完全確認',msg,['複製結果','僅開官網（不代表清理成功）']);
  if(next===0)Pasteboard.copyString(msg);if(next===1)await open();
 }
 return r;
}
module.exports={scan,execute,signature,report,main,WEBSITE,VERSION};
