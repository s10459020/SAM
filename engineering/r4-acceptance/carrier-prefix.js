// Temporary R4 acceptance transport. No normal runtime or financial changes.
if(args?.queryParameters?.r4==='install'){
  const hashModule={exports:{}};((module)=>{
/* HASH_IMPLEMENTATION */
  })(hashModule);const hash=hashModule.exports.sha256;
  const FILE='SAM-R4-Check.js',expected='/* PROBE_DIGEST */',code=/* PROBE_LITERAL */;
  const need=(x,m)=>{if(!x)throw Error(m)};
  async function notice(message){const a=new Alert();a.title='R4 隔離驗收';a.message=message;a.addAction('完成');await a.presentAlert()}
  try{
    need(config.runsInApp===true&&!config.runsInWidget,'APP_REQUIRED');
    const roots=[FileManager.local(),FileManager.iCloud()].map(f=>({f,dir:f.documentsDirectory()}));
    const selected=roots.filter(r=>r.f.joinPath(r.dir,'SAM.js')===module.filename&&r.f.fileExists(module.filename));
    need(selected.length===1,'SAM_ENTRY_IDENTITY');const {f,dir}=selected[0];
    const dst=f.joinPath(dir,FILE),stage=f.joinPath(dir,'.sam-r4-install.tmp');const bytes=Data.fromString(code).getBytes();
    need(hash(bytes)===expected,'PROBE_BYTES');
    const exact=p=>{if(!f.fileExists(p)||f.isDirectory(p))return false;const b=f.read(p)?.getBytes();return b&&b.length===bytes.length&&hash(b)===expected};
    const safe=()=>{for(const r of roots){const names=r.f.listContents(r.dir);for(const n of names){const k=n.toLowerCase();if(k===FILE.toLowerCase()||k.startsWith(FILE.toLowerCase()+'.')||k==='.sam-r4-install.tmp')need(r.dir===dir&&((n===FILE&&exact(dst))||(n==='.sam-r4-install.tmp'&&exact(stage))),'R4_PATH_CONFLICT')}}};
    safe();if(exact(dst)){await notice('R4 測試程式已安裝。請先將臨時 Widget 綁定 R4 測試程式，看到 A 後再執行替換。');}
    else{
      const a=new Alert();a.title='安裝一次性 R4 驗收';a.message='僅建立隔離測試程式，不替換 SAM.js、MoneyWidget.js 或帳本。';a.addAction('安裝驗收');a.addCancelAction('取消');
      if(await a.presentAlert()===0){safe();need(!f.fileExists(dst),'R4_PATH_CONFLICT');if(!f.fileExists(stage))f.write(stage,Data.fromString(code));need(exact(stage),'R4_STAGE_HASH');safe();need(!f.fileExists(dst),'R4_PATH_CONFLICT');f.copy(stage,dst);need(exact(dst),'R4_READBACK');if(exact(stage))f.remove(stage);await notice('已安裝 R4 測試程式。請先將臨時 Widget 綁定 SAM-R4-Check，確認 A，再執行測試程式。')}
    }
  }catch(e){if(config.runsInApp===true&&!config.runsInWidget)await notice('停止：'+String(e.message||e)+'。保留原有程式與資料。');else throw e}
}else{
