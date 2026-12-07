'use strict';
const must=(v,m)=>{if(!v)throw Error(m)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const ver=s=>typeof s==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s)&&s.length<=50&&s.split('.').every(x=>Number.isSafeInteger(+x));
const channel=c=>c==='official'||c==='test';
const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
const eq=(a,b)=>canon(a)===canon(b);
function compare(a,b){must(ver(a)&&ver(b),'VERSION');for(let i=0;i<3;i++){const x=+a.split('.')[i],y=+b.split('.')[i];if(x!==y)return x>y?1:-1}return 0}
const assetRedirect=u=>typeof u==='string'&&/^https:\/\/(release-assets\.githubusercontent\.com|objects\.githubusercontent\.com)\/[A-Za-z0-9%_./~?=&+,:@!-]+$/.test(u);
const finalOK=(initial,u,accept)=>u===initial||(accept==='application/octet-stream'&&assetRedirect(u));
module.exports={must,eq,canon,compare,finalOK,channel,hex,ver};

