'use strict';
// Isolated synthetic probe only. No live application data, no recovery by deletion.
// Native FileManager semantics must be qualified on device before any adoption.
const NS='SAM-L11-shared-probe-v1';
const LIMIT=16384;
const token=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const need=(x,m)=>{if(!x)throw Error(m)};
function makeProbe({fm,hash,rootKind}){
 need(['documents','library'].includes(rootKind),'ROOT_KIND');
 const root=fm.joinPath(rootKind==='documents'?fm.documentsDirectory():fm.libraryDirectory(),NS);
 const path=(...parts)=>parts.reduce((p,q)=>fm.joinPath(p,q),root);
 const check=id=>need(token(id),'TOKEN');
 const ensureDir=p=>{if(!fm.fileExists(p))fm.createDirectory(p,false);need(fm.isDirectory(p),'NOT_DIRECTORY')};
 const read=p=>{if(!fm.fileExists(p))return {status:'MISSING'};if(fm.isDirectory(p)||fm.fileSize(p)>LIMIT)return {status:'INVALID_SIZE'};try{const raw=fm.readString(p),v=JSON.parse(raw);need(typeof v.body==='string'&&typeof v.sha256==='string'&&hash(v.body)===v.sha256,'DIGEST');return {status:'VALID',body:JSON.parse(v.body),digest:v.sha256}}catch{return {status:'INVALID_CONTENT'}}};
 const write=(p,body)=>{need(!fm.fileExists(p),'STAGE_EXISTS');const raw=JSON.stringify(body),v=JSON.stringify({body:raw,sha256:hash(raw)});need(v.length<=LIMIT,'SIZE');fm.writeString(p,v);const observed=read(p);need(observed.status==='VALID'&&observed.digest===hash(raw),'STAGE_READBACK');return observed.digest};
 function prepare(run){check(run);ensureDir(root);const dir=path(run);need(!fm.fileExists(dir),'RUN_EXISTS');fm.createDirectory(dir,false);const challenge={schema:1,run,root:rootKind,kind:'challenge'};const digest=write(path(run,'challenge.json'),challenge);return {root:rootKind,run,digest}};
 function challenge(run){check(run);const r=read(path(run,'challenge.json'));if(r.status==='VALID'&&(r.body.run!==run||r.body.root!==rootKind||r.body.kind!=='challenge'||r.body.schema!==1))return {status:'WRONG_CHALLENGE'};return r};
 function respond(run,attempt){check(run);check(attempt);const c=challenge(run);if(c.status!=='VALID')return {status:c.status};const digest=write(path(run,'response-'+attempt+'.json'),{schema:1,run,root:rootKind,kind:'response',attempt,challengeDigest:c.digest});return {status:'RESPONSE_WRITTEN',attempt,digest}};
 function verifyResponse(run,attempt){check(run);check(attempt);const c=challenge(run),r=read(path(run,'response-'+attempt+'.json'));if(c.status!=='VALID'||r.status!=='VALID')return {status:'UNQUALIFIED',challenge:c.status,response:r.status};const b=r.body;return {status:b.kind==='response'&&b.schema===1&&b.run===run&&b.root===rootKind&&b.attempt===attempt&&b.challengeDigest===c.digest?'MATCH':'MISMATCH'}};
 // Copy a verified, uniquely staged record without checking the common target.
 // The API return and readback are observations, NOT a commit acknowledgement.
 function attempt(run,attemptId,actor){check(run);check(attemptId);need(['app','widget'].includes(actor),'ACTOR');const c=challenge(run);need(c.status==='VALID','CHALLENGE_REQUIRED');const p=path(run,'stage-'+attemptId+'.json'),target=path(run,'publication.json');const digest=write(p,{schema:1,run,root:rootKind,kind:'candidate',actor,attempt:attemptId,challengeDigest:c.digest});let returned='RETURNED';try{fm.copy(p,target)}catch{returned='THREW'}const observed=read(target);return {actor,attempt:attemptId,digest,returned,observed:observed.status,observedDigest:observed.digest??null,observedAttempt:observed.body?.attempt??null}};
 function publication(run){check(run);const c=challenge(run),r=read(path(run,'publication.json'));if(r.status!=='VALID')return {status:r.status};const b=r.body;return {status:c.status==='VALID'&&b.schema===1&&b.kind==='candidate'&&b.run===run&&b.root===rootKind&&b.challengeDigest===c.digest&&token(b.attempt)&&['app','widget'].includes(b.actor)?'VALID_CANDIDATE':'WRONG_CANDIDATE',digest:r.digest,attempt:b.attempt,actor:b.actor}};
 return {prepare,challenge,respond,verifyResponse,attempt,publication};
}
module.exports={makeProbe,NS};
