'use strict';
// Test-only fixed entry. No mutable head, no finance or native transaction dependency.
const ROOT='https://s10459020.github.io/SAM/test/', NS='SAM-test-module-v1', LIMIT=64, MAX=1048576;
function makeLoader({fm,hash,encode,decode,compile,nonce,seed}){
 const base=fm.joinPath(fm.libraryDirectory(),NS), path=(d,n)=>fm.joinPath(d,n);
 const fail=m=>{throw Error(m)};
 function identity(m){if(!m||m.schema!=='sam-test-module/v1'||m.scope!=='synthetic-test-only'||m.abi!=='sam-test-loader/v1'||!Number.isSafeInteger(m.version)||m.version<1||!(/^[a-f0-9]{40}$/).test(m.sourceCommit)||!(/^[a-f0-9]{64}$/).test(m.sha256)||!Number.isSafeInteger(m.bytes)||m.bytes<1||m.bytes>MAX)fail('MODULE_IDENTITY');return m}
 function validate(m,code){identity(m);if(typeof code!=='string')fail('CODE');const b=encode(code);if(b.length!==m.bytes||hash(b)!==m.sha256)fail('MODULE_HASH');const run=compile(code);if(typeof run!=='function')fail('COMPILE');return {m,code,run}}
 const built=validate(seed.m,seed.code);
 function scan(){const list=[built],invalid=[];if(fm.fileExists(base)){const names=fm.listContents(base).filter(n=>/^install-[a-f0-9]{32}$/.test(n));if(names.length>LIMIT)fail('STORE_LIMIT');for(const n of names){try{const d=path(base,n),mp=path(d,'manifest.json'),cp=path(d,'module.js');if(!fm.fileExists(mp)||!fm.fileExists(cp)||fm.fileSize(mp)>4096||fm.fileSize(cp)>MAX)fail('PARTIAL');list.push(validate(JSON.parse(fm.readString(mp)),fm.readString(cp)))}catch(e){invalid.push({id:n,reason:String(e.message||e).slice(0,100)})}}}
 const groups=new Map();for(const x of list){if(x.m.version<4)continue;const g=groups.get(x.m.version)||new Map();g.set(JSON.stringify([x.m.sha256,x.m.sourceCommit,x.m.bytes]),x);groups.set(x.m.version,g)}
 const conflicts=[],valid=[];for(const [v,g] of groups){if(g.size!==1)conflicts.push(v);else valid.push([...g.values()][0])}valid.sort((a,b)=>b.m.version-a.m.version);return {valid,invalid,conflicts,highest:Math.max(...groups.keys())}}
 async function update(fetchBytes,confirm){const initial=scan();if(initial.conflicts.length)fail('VERSION_CONFLICT');const mb=await fetchBytes(ROOT+'module-manifest.json');if(!mb||mb.length>4096)fail('MANIFEST_SIZE');const m=identity(JSON.parse(decode(mb)));if(m.version<initial.highest)fail('REMOTE_DOWNGRADE');if(m.version===initial.highest){const x=initial.valid[0];if(x.m.sha256!==m.sha256||x.m.sourceCommit!==m.sourceCommit||x.m.bytes!==m.bytes)fail('SAME_VERSION_DRIFT');return {status:'CURRENT',version:m.version}}
 const b=await fetchBytes(ROOT+'module.js');if(!b||b.length!==m.bytes||hash(b)!==m.sha256)fail('DOWNLOAD_HASH');const candidate=validate(m,decode(b));if(!await confirm(m))return {status:'CANCELLED'};
 const now=scan();if(now.conflicts.length||now.highest>=m.version)fail('SUPERSEDED');if(!fm.fileExists(base))fm.createDirectory(base,false);if(fm.listContents(base).filter(n=>/^install-[a-f0-9]{32}$/.test(n)).length>=LIMIT)fail('STORE_LIMIT');const id=nonce();if(!/^[a-f0-9]{32}$/.test(id))fail('NONCE');const d=path(base,'install-'+id);if(fm.fileExists(d))fail('ATTEMPT_EXISTS');fm.createDirectory(d,false);
 fm.writeString(path(d,'module.js'),candidate.code);validate(m,fm.readString(path(d,'module.js')));
 // Only a fully revalidated pair is selectable. Never overwrite/delete an existing version.
 fm.writeString(path(d,'manifest.json'),JSON.stringify(m));const after=scan();if(after.conflicts.length||after.valid[0]?.m.sha256!==m.sha256||after.valid[0]?.m.version!==m.version)fail('PUBLICATION_UNRESOLVED');return {status:'INSTALLED',version:m.version}}
 return {scan,update,built};
}
// Compile in the fixed entry with the original SAM module identity; no module script self-overwrite.
const HOST=['module','WebView','Timer','Request','Data','FileManager','UUID','importModule','config','Script','ListWidget','Pasteboard','Alert','Safari','args','samUpdate'];
function compileModule(code){const fn=new Function(...HOST,'return (async()=>{\n'+code+'\n})();');return env=>fn(...HOST.map(k=>env[k]))}
async function launch(env,hash,seed){const {FileManager,Data,UUID,config,args,Request,Alert,ListWidget,Script}=env;const fm=FileManager.local();
 const encode=s=>Data.fromString(s).getBytes(),decode=b=>Data.fromBytes(Array.from(b)).toRawString();
 const loader=makeLoader({fm,hash,encode,decode,compile:compileModule,nonce:()=>UUID.string().replace(/-/g,'').toLowerCase(),seed});
 async function ask(title,message,actions){const a=new Alert();a.title=title;a.message=message;for(const x of actions)a.addAction(x);a.addCancelAction('取消');return a.presentAlert()}
 async function fetchBytes(url){const r=new Request(url);r.timeoutInterval=20;r.headers={'Cache-Control':'no-cache'};r.onRedirect=()=>null;const d=await r.load();if(!d||r.response?.statusCode!==200||r.response.url!==url)throw Error('HTTP_OR_REDIRECT');return d.getBytes()}
 const runSelected=x=>x.run({...env,samUpdate:async confirm=>loader.update(fetchBytes,confirm),args:args&&['update','recovery'].includes(args.queryParameters?.action)?{...args,queryParameters:{...args.queryParameters,action:undefined}}:args});
 const selected=loader.scan();const current=selected.valid[0]||loader.built;const action=args?.queryParameters?.action;
 if(config.runsInWidget){if(selected.conflicts.length){const w=new ListWidget();w.addText('SAM Test 版本衝突');Script.setWidget(w);return}return runSelected(current)}
 if(config.runsInApp!==true)throw Error('APP_REQUIRED');if(action!==undefined&&!['update','recovery'].includes(action))throw Error('UNKNOWN_ACTION');
 // Normal launch is never a version chooser. Recovery is an explicit action.
 if(action===undefined){if(selected.conflicts.length)throw Error('VERSION_CONFLICT');if(selected.invalid.length)throw Error('INVALID_INSTALL_USE_RECOVERY');return runSelected(current)}
 const choice=action==='update'?1:await ask('SAM 故障恢復','目前模組 v'+current.m.version+'；無效 '+selected.invalid.length+'；衝突 '+selected.conflicts.length,['開啟目前版本（本次）','檢查更新','開啟前一有效版本（本次）','開啟內建恢復版（本次）']);
 if(choice===0){if(selected.conflicts.length)throw Error('VERSION_CONFLICT');return runSelected(current)}
 if(choice===2){if(selected.valid.length<2){await ask('SAM','沒有前一有效版本',['完成']);return}return runSelected(selected.valid[1])}
 if(choice===3)return runSelected(loader.built);
 if(choice===1){const x=await loader.update(fetchBytes,async m=>await ask('SAM Test 更新','v'+m.version+' / '+m.sourceCommit.slice(0,12)+'；下載及完整性已驗證',['安裝並開啟'])===0);if(x.status==='INSTALLED'){const s=loader.scan();if(s.conflicts.length||s.valid[0].m.version!==x.version)throw Error('PUBLICATION_UNRESOLVED');return runSelected(s.valid[0])}if(x.status==='CURRENT'){const latest=loader.scan();if(latest.conflicts.length||latest.invalid.length)throw Error('INVALID_INSTALL_USE_RECOVERY');return runSelected(latest.valid[0])}return}
}
module.exports={makeLoader,compileModule,launch,ROOT};
