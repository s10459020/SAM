'use strict';
// Exact known paths only. Never read MoneyWidget data payloads, write legacy
// files, clear locks, migrate unknown schema, or return personal file paths.
function legacyInventory({fm,entry,storage,hash,encode}){
 const report={scope:'legacy metadata and program verification only',manager:null,app:null,lockPresent:false,eligibleForDataMigration:false};
 const root=fm.documentsDirectory(),j=(...p)=>p.reduce((a,b)=>fm.joinPath(a,b),root),exists=p=>fm.fileExists(p);
 const need=(v,m)=>{if(!v)throw Error(m)},canon=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canon).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
 const read=(p,max)=>{need(exists(p)&&!fm.isDirectory(p)&&fm.fileSize(p)<=max,'LEGACY_FILE_SIZE');const d=fm.read(p);need(d,'LEGACY_READ');return d.getBytes()};
 const json=p=>{need(exists(p)&&!fm.isDirectory(p)&&fm.fileSize(p)<=65536,'LEGACY_METADATA_SIZE');const s=fm.readString(p);need(typeof s==='string'&&s.length<=65536,'LEGACY_METADATA');return JSON.parse(s)};
 const version=v=>typeof v==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v);
 const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const verify=(t,p)=>{need(t?.channel==='test'&&version(t.version)&&digest(t.asset?.sha256)&&Number.isSafeInteger(t.asset.bytes)&&t.asset.bytes>0&&t.asset.bytes<=1048576,'LEGACY_TARGET');const b=read(p,1048576);need(b.length===t.asset.bytes&&hash(b)===t.asset.sha256,'LEGACY_HASH');return {version:t.version,sha256:t.asset.sha256}};
 try{
  const names=fm.listContents(root);report.lockPresent=names.some(n=>/^SAM-(L3-loader-v[12]-lock|R2-lock-)/.test(n));
  const dir=j('SAM-L3-loader-v2','test'),marker=fm.joinPath(dir,'current.json');
  if(exists(marker)){
   need(fm.fileSize(marker)<=65536,'LEGACY_MARKER_SIZE');const raw=fm.readString(marker),m=JSON.parse(raw),{checksum,...body}=m;
   need(m.schema==='sam-loader-confirmed/v2'&&m.owner?.path===entry&&m.owner?.storage===storage&&m.owner?.channel==='test'&&Number.isSafeInteger(m.epoch)&&m.epoch>0&&raw===canon(m)&&hash(encode(canon(body)))===checksum,'LEGACY_MARKER');
   const record=r=>{need(typeof r?.program==='string'&&/^manager-[0-9]+\.[0-9]+\.[0-9]+-[a-f0-9]{64}-[a-f0-9]{32}\.js$/.test(r.program),'LEGACY_PROGRAM_NAME');return verify(r.target,fm.joinPath(dir,r.program))};
   report.manager={confirmed:record(m.confirmed),pending:m.pending?record(m.pending):null,cleanupPresent:!!m.cleanup,markerHash:hash(encode(raw))};
  }else report.manager={status:exists(dir)?'UNKNOWN':'ABSENT'};
  const slot=j('SAM-R2','test','apps','moneywidget'),meta=fm.joinPath(slot,'installed.json'),data=fm.joinPath(slot,'data');
  if(exists(slot)){const o=json(fm.joinPath(slot,'owner.json')),r=json(j('SAM-R2','l3-owner.json'));need(canon(o)===canon({schema:'sam-r2-owner/v1',channel:'test',appId:'moneywidget'})&&canon(r)===canon({schema:'sam-l3-app-root/v1'}),'LEGACY_APP_OWNER');const pending=exists(fm.joinPath(slot,'pending.json'));report.app={installed:exists(meta)?verify(json(meta),fm.joinPath(slot,'program.js')):null,dataDirectoryPresent:exists(data)&&fm.isDirectory(data),pending};}
  else report.app={status:'ABSENT'};
  report.status=report.lockPresent||report.manager?.pending||report.manager?.status==='UNKNOWN'||report.app?.pending?'RETAIN_LEGACY_UNCERTAIN':'READ_ONLY_PREFLIGHT';
 }catch(e){report.status='RETAIN_LEGACY_UNCERTAIN';report.error=String(e.message||e).replace(/[^A-Z0-9_]/g,'').slice(0,80)||'LEGACY_READ_FAILED'}
 return report;
}
module.exports={legacyInventory};
