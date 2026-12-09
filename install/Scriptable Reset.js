// Scriptable Reset v4.0.0 — independent, manual filesystem reset.
'use strict';
const VERSION='4.0.0';
const need=(v,m)=>{if(!v)throw Error(m)};
const validName=n=>typeof n==='string'&&n.length>0&&n!=='.'&&n!=='..'&&!/[\/\\\x00-\x1f]/.test(n);
const path=p=>{need(typeof p==='string'&&p.startsWith('/')&&p!=='/'&&!/[\\\x00-\x1f]/.test(p),'INVALID_PATH');const v=p.replace(/\/+$/,'');need(v&&v.slice(1).split('/').every(validName),'INVALID_PATH');return v};
const inside=(p,r)=>p===r||p.startsWith(r+'/');
function scan(FileManager,filename){
 const self=path(filename),roots=[],errors=[],targets=[],seen=new Set();
 function add(fm,method,label){try{const p=path(fm[method]());need(fm.fileExists(p)&&fm.isDirectory(p),'無法存取');if(!roots.some(r=>r.p===p))roots.push({fm,p,label})}catch(e){errors.push(label+'：'+String(e.message||e))}}
 try{const fm=FileManager.local();for(const [m,l] of [['documentsDirectory','本機程式'],['libraryDirectory','本機資料'],['temporaryDirectory','暫存'],['cacheDirectory','快取']])add(fm,m,l)}catch(e){errors.push('本機：'+String(e.message||e))}
 try{add(FileManager.iCloud(),'documentsDirectory','iCloud 程式與資料')}catch(e){errors.push('iCloud：'+String(e.message||e))}
 const selfRoot=roots.find(r=>inside(self,r.p)&&self!==r.p);
 let selfFound=false;
 if(!selfRoot)errors.push('無法確認目前執行的 Reset 位置');
 function walk(r,dir){let names;try{names=r.fm.listContents(dir);need(Array.isArray(names),'LIST');}catch(e){errors.push(r.label+' / '+dir+'：'+String(e.message||e));return}
 for(const n of names.slice().sort()){if(!validName(n)){errors.push(r.label+'：無效檔名');continue}
 let p;try{p=path(r.fm.joinPath(dir,n));need(p===dir+'/'+n,'PATH_BOUNDARY')}catch(e){errors.push(r.label+'：'+String(e.message||e));continue}
 if(p===self){try{need(r.fm.fileExists(p)&&!r.fm.isDirectory(p),'SELF_NOT_FILE');selfFound=true}catch(e){errors.push(r.label+'：'+String(e.message||e))}continue}
 if(roots.some(x=>x.p===p))continue;
 if(self.startsWith(p+'/')||roots.some(x=>x.p.startsWith(p+'/'))){walk(r,p);continue}
 if(seen.has(p))continue;seen.add(p);targets.push({fm:r.fm,p,parent:dir,n,label:r.label+' / '+p.slice(r.p.length+1)})
 }}
 for(const r of roots)walk(r,r.p);
 if(!selfFound)errors.push('找不到目前執行的 Reset；不執行刪除');
 return {roots,targets,errors,self,selfFound}
}
const signature=s=>JSON.stringify({roots:s.roots.map(r=>r.p).sort(),targets:s.targets.map(t=>t.p).sort(),errors:s.errors.slice().sort(),self:s.self,selfFound:s.selfFound});
function execute(FileManager,filename,approved){
 const now=scan(FileManager,filename),removed=[],failed=[];
 const result=(status,a)=>({version:VERSION,status,removed,failed,remaining:a.targets.map(t=>t.label),errors:a.errors,retained:'目前執行的 Reset',notInspected:['Keychain','系統設定及未開放的應用程式資料']});
 if(!now.selfFound||signature(now)!==signature(approved))return result('STOPPED_CHANGED',now);
 for(const t of now.targets){try{need(t.p!==now.self&&!inside(now.self,t.p)&&!now.roots.some(r=>inside(r.p,t.p)),'PROTECTED');need(now.roots.some(r=>inside(t.p,r.p)&&t.p!==r.p),'BOUNDARY');if(t.fm.listContents(t.parent).includes(t.n))t.fm.remove(t.p);need(!t.fm.listContents(t.parent).includes(t.n),'仍存在');removed.push(t.label)}catch(e){failed.push(t.label+'：'+String(e.message||e))}}
 const after=scan(FileManager,filename);return result(failed.length||after.targets.length||after.errors.length?'PARTIAL':'CLEAN_FILES',after)
}

