'use strict';
const crypto=require('node:crypto');
const WEBSITE='https://s10459020.github.io/SAM/', OWNER='s10459020', API='https://api.github.com', channels=['official','test'];
const need=(v,m)=>{if(!v)throw Error(m)},pos=v=>Number.isSafeInteger(v)&&v>0,hex=(v,n)=>typeof v==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(v);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const canon=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canon).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
const equal=(a,b)=>canon(a)===canon(b);
const version=v=>typeof v==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v)&&v.split('.').every(n=>Number.isSafeInteger(+n));
const cmp=(a,b)=>{const A=a.split('.').map(Number),B=b.split('.').map(Number);for(let i=0;i<3;i++)if(A[i]!==B[i])return A[i]>B[i]?1:-1;return 0};
function project(reg){
 need(reg?.schema==='sam-component-catalog/v1'&&reg.website===WEBSITE&&Array.isArray(reg.components)&&reg.components.length<=100,'REGISTRY');
 const ids=new Set(),managedFiles=new Set(),managedRepos=new Set(),repos=new Map(),fileNames=new Set();
 for(const c of reg.components){
  need(c&&/^[a-z][a-z0-9-]{0,63}$/.test(c.id)&&!ids.has(c.id)&&typeof c.name==='string'&&c.name.length>0&&c.name.length<=80,'COMPONENT_ID');ids.add(c.id);
  need(new RegExp('^'+OWNER+'/[A-Za-z0-9_-]{1,100}$').test(c.repo)&&pos(c.repoId)&&(!repos.has(c.repoId)||repos.get(c.repoId)===c.repo)&&![...repos].some(([id,name])=>name===c.repo&&id!==c.repoId),'REPO_ID');repos.set(c.repoId,c.repo);
  need(['website','bootstrap','installer','manager','app'].includes(c.kind)&&c.entry===WEBSITE&&Array.isArray(c.channels)&&c.channels.length>0&&new Set(c.channels).size===c.channels.length&&c.channels.every(x=>channels.includes(x)),'KIND_CHANNEL');
  need(c.managed===['manager','app'].includes(c.kind)&&c.contract===(c.managed?'scriptable-script/v1':'sam-component-artifact/v1'),'CONTRACT');
  need(/^[A-Za-z][A-Za-z0-9_-]{0,63}\.(js|zip)$/.test(c.asset)&&(c.kind==='website'?c.asset.endsWith('.zip'):c.asset.endsWith('.js'))&&!fileNames.has(c.asset.toLowerCase()),'FILE');fileNames.add(c.asset.toLowerCase());
  need(c.kind==='installer'?c.installAs==='SAM.js':c.installAs===undefined,'INSTALL_AS');
  if(c.managed){need(!managedFiles.has(c.asset.toLowerCase())&&!managedRepos.has(c.repoId),'MANAGED_COLLISION');managedFiles.add(c.asset.toLowerCase());managedRepos.add(c.repoId)}
 }
 const sam=reg.components.find(x=>x.id==='sam');need(sam?.kind==='manager'&&sam.asset==='SAM.js'&&sam.repo===OWNER+'/SAM'&&sam.repoId===1483096369&&channels.every(ch=>sam.channels.includes(ch)),'SAM_ROOT');
 return {schema:'sam-catalog/v1',apps:reg.components.filter(x=>x.managed).map(c=>({id:c.id,name:c.name,file:c.asset,repo:c.repo,repoId:c.repoId,contract:c.contract,channels:c.channels}))};
}
const maxFor=c=>c.kind==='website'?8*1024*1024:262144;
const api=c=>API+'/repos/'+c.repo;
const download=(c,tag,name)=>'https://github.com/'+c.repo+'/releases/download/'+tag+'/'+name;
const prefix=(c,ch)=>c.id+(c.managed?'-scriptable-':'-component-')+ch+'-v';
function asset(c,r,name,max){const xs=r.assets.filter(x=>x.name===name);need(xs.length===1,'ASSET_UNIQUE');const x=xs[0];need(pos(x.id)&&x.url===api(c)+'/releases/assets/'+x.id&&x.browser_download_url===download(c,r.tag_name,name)&&x.state==='uploaded'&&pos(x.size)&&x.size<=max&&typeof x.digest==='string'&&x.digest.startsWith('sha256:')&&hex(x.digest.slice(7),64),'ASSET');return {id:x.id,name,bytes:x.size,sha256:x.digest.slice(7),url:x.browser_download_url}}
function parse(c,ch,r){need(pos(r.id)&&r.draft===false&&r.prerelease===(ch==='test')&&typeof r.published_at==='string'&&Number.isFinite(Date.parse(r.published_at))&&typeof r.tag_name==='string'&&r.tag_name.startsWith(prefix(c,ch))&&hex(r.target_commitish,40)&&Array.isArray(r.assets),'RELEASE');const v=r.tag_name.slice(prefix(c,ch).length);need(version(v),'VERSION');const artifact=asset(c,r,c.asset,maxFor(c)),manifest=asset(c,r,'manifest.json',8192);need(artifact.id!==manifest.id,'ASSET_ID');return {componentId:c.id,repo:c.repo,repoId:c.repoId,contract:c.contract,channel:ch,version:v,commit:r.target_commitish,tag:r.tag_name,releaseId:r.id,artifact,manifest}}
function manifestFor(c,t){const common={schema:c.contract,file:c.asset,channel:t.channel,version:t.version,commit:t.commit,bytes:t.artifact.bytes,sha256:t.artifact.sha256};return c.managed?{...common,appId:c.id}:{...common,componentId:c.id,requires:c.kind==='installer'?['scriptable-script/v1']:[]}}
const identityKey=t=>[t.componentId,t.channel,t.version].join('/');
const CDN=new Set(['release-assets.githubusercontent.com','objects.githubusercontent.com']);
async function request(url,binary,max){let u=url;for(let step=0;step<=3;step++){
 const parsed=new URL(u);need(parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&!parsed.port,'URL');
 const res=await fetch(u,{redirect:'manual',headers:{Accept:binary?'application/octet-stream':'application/vnd.github+json','Cache-Control':'no-cache','X-GitHub-Api-Version':'2022-11-28','User-Agent':'SAM-Website-Index/1'},signal:AbortSignal.timeout(12000)});
 if([301,302,303,307,308].includes(res.status)){need(binary&&res.headers.get('location'),'REDIRECT');const next=new URL(res.headers.get('location'),u);need(next.protocol==='https:'&&!next.username&&!next.password&&!next.port&&CDN.has(next.hostname),'REDIRECT_HOST');u=next.href;continue}
 need(res.status===200,'HTTP_'+res.status);const declared=res.headers.get('content-length');if(declared!==null)need(Number(declared)<=max,'RESPONSE_LIMIT');let length=0,parts=[];for await(const chunk of res.body){length+=chunk.length;need(length<=max,'RESPONSE_LIMIT');parts.push(chunk)}need(length>0,'EMPTY');return Buffer.concat(parts);
 }throw Error('REDIRECT_LIMIT')}
