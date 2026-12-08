from pathlib import Path
import hashlib
root=Path(__file__).resolve().parents[1]
s=(root/'reference'/'reset-core.js').read_text()
assert hashlib.sha256(s.encode()).hexdigest()=='4a4460971e2b1a98ca7cb4570254d5f590b9db18fb56cc37623ccd4bd6b1873b'
# Preserve roots(), exact stage predicates, name checks and report shape from Reset.
a=s.index('function scan('); b=s.index('function signature(',a)
s=s[:a]+'''const WEBSITE='https://s10459020.github.io/SAM/';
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
''' + s[b:]
s=s.replace('errors:s.errors.slice().sort()','errors:s.errors.slice().sort(),preserved:s.preserved.slice().sort()')
s=s.replace('includeScripts','mode').replace('review:now.review,errors:now.errors','review:now.review,errors:now.errors,preserved:now.preserved').replace('review:after.review,errors:after.errors','review:after.review,errors:after.errors,preserved:after.preserved')
# Stop remaining deletions if a target changes or removal fails; do not falsely label clean.
s=s.replace("failed.push(t.label+': '+String(e.message||e))}}const after", "failed.push(t.label+': '+String(e.message||e));break}}const after")
s=s.replace("'保留／需人工核對 '+r.review.length", "'按模式保留 '+r.preserved.length+' 項',...r.preserved,'保留／需人工核對 '+r.review.length")
s=s.replace('範圍：已知 SAM 測試檔案；未清除 Keychain、WebView/IndexedDB 或系統快取。','範圍：僅明確允許的 SAM 檔案；不清除 Keychain、WebView/IndexedDB 或整個 iOS 沙盒。')
a=s.index('async function main(')
s=s[:a]+'''async function main({FileManager,module,config,Alert,Pasteboard,Safari}){
 if(config.runsInApp!==true||config.runsInWidget===true)throw Error('APP_ONLY');
 const ask=async(title,message,actions)=>{const a=new Alert();a.title=title;a.message=message;for(const t of actions)a.addAction(t);a.addCancelAction('取消');return a.presentAlert()};
 const open=()=>Safari.open(WEBSITE);
 const choice=await ask('SAM Bootstrap '+VERSION,'獨立恢復入口。開啟官網不清理、不安裝。清理前請結束其他 SAM／MoneyWidget 執行並暫停相關 Widget；不保證原生排他。iCloud 刪除可能同步其他裝置。',['開啟 SAM 官網','清理並重新安裝 SAM（保留 Apps 與資料）','完整重設（指定腳本與隔離測試資料）']);
 if(choice===0){await open();return {status:'OPEN_ONLY'}}
 if(choice!==1&&choice!==2)return {status:'CANCELLED'};
 const mode=choice===1?'reinstall':'full';
 const plan=scan(FileManager,module.filename,mode);
 const preview=['將刪除：',...plan.targets.map(t=>t.label),'按模式保留：',...plan.preserved,'未知／保留：',...plan.review,'無法檢查：',...plan.errors].join('\\n');
 if(await ask('清理預覽',preview,['確認範圍'])!==0)return {status:'CANCELLED'};
 const word=mode==='full'?'RESET':'REINSTALL';const c=new Alert();c.title='確認永久刪除';
 c.message=(mode==='full'?'完整重設包含明列合成測試目錄、App 腳本及其程式部署紀錄（含程式備份），確認其中沒有真實帳本、已備份所需資料。':'只清理 SAM.js、明列暫存及 SAM 的程式部署紀錄（含程式備份）。若需保留舊程式備份，請取消並先備份。保留 Apps、其部署紀錄及所有資料目錄。')+' iCloud 刪除會同步；確認其他執行已退出。輸入 '+word+' 才執行。';
 c.addTextField(word,'');c.addDestructiveAction('執行清理');c.addCancelAction('取消');
 if(await c.presentAlert()!==0||c.textFieldValue(0)!==word)return {status:'CANCELLED'};
 const r=execute(FileManager,module.filename,mode,plan),msg=report(r);
 if(r.status==='CLEAN_KNOWN_SCOPE'){
  await ask('指定範圍清理完成',msg,['前往官網']);
  // A successful explicitly requested reset goes directly to the official site.
  await open();
 }else{
  const next=await ask('清理未完全確認',msg,['複製結果','僅開官網（不代表清理成功）']);
  if(next===0)Pasteboard.copyString(msg);if(next===1)await open();
 }
 return r;
}
'''
# Ensure successful cleanup doesn't require yet another approval; notification is informational.
s=s.replace("await ask('指定範圍清理完成',msg,['前往官網']);\n  // A successful explicitly requested reset goes directly to the official site.\n  await open();", "await open();")
(root/'src'/'bootstrap-core.cjs').write_text(s+'module.exports={scan,execute,signature,report,main,WEBSITE,VERSION};\n')
(root/'out'/'SAM-Bootstrap.js').write_text('// SAM Bootstrap v1.0.0 | independent Scriptable recovery entry\n'+s+'await main({FileManager,module,config,Alert,Pasteboard,Safari});\nScript.complete();\n')
