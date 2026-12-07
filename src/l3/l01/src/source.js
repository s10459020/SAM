'use strict';
const {sha256Hex}=require('./hash');
const REPO='s10459020/SAM', ID=1483096369, API='https://api.github.com', ROOT=API+'/repos/'+REPO;
const ABI='sam-loader/v1', MANIFEST='sam-manager-l3-release/v1', MAX=1048576;
const must=(v,m)=>{if(!v)throw Error(m)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const ver=s=>typeof s==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s)&&s.length<=50&&s.split('.').every(x=>Number.isSafeInteger(+x));
const channel=c=>c==='official'||c==='test';
const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
const eq=(a,b)=>canon(a)===canon(b);
const stem=c=>'sam-manager-l3-'+c;
function compare(a,b){must(ver(a)&&ver(b),'VERSION');for(let i=0;i<3;i++){const x=+a.split('.')[i],y=+b.split('.')[i];if(x!==y)return x>y?1:-1}return 0}
const apiAsset=id=>ROOT+'/releases/assets/'+id;
// Metadata requests must stay at their exact API endpoint. Asset redirects may only reach the two GitHub release CDN hosts.
const assetRedirect=u=>typeof u==='string'&&/^https:\/\/(release-assets\.githubusercontent\.com|objects\.githubusercontent\.com)\/[A-Za-z0-9%_./~?=&+,:@!-]+$/.test(u);
const finalOK=(initial,u,accept)=>u===initial||(accept==='application/octet-stream'&&assetRedirect(u));
function assetRecord(x,name,max){must(x&&pos(x.id)&&x.name===name&&pos(x.bytes)&&x.bytes<=max&&hex(x.sha256,64),'ASSET');must(eq(x,{id:x.id,name,bytes:x.bytes,sha256:x.sha256}),'ASSET_SHAPE');return x}
function validate(t,c){must(channel(c)&&t&&t.component==='manager'&&t.packageId==='sam'&&t.channel===c&&t.repository===REPO&&t.repositoryId===ID&&t.loaderAbi===ABI&&ver(t.version)&&hex(t.buildCommit,40)&&t.tag===stem(c)+'-v'+t.version&&pos(t.releaseId),'TARGET_ID');assetRecord(t.asset,stem(c)+'.js',MAX);assetRecord(t.manifest,stem(c)+'.manifest.json',8192);must(t.asset.id!==t.manifest.id,'ASSET_ID');must(eq(t,{component:'manager',packageId:'sam',channel:c,repository:REPO,repositoryId:ID,loaderAbi:ABI,version:t.version,buildCommit:t.buildCommit,tag:t.tag,releaseId:t.releaseId,asset:t.asset,manifest:t.manifest}),'TARGET_SHAPE');return t}
function exact(b,a){must(Array.isArray(b)&&b.length===a.bytes&&sha256Hex(b)===a.sha256,'HASH');return b}
function source(p,c,check,report=async()=>{}){must(channel(c),'CHANNEL');
 async function req(u,accept,max){check();const r=await p.request(u,accept);check();must(r&&r.status===200&&finalOK(u,r.url,accept)&&Array.isArray(r.bytes)&&r.bytes.length<=max,'HTTP');return r.bytes}
 const get=async(u,max=MAX)=>JSON.parse(p.decode(await req(u,'application/vnd.github+json',max)));
 function asset(r,name,max){const a=r.assets.filter(x=>x.name===name);must(a.length===1,'ASSET_UNIQUE');const v=a[0];must(v.state==='uploaded'&&v.url===apiAsset(v.id)&&typeof v.digest==='string'&&v.digest.startsWith('sha256:'),'ASSET');return assetRecord({id:v.id,name,bytes:v.size,sha256:v.digest.slice(7)},name,max)}
 function target(r){must(r&&pos(r.id)&&r.draft===false&&r.prerelease===(c==='test')&&typeof r.published_at==='string'&&r.published_at.length&&Array.isArray(r.assets)&&typeof r.tag_name==='string'&&r.tag_name.startsWith(stem(c)+'-v'),'RELEASE');return validate({component:'manager',packageId:'sam',channel:c,repository:REPO,repositoryId:ID,loaderAbi:ABI,version:r.tag_name.slice((stem(c)+'-v').length),buildCommit:r.target_commitish,tag:r.tag_name,releaseId:r.id,asset:asset(r,stem(c)+'.js',MAX),manifest:asset(r,stem(c)+'.manifest.json',8192)},c)}
 async function verify(t){validate(t,c);await report('SOURCE');check();const [repo,release,ref]=await Promise.all([get(API+'/repositories/'+ID),get(ROOT+'/releases/'+t.releaseId),get(ROOT+'/git/ref/tags/'+t.tag,8192)]);must(repo.id===ID&&repo.full_name===REPO&&repo.private===false,'REPO');must(eq(target(release),t),'TARGET_DRIFT');must(ref.ref==='refs/tags/'+t.tag&&ref.object?.type==='commit'&&ref.object.sha===t.buildCommit,'TAG_REF');await report('MANIFEST');check();const m=JSON.parse(p.decode(exact(await req(apiAsset(t.manifest.id),'application/octet-stream',8192),t.manifest)));must(eq(m,{schema:MANIFEST,component:'manager',packageId:'sam',channel:c,version:t.version,buildCommit:t.buildCommit,releaseTag:t.tag,loaderAbi:ABI,platform:'scriptable-ios',asset:{name:t.asset.name,bytes:t.asset.bytes,sha256:t.asset.sha256}}),'MANIFEST');await report('DOWNLOAD');check();const bytes=await req(apiAsset(t.asset.id),'application/octet-stream',MAX);await report('HASH');check();return exact(bytes,t.asset)}
 async function discover(current){let done=false,rs=[];for(let page=1;page<=10;page++){const a=await get(ROOT+'/releases?per_page=30&page='+page);must(Array.isArray(a)&&a.length<=30,'LIST');for(const r of a)if(r.draft===false&&r.prerelease===(c==='test')&&typeof r.tag_name==='string'&&r.tag_name.startsWith(stem(c)+'-v'))rs.push(target(r));if(a.length<30){done=true;break}}must(done,'LATEST_NOT_PROVEN');rs.sort((a,b)=>compare(b.version,a.version));if(!rs.length)return null;must(new Set(rs.map(x=>x.version)).size===rs.length,'DUPLICATE_VERSION');const t=rs[0];if(current){const cmp=compare(t.version,current.version);must(cmp>=0,'DOWNGRADE');if(cmp===0){must(eq(t,current),'SAME_VERSION_DRIFT');return null}}return t}
 return {discover,verify}
}
module.exports={source,validate,exact,eq,canon,must,compare,finalOK,ABI,MANIFEST,ID,REPO,ROOT,stem,channel,hex,ver};
