// R4 recovery carrier; normal module branch is appended unchanged.
if(args?.queryParameters?.r4==='install'){
  const hashModule={exports:{}};((module)=>{
/* HASH_IMPLEMENTATION */
  })(hashModule);const hash=hashModule.exports.sha256;
  const FILE='SAM-R4-Check.js',code=/* PROBE_LITERAL */,expected='/* PROBE_DIGEST */',legacyA='/* LEGACY_A */',legacyB='/* LEGACY_B */',legacyCode=/* LEGACY_B_LITERAL */;
  const need=(x,m)=>{if(!x)throw Error(m)};
  async function notice(message){const a=new Alert();a.title='R4 隔離驗收';a.message=message;a.addAction('完成');await a.presentAlert()}
  async function confirm(message){const a=new Alert();a.title='R4 隔離驗收';a.message=message;a.addAction('確認');a.addCancelAction('取消');return await a.presentAlert()===0}
  try{
    need(config.runsInApp===true&&!config.runsInWidget,'APP_REQUIRED');
    const roots=[FileManager.local(),FileManager.iCloud()].map(f=>({f,dir:f.documentsDirectory()}));
    const selected=roots.filter(r=>r.f.joinPath(r.dir,'SAM.js')===module.filename&&r.f.fileExists(module.filename));
    need(selected.length===1,'SAM_ENTRY_IDENTITY');const {f,dir}=selected[0],p=n=>f.joinPath(dir,n);
    const S='.sam-r4-install.tmp',B=FILE+'.backup',T=FILE+'.stage',I=FILE+'.intent',R=FILE+'.receipt',names=[FILE,S,B,T,I,R];
    const exists=n=>f.fileExists(p(n)),read=n=>{if(!exists(n))return null;need(!f.isDirectory(p(n)),'R4_PATH');const d=f.read(p(n));need(d,'R4_READ');return d},digest=n=>{const d=read(n);return d===null?null:hash(d.getBytes())},json=n=>JSON.parse(read(n).toRawString());
    const write=(n,d,h)=>{f.write(p(n),d);need(digest(n)===h,'R4_READBACK')},remove=n=>{if(exists(n))f.remove(p(n));need(!exists(n),'R4_CLEANUP')};
    const scan=()=>{for(const r of roots)for(const n of r.f.listContents(r.dir)){const k=n.toLowerCase();if(k===FILE.toLowerCase()||k.startsWith(FILE.toLowerCase()+'.')||k===S)need(r.dir===dir&&names.includes(n)&&!r.f.isDirectory(r.f.joinPath(r.dir,n)),'R4_PATH_CONFLICT')}};
    const data=Data.fromString(code),legacyData=Data.fromString(legacyCode);
    need(hash(data.getBytes())===expected&&hash(legacyData.getBytes())===legacyB,'R4_EMBEDDED_HASH');
    const receipt={appId:'sam-r4-check',file:FILE,repo:'s10459020/SAM',repoId:1483096369,channel:'test',contract:'scriptable-script/v1',version:'0.0.2',script:{bytes:legacyData.getBytes().length,sha256:legacyB}};
    const validateLegacy=()=>{scan();need(!exists(S)&&digest(B)===legacyA,'R4_LEGACY_BACKUP');const i=json(I);need(i.appId==='sam-r4-check'&&i.channel==='test'&&i.old===legacyA&&i.next===legacyB,'R4_LEGACY_INTENT');need(!exists(T)||digest(T)===legacyB,'R4_LEGACY_STAGE');need(exists(T)||digest(FILE)===legacyB,'R4_LEGACY_STATE');if(exists(R))need(JSON.stringify(json(R))===JSON.stringify(receipt),'R4_LEGACY_RECEIPT');};
    scan();
    if(exists(I)){
      validateLegacy();
      if(await confirm('偵測到舊 R4 部署中斷。僅恢復隔離測試腳本，保留原件備份。')){
        validateLegacy();
        if(digest(FILE)!==legacyB)write(FILE,legacyData,legacyB);
        remove(T);
        const rd=Data.fromString(JSON.stringify(receipt));write(R,rd,hash(rd.getBytes()));
        remove(I);need(digest(FILE)===legacyB&&digest(B)===legacyA,'R4_FINAL');
        await notice('R4 舊部署已恢復。重新開啟 SAM-R4-Check 確認 B；臨時 Widget 不重新綁定。');
      }
    }else if(digest(FILE)===legacyB&&digest(B)===legacyA&&exists(R)&&!exists(T)&&!exists(S)){
      need(JSON.stringify(json(R))===JSON.stringify(receipt),'R4_LEGACY_RECEIPT');await notice('R4 舊部署已恢復，請重新開啟確認 B。');
    }else{
      need(!exists(B)&&!exists(T)&&!exists(R),'R4_PATH_CONFLICT');
      need(!exists(S)||digest(S)===expected,'R4_STAGE_CONFLICT');
      const current=digest(FILE);need(current===null||current===expected||current===legacyA,'R4_PATH_CONFLICT');
      if(current===expected){remove(S);await notice('R4 修正版已安裝，請執行測試程式。');}
      else if(await confirm('安裝 R4 修正版；不修改 SAM.js、MoneyWidget.js 或帳本。')){
        scan();need(digest(FILE)===current&&!exists(B)&&!exists(T)&&!exists(R)&&!exists(I),'R4_CHANGED');
        if(!exists(S))write(S,data,expected);need(digest(S)===expected,'R4_STAGE');
        write(FILE,data,expected);remove(S);await notice('已安裝 R4 修正版。臨時 Widget 確認 A 後執行替換。');
      }
    }
  }catch(e){if(config.runsInApp===true&&!config.runsInWidget)await notice('停止：'+String(e.message||e)+'。保留原有資料。');else throw e}
}else{
