"use strict";
const must=(v,m)=>{if(!v)throw Error(m)};
const appId=x=>x==="moneywidget";
const channel=x=>x==="official"||x==="test";
  const SHA256_K = Object.freeze([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function rotr(value, bits) {
    return (value >>> bits) | (value << (32 - bits));
  }

  function sha256Hex(inputBytes) {
    const bytes = Array.from(inputBytes, (value) => value & 0xff);
    const bitLength = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const high = Math.floor(bitLength / 0x100000000);
    const low = bitLength >>> 0;
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((high >>> shift) & 0xff);
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((low >>> shift) & 0xff);

    const hash = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const words = new Array(64);

    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let index = 0; index < 16; index += 1) {
        const start = offset + index * 4;
        words[index] = (
          (bytes[start] << 24) |
          (bytes[start + 1] << 16) |
          (bytes[start + 2] << 8) |
          bytes[start + 3]
        ) >>> 0;
      }
      for (let index = 16; index < 64; index += 1) {
        const x = words[index - 15];
        const y = words[index - 2];
        const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
      }

      let [a, b, c, d, e, f, g, h] = hash;
      for (let index = 0; index < 64; index += 1) {
        const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const choice = (e & f) ^ (~e & g);
        const temp1 = (h + sum1 + choice + SHA256_K[index] + words[index]) >>> 0;
        const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const majority = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (sum0 + majority) >>> 0;
        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      hash[0] = (hash[0] + a) >>> 0;
      hash[1] = (hash[1] + b) >>> 0;
      hash[2] = (hash[2] + c) >>> 0;
      hash[3] = (hash[3] + d) >>> 0;
      hash[4] = (hash[4] + e) >>> 0;
      hash[5] = (hash[5] + f) >>> 0;
      hash[6] = (hash[6] + g) >>> 0;
      hash[7] = (hash[7] + h) >>> 0;
    }

    return hash.map((value) => value.toString(16).padStart(8, "0")).join("");
  }






// Cooperative lock using documented no-overwrite copy. NOT an OS lock or proof
// of atomic cross-process admission. Never expire/steal or delete another owner.
function withAppLock(fm,id,ch,work){
 const dir=fm.documentsDirectory(),j=n=>fm.joinPath(dir,n);
 const key="SAM-R2-lock-"+ch+"-"+id,token=UUID.string(),src=j(key+"-"+token+".tmp"),dst=j(key+".json");
 const own=()=>fm.fileExists(dst)&&fm.readString(dst)===token;
 const cleanSource=()=>{if(fm.fileExists(src)&&fm.readString(src)===token)fm.remove(src)};
 const cleanOwner=()=>{if(own())fm.remove(dst)};
 return (async()=>{
   if(fm.fileExists(dst)||fm.fileExists(src))throw Error("APP_BUSY_OR_INTERRUPTED");
   // All acquisition steps are inside cleanup scope, including a copy or source
   // cleanup that throws after creating our lock. Never remove another token.
   try {
     fm.writeString(src,token);
     fm.copy(src,dst);
     if(!own())throw Error("LOCK_OWNERSHIP");
     cleanSource();
     return await work(()=>{if(!own())throw Error("LOCK_LOST")});
   }finally{
     // Attempt both even if one cleanup fails; don't retry business work.
     try{cleanSource()}finally{cleanOwner()}
   }
 })();
}
// A surviving token is not proof of abandonment; only inspect, never steal it.
function lockStatus(fm,id,ch){
 if(!appId(id)||!channel(ch))throw Error("LOCK_SCOPE");
 const name="SAM-R2-lock-"+ch+"-"+id+".json",p=fm.joinPath(fm.documentsDirectory(),name);
 return {status:fm.fileExists(p)?"BUSY_OR_INTERRUPTED":"NO_LOCK",name,automaticUnlock:false};
}

// Fixed standalone entry. The hash function is embedded from the same source.
// Never run an App while a manager transaction is pending.
function managedEntry(id,ch){
 must(appId(id)&&channel(ch),"ENTRY_CONFIG");
 return '"use strict";\n'+
 'const SHA256_K='+JSON.stringify(SHA256_K)+';\n'+rotr.toString()+'\n'+sha256Hex.toString()+'\n'+withAppLock.toString()+'\n'+
 '('+(function entryRuntime(id,ch){
   const fail=m=>{throw Error(m)};
   const fm=FileManager.local(),join=(a,b)=>fm.joinPath(a,b);
   const root=join(join(join(join(fm.documentsDirectory(),"SAM-R2"),ch),"apps"),id);
   const get=n=>join(root,n),read=n=>JSON.parse(fm.readString(get(n)));
   const pending=()=>["pending.json","candidate.js","recovery.js","recovery.json"].some(n=>fm.fileExists(get(n)));
   function checkFiles(expected,verifyHash=true){
     if(!fm.fileExists(get("owner.json"))||!fm.fileExists(get("installed.json")))fail("NOT_INSTALLED");
     const o=read("owner.json"),t=read("installed.json"),code=get("program.js");
     if(o.schema!=="sam-r2-owner/v1"||o.appId!==id||o.channel!==ch||t.appId!==id||t.channel!==ch)fail("OWNER");
     if(pending())fail("PENDING_SAFE_STOP");
     if(!fm.fileExists(code))fail("NOT_INSTALLED");
     if(verifyHash){const b=Array.from(Data.fromFile(code).getBytes());if(!t.asset||b.length!==t.asset.bytes||sha256Hex(b)!==t.asset.sha256)fail("BYTES_HASH");}
     if(expected&&(JSON.stringify(o)!==expected.owner||JSON.stringify(t)!==expected.meta))fail("SESSION_VERSION_CHANGED");
     return {owner:JSON.stringify(o),meta:JSON.stringify(t),t,code};
   }
   async function run(){
     const initial=await withAppLock(fm,id,ch,async assertLock=>{
       assertLock();const x=checkFiles(),t=x.t,code=x.code,m=importModule(code),e={component:"app",packageId:id,channel:ch,version:t.version,buildCommit:t.buildCommit,api:1,filename:code};
       if(!m||typeof m.describe!=="function"||typeof m.run!=="function"||typeof m.health!=="function")fail("MODULE");
       const nonce=Date.now()+":"+Math.random(),a=m.describe(),h=m.health({...e,nonce,dataRoot:get("data"),readOnly:true});
       if(![a,h].every(v=>v&&Object.entries(e).every(([k,x])=>v[k]===x))||h.nonce!==nonce)fail("IDENTITY");
       const healthy=h.healthy===true&&h.compatible===true;
       const recovery=id==="moneywidget"&&h.healthy===false&&h.compatible===false&&h.error==="RECOVERY_REQUIRED"&&config.runsInApp===true&&!config.runsInWidget&&args.widgetAction==null&&args.queryParameters?.samAction==null;
       if(!healthy&&!recovery)fail("DATA_HEALTH_STOP");
       checkFiles(x);assertLock();return {x,m};
     });
     // UI runs outside the cooperative lock. Each bounded transaction re-verifies the
     // same installed identity, owner, program bytes and manager journal while locked.
     // A manager update/removal invalidates an open old session; never reuse stale modules.
     const withLock=work=>withAppLock(fm,id,ch,async assertLock=>{
       const guarded=()=>{assertLock();checkFiles(initial.x,false)};assertLock();checkFiles(initial.x);const result=await work(guarded);assertLock();checkFiles(initial.x);return result;
     });
     await initial.m.run({appId:id,channel:ch,dataRoot:get("data"),config,args,withLock});
   }
   async function visibleStop(e){
     // Never expose financial state or offer a destructive reset in error UI.
     console.error(String(e));
     if(config.runsInWidget){
       const w=new ListWidget();w.addText("MoneyWidget｜安全停止");w.addText(String(e).includes("APP_BUSY_OR_INTERRUPTED")?"執行中或中斷；稍後重新開啟。請勿強制解鎖。":"未確認操作成功。請開啟 MoneyWidget 管理入口檢查；不要重設資料。");Script.setWidget(w);
     }else if(config.runsInApp){
       const a=new Alert();a.title="MoneyWidget｜安全停止";a.message=String(e).includes("APP_BUSY_OR_INTERRUPTED")?"目前有執行鎖。關閉其他執行後重試；若仍存在，請保留鎖與資料並由 SAM 檢查。不可單憑逾時解除鎖。":"未確認操作成功。請保留原資料及交易檔案，不要清除或重裝。";a.addAction("關閉");await a.presentAlert();
     }
   }
   return run().catch(async e=>{try{await visibleStop(e)}catch(uiError){console.error(String(uiError))}}).finally(()=>Script.complete());
 }).toString() +')('+JSON.stringify(id)+','+JSON.stringify(ch)+');\n';
}


module.exports={managedEntry,withAppLock,sha256Hex};

