// Scriptable Reset v3.0.2 — independent, manual filesystem reset.
'use strict';
const VERSION='3.0.2';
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
 if(p===self){selfFound=true;continue}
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
// Noncanonical names enter migration only, never the destructive reset.
const CANONICAL='Scriptable Reset.js';
function migrate(F,filename){
 const self=path(filename),parent=self.slice(0,self.lastIndexOf('/')),roots=[],seen=new Set();
 for(const get of [()=>F.local(),()=>F.iCloud()]){
  const fm=get(),root=path(fm.documentsDirectory());need(fm.fileExists(root)&&fm.isDirectory(root),'無法核對儲存位置，未更名。');
  if(!seen.has(root)){seen.add(root);roots.push({fm,root})}
 }
 const matches=roots.filter(x=>x.root===parent&&x.fm.fileExists(self)&&!x.fm.isDirectory(self));need(matches.length===1,'無法確認目前腳本位置，未更名。');
 const {fm,root}=matches[0],dest=fm.joinPath(root,CANONICAL);need(dest===root+'/'+CANONICAL&&self!==dest,'NAME_BOUNDARY');
 for(const r of roots)need(!r.fm.listContents(r.root).some(n=>n.toLowerCase()===CANONICAL.toLowerCase()),'已存在 Scriptable Reset，未覆寫；請使用新版。');
 const original=Array.from(fm.read(self).getBytes()),same=p=>{const b=Array.from(fm.read(p).getBytes());return b.length===original.length&&b.every((v,i)=>v===original[i])};
 need(original.length>0&&!fm.fileExists(dest),'NAME_EXISTS');fm.copy(self,dest);
 need(fm.fileExists(dest)&&!fm.isDirectory(dest)&&same(dest),'新版核對失敗；保留舊檔。');
 need(fm.fileExists(self)&&same(self),'舊檔已變動；保留兩份。');
 fm.remove(self);need(!fm.fileExists(self)&&fm.fileExists(dest)&&same(dest),'更名結果未確認；請核對腳本清單。');
 return {status:'RENAMED'}
}
async function renameFlow(F,filename,Alert){
 const a=new Alert();a.title='Scriptable Reset';a.message='將目前腳本更名為 Scriptable Reset。這次不清除其他資料。';a.addAction('更名');a.addCancelAction('取消');if(await a.presentAlert()!==0)return {status:'CANCELLED'};
 const r=migrate(F,filename);const b=new Alert();b.title='更名完成';b.message='請回到 Scriptable，開啟 Scriptable Reset。';b.addAction('完成');await b.presentAlert();return r
}

async function main({FileManager,module,config,Alert,Pasteboard,Safari}){
 need(config.runsInApp===true&&!config.runsInWidget,'請在 Scriptable 內執行');
 if(path(module.filename).split('/').pop()!==CANONICAL)return renameFlow(FileManager,module.filename,Alert);
 const plan=scan(FileManager,module.filename);
 const a=new Alert();a.title='Scriptable Reset';a.message='永久刪除 Scriptable 本機及 iCloud 的所有可清除程式與資料（'+plan.targets.length+' 個檔案／目錄）。其他專案也會被刪除，iCloud 刪除可能同步至其他裝置。先停止其他執行、備份需要的資料。只保留目前這個 Reset。'+(plan.errors.length?'\n部分範圍無法檢查：'+plan.errors.length+' 項。':'');
 if(!plan.selfFound){a.message='無法確認 Reset 位置，已停止。'+ '\n'+plan.errors.join('\n');a.addAction('關閉');await a.presentAlert();return {status:'STOPPED'}}
 a.addDestructiveAction('全部清除');a.addCancelAction('取消');if(await a.presentAlert()!==0)return {status:'CANCELLED'};
 const r=execute(FileManager,module.filename,plan),b=new Alert();b.title=r.status==='CLEAN_FILES'?'清除完成':r.status==='STOPPED_CHANGED'?'範圍變動，未清除':'清除未完整';
 b.message='已清除 '+r.removed.length+' 項\n剩餘 '+r.remaining.length+' 項'+(r.failed.length||r.errors.length?'\n失敗／無法檢查 '+(r.failed.length+r.errors.length)+' 項':'')+'\n保留 Reset；不包含 Keychain 或系統設定。';
 if(r.status==='CLEAN_FILES'){Safari.open('https://s10459020.github.io/SAM/?reset=3.0.2');return r}b.addAction('完成');b.addAction('複製詳細結果');if(await b.presentAlert()===1)Pasteboard.copyString(JSON.stringify(r,null,2));return r
}
try{await main({FileManager,module,config,Alert,Pasteboard,Safari})}catch(e){const a=new Alert();a.title='Reset 停止';a.message=String(e.message||e);a.addAction('關閉');await a.presentAlert()}finally{Script.complete()}
