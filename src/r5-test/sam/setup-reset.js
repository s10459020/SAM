'use strict';
const VERSION='1.0.0';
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
 if(!selfRoot)errors.push('無法確認目前執行的 Setup 位置');
 function walk(r,dir){let names;try{names=r.fm.listContents(dir);need(Array.isArray(names),'LIST');}catch(e){errors.push(r.label+' / '+dir+'：'+String(e.message||e));return}
 for(const n of names.slice().sort()){if(!validName(n)){errors.push(r.label+'：無效檔名');continue}
 let p;try{p=path(r.fm.joinPath(dir,n));need(p===dir+'/'+n,'PATH_BOUNDARY')}catch(e){errors.push(r.label+'：'+String(e.message||e));continue}
 if(p===self){try{need(r.fm.fileExists(p)&&!r.fm.isDirectory(p),'SELF_NOT_FILE');selfFound=true}catch(e){errors.push(r.label+'：'+String(e.message||e))}continue}
 if(roots.some(x=>x.p===p))continue;
 if(self.startsWith(p+'/')||roots.some(x=>x.p.startsWith(p+'/'))){walk(r,p);continue}
 if(seen.has(p))continue;seen.add(p);targets.push({fm:r.fm,p,parent:dir,n,label:r.label+' / '+p.slice(r.p.length+1)})
 }}
 for(const r of roots)walk(r,r.p);
 if(!selfFound)errors.push('找不到目前執行的 Setup；不執行刪除');
 return {roots,targets,errors,self,selfFound}
}
const signature=s=>JSON.stringify({roots:s.roots.map(r=>r.p).sort(),targets:s.targets.map(t=>t.p).sort(),errors:s.errors.slice().sort(),self:s.self,selfFound:s.selfFound});
function execute(FileManager,filename,approved){
 const now=scan(FileManager,filename),removed=[],failed=[];
 const result=(status,a)=>({version:VERSION,status,removed,failed,remaining:a.targets.map(t=>t.label),errors:a.errors,retained:'目前執行的 Setup',notInspected:['Keychain','系統設定及未開放的應用程式資料']});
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

module.exports={scan,execute,selfRecord,sameSelf,signature};
