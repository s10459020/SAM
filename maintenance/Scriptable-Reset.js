// Scriptable Reset v3.0.3 — independent, manual filesystem reset.
'use strict';
const VERSION='3.0.3';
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

const installHash=(()=>{const module={exports:{}};
'use strict';
// SHA-256 over exact byte arrays, no Node dependency.
const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const R=(x,n)=>(x>>>n)|(x<<(32-n));
function sha256(bytes){const a=Array.from(bytes);if(a.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('BYTES');const len=a.length*8;a.push(128);while(a.length%64!==56)a.push(0);const hi=Math.floor(len/4294967296),lo=len>>>0;for(const word of [hi,lo])for(let s=24;s>=0;s-=8)a.push((word>>>s)&255);const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Int32Array(64);for(let j=0;j<a.length;j+=64){for(let i=0;i<16;i++){const k=j+i*4;w[i]=a[k]<<24|a[k+1]<<16|a[k+2]<<8|a[k+3]}for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(R(x,7)^R(x,18)^(x>>>3))+w[i-7]+(R(y,17)^R(y,19)^(y>>>10)))|0}let [A,B,C,D,E,F,G,H]=h;for(let i=0;i<64;i++){const t1=(H+(R(E,6)^R(E,11)^R(E,25))+((E&F)^(~E&G))+K[i]+w[i])|0,t2=((R(A,2)^R(A,13)^R(A,22))+((A&B)^(A&C)^(B&C)))|0;H=G;G=F;F=E;E=(D+t1)|0;D=C;C=B;B=A;A=(t1+t2)|0}for(const [i,x] of [A,B,C,D,E,F,G,H].entries())h[i]=(h[i]+x)|0}return h.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('')}
module.exports={sha256};

return module.exports.sha256})();
// The browser may request ONLY this fixed installation action; never a reset.
const INSTALL={version:'1.0.3',url:'https://github.com/s10459020/SAM/releases/download/installer-component-test-v1.0.3/Installer.js',bytes:25249,sha256:'e329e293bdcdad6c6038c7b815d70751a8c74e20a362b559b361e869b9924bde'};
function installerRoots(F,filename){
 const self=path(filename),parent=self.slice(0,self.lastIndexOf('/')),out=[],seen=new Set();
 for(const get of [()=>F.local(),()=>F.iCloud()]){const fm=get(),root=path(fm.documentsDirectory());need(fm.fileExists(root)&&fm.isDirectory(root),'無法核對本機與 iCloud 安裝位置');if(!seen.has(root)){seen.add(root);out.push({fm,root})}}
 const own=out.filter(r=>r.root===parent&&r.fm.fileExists(self)&&!r.fm.isDirectory(self));need(own.length===1&&self.endsWith('/'+CANONICAL),'請先完成 Reset 名稱遷移');
 for(const r of out)need(!r.fm.listContents(r.root).some(n=>/^sam\.js(?:$|[.])/i.test(n)||n.toLowerCase()==='sam-install-pending.tmp'),'SAM 已存在或有安裝殘留，未覆寫');
 return own[0]
}
async function installSAM(e){
 installerRoots(e.FileManager,e.module.filename);
 const a=new e.Alert();a.title='安裝 SAM';a.message='安裝已驗證的 Test Installer '+INSTALL.version+'。不清除任何其他檔案。';a.addAction('安裝');a.addCancelAction('取消');if(await a.presentAlert()!==0)return {status:'CANCELLED'};
 const request=new e.Request(INSTALL.url);request.timeoutInterval=30;const data=await request.load(),b=Array.from(data.getBytes());need(request.response?.statusCode===200&&b.length===INSTALL.bytes&&installHash(b)===INSTALL.sha256,'Installer 下載或完整性驗證失敗');
 const {fm,root}=installerRoots(e.FileManager,e.module.filename),dest=fm.joinPath(root,'SAM.js'),stage=fm.joinPath(root,'SAM-install-pending.tmp');need(dest===root+'/SAM.js'&&stage===root+'/SAM-install-pending.tmp'&&!fm.fileExists(dest)&&!fm.fileExists(stage),'安裝路徑衝突');
 const verified=p=>{const bytes=Array.from(fm.read(p).getBytes());return bytes.length===INSTALL.bytes&&installHash(bytes)===INSTALL.sha256};
 fm.write(stage,data);need(verified(stage),'暫存原件核對失敗');
 // Recheck both Documents roots before committing; no overwrite of an existing SAM.
 for(const get of [()=>e.FileManager.local(),()=>e.FileManager.iCloud()]){const other=get(),r=path(other.documentsDirectory());need(!other.listContents(r).some(n=>/^sam\.js(?:$|[.])/i.test(n)),'SAM 已出現，停止安裝')}
 need(!fm.fileExists(dest)&&verified(stage),'安裝目標已變動');fm.move(stage,dest);need(!fm.fileExists(stage)&&fm.fileExists(dest)&&verified(dest),'安裝讀回失敗');
 e.Safari.open('scriptable:///run/SAM');return {status:'INSTALLER_READY'}
}

async function main({FileManager,module,config,Alert,Pasteboard,Safari,Request,args}){
 need(config.runsInApp===true&&!config.runsInWidget,'請在 Scriptable 內執行');
 const action=args?.queryParameters?.action;
 if(action!==undefined){need(action==='install-sam','不支援的操作');return installSAM({FileManager,module,Alert,Safari,Request})}
 if(path(module.filename).split('/').pop()!==CANONICAL)return renameFlow(FileManager,module.filename,Alert);
 const plan=scan(FileManager,module.filename);
 const a=new Alert();a.title='Scriptable Reset';a.message='永久刪除 Scriptable 本機及 iCloud 的所有可清除程式與資料（'+plan.targets.length+' 個檔案／目錄）。其他專案也會被刪除，iCloud 刪除可能同步至其他裝置。先停止其他執行、備份需要的資料。只保留目前這個 Reset。'+(plan.errors.length?'\n部分範圍無法檢查：'+plan.errors.length+' 項。':'');
 if(!plan.selfFound){a.message='無法確認 Reset 位置，已停止。'+ '\n'+plan.errors.join('\n');a.addAction('關閉');await a.presentAlert();return {status:'STOPPED'}}
 a.addDestructiveAction('全部清除');a.addCancelAction('取消');if(await a.presentAlert()!==0)return {status:'CANCELLED'};
 const r=execute(FileManager,module.filename,plan),b=new Alert();b.title=r.status==='CLEAN_FILES'?'清除完成':r.status==='STOPPED_CHANGED'?'範圍變動，未清除':'清除未完整';
 b.message='已清除 '+r.removed.length+' 項\n剩餘 '+r.remaining.length+' 項'+(r.failed.length||r.errors.length?'\n失敗／無法檢查 '+(r.failed.length+r.errors.length)+' 項':'')+'\n保留 Reset；不包含 Keychain 或系統設定。';
 if(r.status==='CLEAN_FILES'){Safari.open('https://s10459020.github.io/SAM/?reset=3.0.3');return r}b.addAction('完成');b.addAction('複製詳細結果');if(await b.presentAlert()===1)Pasteboard.copyString(JSON.stringify(r,null,2));return r
}
try{await main({FileManager,module,config,Alert,Pasteboard,Safari,Request,args})}catch(e){const a=new Alert();a.title='Reset 停止';a.message=String(e.message||e);a.addAction('關閉');await a.presentAlert()}finally{Script.complete()}