function selfRecord(F,filename){
 const self=path(filename),name=self.slice(self.lastIndexOf('/')+1),matches=[],seen=new Set();
 need(name.endsWith('.js'),'SELF_FILENAME');
 for(const get of [()=>F.local(),()=>F.iCloud()]){try{const fm=get(),root=path(fm.documentsDirectory());if(seen.has(root))continue;seen.add(root);if(fm.joinPath(root,name)===self&&fm.fileExists(self)&&!fm.isDirectory(self))matches.push({fm,self})}catch(e){}}
 need(matches.length===1,'請先儲存新腳本（不需更名），再執行。');
 const rec=matches[0],bytes=Array.from(rec.fm.read(self).getBytes());need(bytes.length>0,'SELF_READ');
 return {...rec,bytes}
}
function sameSelf(r){try{if(!r.fm.fileExists(r.self)||r.fm.isDirectory(r.self))return false;const b=Array.from(r.fm.read(r.self).getBytes());return b.length===r.bytes.length&&b.every((x,i)=>x===r.bytes[i])}catch(e){return false}}
async function main({FileManager,module,config,Alert,Pasteboard,Safari,args}){
 need(config.runsInApp===true&&!config.runsInWidget,'請在 Scriptable 內執行');
 need(!args?.queryParameters?.action,'不支援網頁指令；請直接執行一次性 Reset。');
 const rec=selfRecord(FileManager,module.filename),plan=scan(FileManager,module.filename);
 const a=new Alert();a.title='Scriptable Reset';a.message='永久清除 Scriptable 本機及 iCloud 的所有可存取程式與資料（'+plan.targets.length+' 個檔案／目錄），包括目前腳本。其他專案也會被刪除，iCloud 刪除可能同步其他裝置。請先備份並停止其他執行。'+(plan.errors.length?'\n部分範圍無法檢查：'+plan.errors.length+' 項。':'');
 if(!plan.selfFound){a.message='無法確認目前腳本位置，已停止。';a.addAction('關閉');await a.presentAlert();return {status:'STOPPED'}}
 a.addDestructiveAction('全部清除');a.addCancelAction('取消');if(await a.presentAlert()!==0)return {status:'CANCELLED'};
 need(sameSelf(rec),'目前腳本已變動，未執行清除。');
 const r=execute(FileManager,module.filename,plan);
 if(r.status==='CLEAN_FILES'){try{need(sameSelf(rec),'SELF_CHANGED');const after=scan(FileManager,module.filename);need(after.selfFound&&!after.errors.length&&!after.targets.length,'NEW_REMAINDER');rec.fm.remove(rec.self);need(!rec.fm.fileExists(rec.self),'SELF_REMOVE_UNCONFIRMED');r.retained=null;r.removed.push('目前一次性腳本');}catch(e){r.status='PARTIAL';r.failed.push('清除自身：'+String(e.message||e))}}
 if(r.status==='CLEAN_FILES'){try{Safari.open('https://s10459020.github.io/SAM/?reset=4.0.0')}catch(e){const b=new Alert();b.title='清除完成';b.message='未能開啟安裝首頁，請手動開啟官網。';b.addAction('完成');await b.presentAlert()}return r}
 const b=new Alert();b.title='清除未完整';b.message='已清除 '+r.removed.length+' 項，尚未完成全部清除。若一次性腳本仍存在，可重新執行。';b.addAction('完成');b.addAction('複製詳細結果');if(await b.presentAlert()===1)Pasteboard.copyString(JSON.stringify(r,null,2));return r
}
try{await main({FileManager,module,config,Alert,Pasteboard,Safari,args})}catch(e){const a=new Alert();a.title='Reset 停止';a.message=String(e.message||e);a.addAction('關閉');await a.presentAlert()}finally{Script.complete()}
