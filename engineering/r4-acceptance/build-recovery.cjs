'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');const d=__dirname,read=n=>fs.readFileSync(path.join(d,n),'utf8'),hash=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const a=read('SAM-R4-Check.js'),fixed=read('deploy-recoverable-candidate.cjs'),prefix=read('carrier-recovery-prefix.js'),v9=read('v9-module.js'),hashsrc=read('sha256.js');
const start=a.indexOf('"./deploy":(module,exports,require)=>{')+'"./deploy":(module,exports,require)=>{'.length,end=a.indexOf("module.exports={deployment,nativeIO};",start)+"module.exports={deployment,nativeIO};".length;
const match=a.match(/next=("(?:\\.|[^"\\])*")\.replace\('ORIGINAL',JSON\.stringify\(old\)\)/);if(!match)throw Error("legacy literal missing");
const b=JSON.parse(match[1]).replace("ORIGINAL",JSON.stringify(hash(a)));const corrected=a.slice(0,start)+fixed.trimEnd()+a.slice(end);
if(hash(a)!=="dc36bb026469c0b473eddefaeada4b9613de9cb3f34802cc119754b027dad75c"||hash(v9)!=="2471a888eec4f4728868714c5d00e4222d6064133b78761482243660017fac5c")throw Error("base mismatch");
const modernB=JSON.parse(match[1]).replace("ORIGINAL",JSON.stringify(hash(corrected)));const carrier=prefix.replace("/* HASH_IMPLEMENTATION */",()=>hashsrc).replace("/* PROBE_LITERAL */",()=>JSON.stringify(corrected)).replace("/* PROBE_DIGEST */",hash(corrected)).replace("/* LEGACY_A */",hash(a)).replace("/* LEGACY_B */",hash(b)).replace("/* LEGACY_B_LITERAL */",()=>JSON.stringify(b)).replace("/* MODERN_B */",hash(modernB)).replace("/* MODERN_B_LITERAL */",()=>JSON.stringify(modernB))+v9+"}\n";
for(const [n,c] of Object.entries({'r4-corrected.js':corrected,'r4-legacy-b.js':b,'r4-modern-b.js':modernB,'recovery-carrier.js':carrier}))fs.writeFileSync(path.join(d,n),c);console.log(hash(carrier));
