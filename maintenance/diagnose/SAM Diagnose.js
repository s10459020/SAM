'use strict';
// SAM Diagnose 1.0.0 — read-only; no product or ledger mutations.
const BASES = [
 {role:'Installer',version:'1.0.2',bytes:25193,sha256:'427bdd24c957f6f068e0a81fc900707fc3eea95928af95ecb82f96f02531ece5',id:'1b2583f5000e102571925c1d77f84663ac02d0b25260acadffe474e1efbdcd8a',asset:'installer-component-test-v1.0.2/Installer.js'},
 {role:'Manager',version:'0.4.2',bytes:27032,sha256:'10c412f9be22208b836da3a39d4ef04d10801b3d5ccb2ee045efdcd6c5eb199f',id:'e5aeda03cd81d63e376c1c980c2ab96e7d8315325fc9e95fcd1a53e54bf4ffe0',asset:'sam-scriptable-test-v0.4.2/SAM.js'},
 {role:'Installer',version:'1.0.1',bytes:23883,sha256:'6e9a11932a51728d89580e419915dfe6a468524fc39501443910675856a7d659',id:'a200ecd6fd30a9feeafae816ed8d6798f41a048ede993953705340df3e7840e2',asset:'installer-component-test-v1.0.1/Installer.js'},
 {role:'Manager',version:'0.4.1',bytes:25722,sha256:'18726ed644657e52b21fa26558de139238e3f688e3bd5cc0920395816ba3fed6',id:'3953c2975a22d3e95d16ca6e6a849b0e4ff13c2dc11e6ee5329354b4ae59b9a4',asset:'sam-scriptable-test-v0.4.1/SAM.js'}
];
// SHA-256 copied from the project's byte-array implementation, without the module wrapper.
const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const R=(x,n)=>(x>>>n)|(x<<(32-n));
function sha256(bytes){const a=Array.from(bytes);if(a.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('BYTES');const len=a.length*8;a.push(128);while(a.length%64!==56)a.push(0);const hi=Math.floor(len/4294967296),lo=len>>>0;for(const word of [hi,lo])for(let s=24;s>=0;s-=8)a.push((word>>>s)&255);const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Int32Array(64);for(let j=0;j<a.length;j+=64){for(let i=0;i<16;i++){const k=j+i*4;w[i]=a[k]<<24|a[k+1]<<16|a[k+2]<<8|a[k+3]}for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(R(x,7)^R(x,18)^(x>>>3))+w[i-7]+(R(y,17)^R(y,19)^(y>>>10)))|0}let [A,B,C,D,E,F,G,H]=h;for(let i=0;i<64;i++){const t1=(H+(R(E,6)^R(E,11)^R(E,25))+((E&F)^(~E&G))+K[i]+w[i])|0,t2=((R(A,2)^R(A,13)^R(A,22))+((A&B)^(A&C)^(B&C)))|0;H=G;G=F;F=E;E=(D+t1)|0;D=C;C=B;B=A;A=(t1+t2)|0}for(const [i,x] of [A,B,C,D,E,F,G,H].entries())h[i]=(h[i]+x)|0}return h.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('')}
const ICON=/^\/\/ Variables used by Scriptable\.\r?\n\/\/ These must be at the very top of the file\. Do not edit\.\r?\n\/\/ icon-color: [a-z0-9-]{1,64}; icon-glyph: [a-z0-9-]{1,64};\r?\n(?:\r?\n)?/;
const LIMIT=524288;
const eq=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(' ');
const label=r=>r.role+' '+r.version;
const lineCounts=s=>{const crlf=(s.match(/\r\n/g)||[]).length;return {crlf,lf:(s.match(/\n/g)||[]).length-crlf,cr:(s.match(/\r/g)||[]).length-crlf}};
function prefixInfo(p,encode){
 // Only disclose recognized metadata and whitespace. Other user-edited code stays redacted.
 const lines=p.split(/\r\n|\n|\r/),safe=lines.every(l=>/^[\s\ufeff]*$/.test(l)||/^\s*\/\/\s*(?:Variables used by Scriptable\.?|These must be at the very top of the file\. Do not edit\.?|(?:icon-color|icon-glyph|always-run-in-app|share-sheet-inputs|scriptable-[a-z-]+)\s*:[ a-zA-Z0-9_;:,.-]{0,200})\s*$/.test(l));
 return {chars:p.length,bytes:encode(p).length,sha256:sha256(encode(p)),lineEndings:lineCounts(p),safeMetadata:safe&&p.length<=1024?p:null,redacted:!safe||p.length>1024,leadingWhitespaceCodepoints:Array.from(p.match(/^[\s\ufeff]*/)[0].slice(0,24),c=>'U+'+c.charCodeAt(0).toString(16).padStart(4,'0'))};
}
function analyze(bytes,raw,encode,bases=BASES){
 const digest=sha256(bytes), exact=bases.find(r=>r.bytes===bytes.length&&r.sha256===digest),out={bytes:bytes.length,sha256:digest,exact:exact?label(exact):null,bom:bytes[0]===239&&bytes[1]===187&&bytes[2]===191,utf8RoundTrip:null,markers:[],matches:[],runtimeCheck:null};
 if(typeof raw!=='string'){out.runtimeCheck='TEXT_DECODE_FAILED';out.conclusion='TEXT_DECODE_FAILED';return out}
 out.utf8RoundTrip=eq(encode(raw),bytes);out.decodedChars=raw.length;out.lineEndings=lineCounts(raw);out.trailingNewline=raw.endsWith('\n')?'LF':raw.endsWith('\r')?'CR':'NONE';
 const stripped=raw.replace(ICON,'');out.runtimeIconPrefixRemoved=raw.length-stripped.length;
 // Marker recognition is diagnostic only, never a change to product admission.
 const markerRE=/const[ \t]+SAM_ENTRY_ID[ \t]*=[ \t]*["']([a-fA-F0-9]{64})["'][ \t]*;/g;
 for(const m of raw.matchAll(markerRE)){if(out.markers.length>=4)break;const off=m.index,ref=bases.find(r=>r.id===m[1]);const tail=raw.slice(off);out.markers.push({charOffset:off,byteOffsetInDecodedText:encode(raw.slice(0,off)).length,line:raw.slice(0,off).split(/\r\n|\n|\r/).length,id:m[1],reference:ref?label(ref):null,prefix:prefixInfo(raw.slice(0,off),encode),markerText:m[0],followingCodepoints:Array.from(raw.slice(off+m[0].length).match(/^[\s\ufeff]*/)[0].slice(0,12),c=>'U+'+c.charCodeAt(0).toString(16).padStart(4,'0'))});
  for(const [mode,s] of [['marker_suffix',tail],['marker_suffix_lf',tail.replace(/\r\n|\r/g,'\n')],['marker_suffix_exact_marker_lf',('const SAM_ENTRY_ID="'+m[1]+'";'+tail.slice(m[0].length)).replace(/\r\n|\r/g,'\n')]]){const b=encode(s),h=sha256(b),r=bases.find(r=>r.bytes===b.length&&r.sha256===h);if(r)out.matches.push({mode,reference:label(r),sha256:h})}
 }
 // Reproduce the exact released matcher, using the disk marker as a candidate; actual cached entry ID cannot be read by this independent script.
 const strict=stripped.match(/^const SAM_ENTRY_ID="([a-f0-9]{64})";\n/);
 if(!strict)out.runtimeCheck=stripped.startsWith('const SAM_ENTRY_ID="')?'MARKER_ID_OR_LINE_ENDING':'MARKER_MISSING';
 else{const normalized='const SAM_ENTRY_ID="'+'0'.repeat(64)+'";\n'+stripped.slice(strict[0].length);out.runtimeCheck=sha256(encode(normalized))===strict[1]?'BODY_ID_OK':'BODY_DIGEST';}
 out.markerTokenOffset=raw.indexOf('SAM_ENTRY_ID');
 if(!out.markers.length){const first=raw.slice(0,512).split(/\r\n|\n|\r/).slice(0,3).join('\n');out.head=prefixInfo(first,encode)}
 out.conclusion=exact?'EXACT_RELEASE_BYTES':out.matches.length?'RELEASE_BODY_MATCH_AFTER_DIAGNOSTIC_TRANSFORM':out.markers.length?'BODY_DIFF_OR_UNKNOWN_VERSION':'NO_PARSEABLE_MARKER';return out;
}
function diff(actual,reference){let p=0,s=0;while(p<actual.length&&p<reference.length&&actual[p]===reference[p])p++;while(s<actual.length-p&&s<reference.length-p&&actual[actual.length-1-s]===reference[reference.length-1-s])s++;return {commonPrefixBytes:p,commonSuffixBytes:s,actualChanged:{start:p,endExclusive:actual.length-s,bytes:actual.length-p-s},referenceChanged:{start:p,endExclusive:reference.length-s,bytes:reference.length-p-s},firstDifferenceLine:1+actual.slice(0,p).filter(x=>x===10).length,referenceBoundaryHex:hex(reference.slice(p,Math.min(p+12,reference.length-s)))};}
async function readRoot(FileManager,Data,kind){const fm=kind==='local'?FileManager.local():FileManager.iCloud(),p=fm.joinPath(fm.documentsDirectory(),'SAM.js');const out={root:kind,status:'UNKNOWN'};if(!fm.fileExists(p)){out.status='ABSENT';return {out}}if(fm.isDirectory(p)){out.status='NOT_FILE';return{out}}if(kind==='iCloud'&&typeof fm.isFileDownloaded==='function'&&!fm.isFileDownloaded(p)){out.status='NOT_DOWNLOADED';return{out}}
 const kb=fm.fileSize(p);out.fileSizeKB=kb;if(!Number.isFinite(kb)||kb<0||kb>LIMIT/1000+1){out.status='SIZE_LIMIT';return{out}}const d=fm.read(p);if(!d){out.status='READ_FAILED';return{out}}const bytes=Array.from(d.getBytes());if(bytes.length>LIMIT){out.status='SIZE_LIMIT';return{out}}
 let raw=null;try{raw=d.toRawString()}catch(_){}const encode=s=>Array.from(Data.fromString(s).getBytes());out.status='READ';out.analysis=analyze(bytes,raw,encode);try{const rs=fm.readString(p);out.readStringEqualsDataText=rs===raw;out.readStringSha256=typeof rs==='string'?sha256(encode(rs)):null}catch(e){out.readStringEqualsDataText=null}
 const later=fm.read(p);out.stableDuringSample=!!later&&sha256(later.getBytes())===out.analysis.sha256;if(!out.stableDuringSample)out.status='CHANGED_DURING_READ';return{out,bytes};}
async function compareOnline(bytes,analysis,Request){const marker=analysis.markers.find(m=>m.reference);const candidates=marker?BASES.filter(r=>label(r)===marker.reference):BASES.slice(0,2);const results=[];for(const r of candidates){try{const req=new Request('https://github.com/s10459020/SAM/releases/download/'+r.asset);req.method='GET';req.timeoutInterval=12;const d=await req.load();const b=Array.from(d.getBytes());if(req.response?.statusCode!==200||b.length!==r.bytes||sha256(b)!==r.sha256){results.push({reference:label(r),status:'REFERENCE_UNVERIFIED'});continue}results.push({reference:label(r),status:'VERIFIED',...diff(bytes,b)})}catch(e){results.push({reference:label(r),status:'REFERENCE_UNAVAILABLE'})}}return results;}
async function diagnose(env){const {FileManager,Data,Request}=env;const report={schema:'sam-readonly-diagnosis/v1',version:'1.0.0',scope:'SAM.js only; no ledger, no file writes, no upload',baselinePages:['187f4d5fac11d7be7d649227961f609e4fafb198','fab20484b50349606e65a1a667599a21ea391dbf'],roots:[]};for(const kind of ['local','iCloud']){try{const {out,bytes}=await readRoot(FileManager,Data,kind);if(bytes&&out.status==='READ'&&!out.analysis.exact&&!out.analysis.matches.length&&typeof Request==='function')out.referenceDiff=await compareOnline(bytes,out.analysis,Request);report.roots.push(out)}catch(e){report.roots.push({root:kind,status:'READ_ERROR',errorType:String(e?.name||'Error')})}}report.duplicate=report.roots.filter(r=>['READ','CHANGED_DURING_READ','NOT_DOWNLOADED','NOT_FILE','SIZE_LIMIT'].includes(r.status)).length>1;report.limitations=['No cached SAM execution ID available to independent script.','Diagnostic normalization never authorizes execution.','Unknown prefix text redacted; may require original script export.'];return report;}
if (!config.runsInApp || config.runsInWidget) { Script.complete(); } else {
 try {
  const report=await diagnose({FileManager,Data,Request});
  const result=JSON.stringify(report,null,2);
  Pasteboard.copyString(result);
  const a=new Alert();a.title='SAM 唯讀診斷完成';a.message=report.roots.map(r=>r.root+'：'+(r.analysis?.conclusion||r.status)).join('\n')+'\n\n結果已複製，請回到 ChatGPT 貼上。未修改 SAM 或帳本。';a.addAction('完成');await a.presentAlert();
 } catch(e) {const a=new Alert();a.title='SAM 診斷未完成';a.message='診斷工具錯誤：'+String(e?.name||'Error');a.addAction('關閉');await a.presentAlert();} finally {Script.complete();}
}