async function generate(reg,{transport=request,checkedAt=new Date().toISOString(),previous=null}={}){
 const catalog=project(reg), identities=Object.create(null),payloads=new Map(), cache=new Map();need(Number.isFinite(Date.parse(checkedAt)),'TIME');
 if(previous){need(previous.schema==='sam-component-index/v1'&&previous.identities&&typeof previous.identities==='object','PREVIOUS_INDEX');for(const [k,t] of Object.entries(previous.identities)){need(k===identityKey(t),'PREVIOUS_IDENTITY');identities[k]=t}}
 const get=async(url,max=1048576)=>{const b=Buffer.from(await transport(url,false,max));need(b.length>0&&b.length<=max,'JSON_SIZE');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b))};
 const repoList=c=>{if(!cache.has(c.repoId))cache.set(c.repoId,(async()=>{const r=await get(API+'/repositories/'+c.repoId);need(r.id===c.repoId&&r.full_name===c.repo&&r.owner?.login===OWNER&&r.private===false,'REPO');const list=[];for(let p=1;p<=10;p++){const rs=await get(api(c)+'/releases?per_page=30&page='+p);need(Array.isArray(rs)&&rs.length<=30,'LIST');list.push(...rs);if(rs.length<30)return list}throw Error('LIST_INCOMPLETE')})());return cache.get(c.repoId)};
 const verify=async(c,t)=>{const actual=parse(c,t.channel,await get(api(c)+'/releases/'+t.releaseId));need(equal(actual,t),'TARGET_DRIFT');const ref=await get(api(c)+'/git/ref/tags/'+t.tag,8192);need(ref.ref==='refs/tags/'+t.tag&&ref.object?.type==='commit'&&ref.object.sha===t.commit,'TAG');const exact=async(x,max)=>{const b=Buffer.from(await transport(x.url,true,max));need(b.length===x.bytes&&hash(b)===x.sha256,'HASH');return b};const m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await exact(t.manifest,8192)));need(equal(m,manifestFor(c,t)),'MANIFEST');return exact(t.artifact,maxFor(c))};
 const entries=[];
 for(const c of reg.components)for(const ch of channels){
  const base={componentId:c.id,channel:ch};if(!c.channels.includes(ch)){entries.push({...base,status:'not-supported'});continue}
  try{const all=(await repoList(c)).filter(r=>r?.draft!==true&&typeof r?.tag_name==='string'&&r.tag_name.startsWith(prefix(c,ch))).map(r=>parse(c,ch,r));need(new Set(all.map(t=>t.version)).size===all.length,'VERSION_DUPLICATE');for(const t of all)if(identities[identityKey(t)])need(equal(identities[identityKey(t)],t),'PUBLISHED_IDENTITY_DRIFT');
   all.sort((a,b)=>cmp(b.version,a.version));const target=all[0];const known=Object.values(identities).filter(t=>t.componentId===c.id&&t.channel===ch);need(!known.some(t=>!all.some(a=>a.version===t.version)),'PUBLISHED_IDENTITY_MISSING');if(!target){entries.push({...base,status:'not-published'});continue}
   const b=await verify(c,target);identities[identityKey(target)]=target;payloads.set(identityKey(target),b);entries.push({...base,status:'verified',target});
  }catch(e){entries.push({...base,status:'unverified',reason:String(e.message||e).slice(0,120)})}
 }
 return {index:{schema:'sam-component-index/v1',checkedAt,registrySha256:hash(Buffer.from(canon(reg))),entries,identities},catalog,payloads};
}
module.exports={project,generate,parse,manifestFor,download,hash,canon,identityKey,request,WEBSITE};
