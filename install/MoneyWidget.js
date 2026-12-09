const MW_ENTRY_ID="f89789e5cb84e7b61863fc467fcf9814c69dbd4bcc8d352050d698a13c0788cf";
const modules={"./engine":(module,exports,require)=>{
'use strict';
// MoneyWidget R2 M01, deterministic business engine. No IO, UI or platform commits.
const VERSION='2.0.0', LIMIT=12, MAX_EVENTS=10000, DAY=86400000;
const fail=(m)=>{throw new Error(m)}, need=(v,m)=>{if(!v)fail(m)};
const safe=n=>Number.isSafeInteger(n), positive=n=>safe(n)&&n>0;
const add=(a,b)=>{need(safe(a)&&safe(b),'INTEGER');const c=a+b;need(safe(c),'OVERFLOW');return c};
const copy=x=>JSON.parse(JSON.stringify(x));
function parseMoney(value){need(typeof value==='string'&&/^[+-]?\d+(?:\.\d{1,2})?$/.test(value),'MONEY_FORMAT');const negative=value[0]==='-',t=value.replace(/^[+-]/,'').split('.');const cents=Number(t[0]+(t[1]||'').padEnd(2,'0'));need(safe(cents),'OVERFLOW');return negative?-cents:cents;}
function amount(x,kind='any'){need(safe(x),'MONEY_INTEGER');if(kind==='positive')need(x>0,'CREDIT_AMOUNT');if(kind==='nonzero')need(x!==0,'ZERO_ACTION');return x===0?0:x;}
function date(y,m,d){need(Number.isInteger(y)&&y>=1&&y<=9999&&Number.isInteger(m)&&m>=1&&m<=12&&Number.isInteger(d)&&d>=1&&d<=31,'DATE');const a=new Date(0);a.setUTCFullYear(y,m-1,d);a.setUTCHours(0,0,0,0);need(a.getUTCFullYear()===y&&a.getUTCMonth()===m-1&&a.getUTCDate()===d,'DATE');return a;}
function dateText(y,m,d){date(y,m,d);return String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function parts(s){need(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'DATE');const a=s.split('-').map(Number);date(...a);return a;}
function tzFormatter(tz){need(typeof tz==='string'&&tz.length>0,'TIMEZONE');return new Intl.DateTimeFormat('en-CA',{timeZone:tz,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit'});}
function localDate(ms,tz){need(safe(ms)&&Math.abs(ms)<=8640000000000000,'TIME');const p=Object.fromEntries(tzFormatter(tz).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return dateText(Number(p.year),Number(p.month),Number(p.day));}
function create({timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone,now}={}){tzFormatter(timeZone);localDate(now,timeZone);return {schemaVersion:2,timeZone,nextId:1,lastTime:now,items:[],undo:null};}
function nextId(s,prefix){const n=s.nextId;need(positive(n),'ID_COUNTER');s.nextId=add(n,1);return prefix+n;}
function item(s,id){const v=s.items.find(x=>x.id===id);need(v,'ITEM_UNKNOWN');return v;}
function rule(i,id){const v=i.rules.find(x=>x.id===id);need(v,'RULE_UNKNOWN');return v;}
function name(x){need(typeof x==='string'&&x.trim().length>0,'NAME');return x.trim();}
function normalizeSlots(a){need(Array.isArray(a)&&a.length<=2&&Array.from(a).every(x=>x===null||safe(x)&&x<0),'SHORTCUTS_0_2_DEBIT');const v=Array.from(a);while(v.length&&v.at(-1)===null)v.pop();return v;}
function shortcutSlots(a){const slots=[null,null];for(const x of a)slots[x.slot-1]=x.amount;return normalizeSlots(slots);}
function shortcuts(s,a){return normalizeSlots(a).flatMap((x,k)=>x===null?[]:[{id:nextId(s,'a'),slot:k+1,amount:x}]);}
function spec(r){need(r&&['day','week','month','year'].includes(r.unit)&&positive(r.every)&&typeof r.resetBeforeCredit==='boolean','RULE');const p=parts(r.anchor);if(r.unit==='month'||r.unit==='year')need(p[2]<=28,'DAY_1_28');return {unit:r.unit,every:r.every,anchor:r.anchor,amount:amount(r.amount,'positive'),resetBeforeCredit:r.resetBeforeCredit};}
function occurrence(r,k){need(safe(k)&&k>=0,'OCCURRENCE');const [y,m,d]=parts(r.anchor);const n=k*r.every;need(safe(n),'PERIOD_OVERFLOW');if(r.unit==='month'||r.unit==='year'){const v=(y-1)*12+m-1+n*(r.unit==='year'?12:1);if(!safe(v)||v>=9999*12)return null;return dateText(Math.floor(v/12)+1,v%12+1,d);}const step=n*(r.unit==='week'?7:1);if(!safe(step)||step>3660000)return null;const t=new Date(date(y,m,d).getTime()+step*DAY);if(!Number.isFinite(t.getTime())||t.getUTCFullYear()>9999)return null;return dateText(t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate());}
function firstAfter(r,cutoff){if(r.anchor>cutoff)return 0;const [y,m,d]=parts(r.anchor),[Y,M,D]=parts(cutoff);let units;if(r.unit==='month')units=(Y-y)*12+M-m;else if(r.unit==='year')units=Y-y;else units=Math.floor((date(Y,M,D)-date(y,m,d))/DAY/(r.unit==='week'?7:1));let k=Math.max(0,Math.floor(units/r.every));let v=occurrence(r,k);while(v!==null&&v<=cutoff){k=add(k,1);v=occurrence(r,k);}return k;}
function newRule(s,i,r,now,old){const v=spec(r);const rev=old?add(old.revision,1):1;return {...v,id:old?old.id:nextId(s,'r'),revision:rev,effectiveAt:now,nextOccurrence:firstAfter(v,localDate(now,s.timeZone))};}
function ratio(R,B){amount(R);need(safe(B)&&B>=0,'BASELINE');const raw=B===0?null:R/B;return {R,B,ratio:raw,fill:B===0?(R>0?1:0):Math.max(0,Math.min(1,raw))};}
function totals(s){let R=0,B=0;for(const i of s.items){R=add(R,i.R);B=add(B,i.B);}return ratio(R,B);}
function validate(s){need(s&&s.schemaVersion===2&&positive(s.nextId)&&safe(s.lastTime)&&Array.isArray(s.items)&&s.items.length<=LIMIT,'STATE');localDate(s.lastTime,s.timeZone);const seen=new Set();function id(x,p){need(typeof x==='string'&&new RegExp('^'+p+'[1-9]\\d*$').test(x)&&positive(Number(x.slice(1)))&&Number(x.slice(1))<s.nextId&&!seen.has(x),'ID');seen.add(x);}
 for(const i of s.items){id(i.id,'i');name(i.name);amount(i.R);need(safe(i.B)&&i.B>=0&&positive(i.revision)&&Array.isArray(i.rules)&&Array.isArray(i.shortcuts),'ITEM_STATE');need(i.shortcuts.length<=2,'SHORTCUTS_0_2_DEBIT');let prevSlot=0;for(const a of i.shortcuts){id(a.id,'a');need(safe(a.amount)&&a.amount<0&&Number.isInteger(a.slot)&&a.slot>prevSlot&&a.slot<=2,'SHORTCUTS_0_2_DEBIT');prevSlot=a.slot;}need(!Object.prototype.hasOwnProperty.call(i,'undo'),'PER_ITEM_UNDO');for(const r of i.rules){id(r.id,'r');spec(r);need(positive(r.revision)&&safe(r.effectiveAt)&&r.effectiveAt<=s.lastTime&&safe(r.nextOccurrence)&&r.nextOccurrence===firstAfter(r,localDate(s.lastTime,s.timeZone)),'RULE_STATE');}}
 if(s.undo!==null){need(s.undo&&positive(s.undo.amount)&&Object.keys(s.undo).sort().join('|')==='amount|id|itemId'&&s.items.some(i=>i.id===s.undo.itemId),'UNDO_STATE');id(s.undo.id,'u');}
 totals(s);return s;}
// Gather due events from the committed cursor; group same item and local date.
// A skipped midnight is due on the first observed date at or beyond its nominal date.
function settleIn(s,now){localDate(now,s.timeZone);if(now<s.lastTime)return [];
 const today=localDate(now,s.timeZone),events=[];
 for(const i of s.items)for(const r of i.rules){let k=r.nextOccurrence;for(;;){const d=occurrence(r,k);if(d===null||d>today)break;need(events.length<MAX_EVENTS,'CATCHUP_LIMIT');events.push({itemId:i.id,ruleId:r.id,revision:r.revision,occurrence:k,date:d,amount:r.amount,reset:r.resetBeforeCredit,id:[i.id,r.id,r.revision,k].join('/')});k=add(k,1);}}
 events.sort((a,b)=>a.date.localeCompare(b.date)||a.itemId.localeCompare(b.itemId)||a.ruleId.localeCompare(b.ruleId));
 for(let k=0;k<events.length;){let j=k+1;while(j<events.length&&events[j].date===events[k].date&&events[j].itemId===events[k].itemId)j++;const group=events.slice(k,j),i=item(s,group[0].itemId);let sum=0;for(const e of group)sum=add(sum,e.amount);i.R=add(group.some(e=>e.reset)?0:i.R,sum);i.B=Math.max(0,i.R);if(s.undo?.itemId===i.id)s.undo=null;for(const e of group){const r=rule(i,e.ruleId);need(r.revision===e.revision&&r.nextOccurrence===e.occurrence,'CURSOR');r.nextOccurrence=add(r.nextOccurrence,1);}totals(s);k=j;}
 s.lastTime=now;return events;}
function settle(state,now){validate(state);const s=copy(state),events=settleIn(s,now);validate(s);return {state:s,events};}
// Pure transaction: any failure discards the clone, including due credits.
// M02 must persist the returned state and event cursor in one safe commit.
function apply(state,now,op){validate(state);need(op&&typeof op.type==='string','OP');need(safe(now)&&now>=state.lastTime,'CLOCK_ROLLBACK');const s=copy(state),events=settleIn(s,now);let i,r,resultId=null;
 switch(op.type){
 case 'addItem': {need(s.items.length<LIMIT,'ITEM_LIMIT');const R=amount(op.initial??0);i={id:nextId(s,'i'),name:name(op.name),R,B:Math.max(0,R),revision:1,shortcuts:shortcuts(s,op.shortcuts??[]),rules:[]};need(op.rules===undefined||Array.isArray(op.rules),'RULES');for(const x of op.rules??[])i.rules.push(newRule(s,i,x,now));s.items.push(i);resultId=i.id;break;}
 case 'editItem': i=item(s,op.itemId);if(op.name!==undefined)i.name=name(op.name);if(op.balance!==undefined){const b=amount(op.balance);if(b!==i.R){i.R=b;if(s.undo?.itemId===i.id)s.undo=null;}}if(op.shortcuts!==undefined){const slots=normalizeSlots(op.shortcuts);if(JSON.stringify(slots)!==JSON.stringify(shortcutSlots(i.shortcuts))){i.shortcuts=shortcuts(s,op.shortcuts);i.revision=add(i.revision,1);}}break;
 case 'reorder': need(Array.isArray(op.ids)&&op.ids.length===s.items.length&&new Set(op.ids).size===op.ids.length,'ORDER');s.items=op.ids.map(id=>item(s,id));break;
 case 'deleteItem': i=item(s,op.itemId);need(op.confirmed===true,'DELETE_CONFIRM');s.items=s.items.filter(x=>x.id!==i.id);if(s.undo?.itemId===i.id)s.undo=null;break;
 case 'adjust': i=item(s,op.itemId);i.R=add(i.R,amount(op.amount,'nonzero'));if(s.undo?.itemId===i.id)s.undo=null;break;
 // Manual credits are new allocations, not balance corrections. An explicit extra rule run
 // does not consume or modify any scheduled occurrence. Existing schema/cursor remains exact.
 case 'credit': i=item(s,op.itemId);i.R=add(i.R,amount(op.amount,'positive'));i.B=Math.max(0,i.R);if(s.undo?.itemId===i.id)s.undo=null;break;
 case 'triggerRule': i=item(s,op.itemId);r=rule(i,op.ruleId);need(op.confirmed===true&&op.ruleRevision===r.revision&&op.mode==='extra','RULE_TRIGGER_CONFIRM');i.R=add(r.resetBeforeCredit?0:i.R,r.amount);i.B=Math.max(0,i.R);if(s.undo?.itemId===i.id)s.undo=null;break;
 case 'action': i=item(s,op.itemId);need(op.revision===i.revision,'STALE_ACTION');{const a=i.shortcuts.find(x=>x.id===op.actionId);need(a,'ACTION_UNKNOWN');i.R=add(i.R,a.amount);s.undo={id:nextId(s,'u'),itemId:i.id,amount:-a.amount};}break;
 case 'undo': i=item(s,op.itemId);need(op.revision===i.revision,'STALE_ACTION');need(s.undo&&s.undo.itemId===i.id&&s.undo.id===op.undoId,'UNDO_UNAVAILABLE');i.R=add(i.R,s.undo.amount);s.undo=null;break;
 case 'addRule': i=item(s,op.itemId);r=newRule(s,i,op.rule,now);i.rules.push(r);resultId=r.id;break;
 case 'editRule': i=item(s,op.itemId);r=rule(i,op.ruleId);i.rules[i.rules.indexOf(r)]=newRule(s,i,op.rule,now,r);break;
 case 'deleteRule': i=item(s,op.itemId);r=rule(i,op.ruleId);i.rules=i.rules.filter(x=>x!==r);break;
 default: fail('OP_UNKNOWN');
 }
 validate(s);return {state:s,events,resultId};}
function view(s){validate(s);return {items:s.items.map(i=>({id:i.id,name:i.name,revision:i.revision,shortcuts:copy(i.shortcuts),...ratio(i.R,i.B)})),total:totals(s),undo:copy(s.undo)};}
module.exports=Object.freeze({VERSION,MAX_EVENTS,create,parseMoney,localDate,occurrence,settle,apply,view,validate});

},"./hash":(module,exports,require)=>{
"use strict";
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







module.exports=sha256Hex;

},"./storage":(module,exports,require)=>{
'use strict';
// M02 storage format 2. No network or runtime dependency besides injected local IO.
const E=require('./engine'), sha256=require('./hash');
const VERSION='2.0.0', SCHEMA=2, APP='moneywidget', FILE={state:'state.json',backup:'backup.json',pending:'transaction.json'};
const need=(v,m)=>{if(!v)throw Error(m)}, safe=Number.isSafeInteger, pos=n=>safe(n)&&n>0, clone=x=>JSON.parse(JSON.stringify(x));
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k.slice().sort().join('|');
const chan=x=>x==='official'||x==='test';
function utf8(s){const a=[];for(const c of s){let n=c.codePointAt(0);if(n<128)a.push(n);else if(n<2048)a.push(192|n>>6,128|n&63);else if(n<65536)a.push(224|n>>12,128|n>>6&63,128|n&63);else a.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|n&63)}return a}
function canonical(x){if(x===null||typeof x==='string'||typeof x==='boolean')return JSON.stringify(x);if(typeof x==='number'){need(safe(x),'NONINTEGER');return JSON.stringify(x)}if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';need(x&&typeof x==='object','INVALID_JSON');return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'}
const digest=x=>sha256(utf8(canonical(x)));
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function seal(body){return {body,sha256:digest(body)}}
function unseal(x){need(keys(x,['body','sha256'])&&hex(x.sha256)&&digest(x.body)===x.sha256,'INTEGRITY');return x.body}
function split(s){E.validate(s);return {settings:{timeZone:s.timeZone,nextId:s.nextId,items:s.items.map(i=>({id:i.id,name:i.name,revision:i.revision,shortcuts:clone(i.shortcuts),rules:i.rules.map(({nextOccurrence,...r})=>r)}))},dynamic:{lastTime:s.lastTime,undo:clone(s.undo),items:s.items.map(i=>({id:i.id,R:i.R,B:i.B,cursors:i.rules.map(r=>({id:r.id,revision:r.revision,nextOccurrence:r.nextOccurrence}))}))}}}
function join(settings,dynamic){need(keys(settings,['timeZone','nextId','items'])&&keys(dynamic,['lastTime','undo','items'])&&Array.isArray(settings.items)&&Array.isArray(dynamic.items)&&settings.items.length===dynamic.items.length,'STATE_SHAPE');const items=settings.items.map((i,k)=>{const d=dynamic.items[k];need(keys(i,['id','name','revision','shortcuts','rules'])&&keys(d,['id','R','B','cursors'])&&d.id===i.id&&Array.isArray(i.rules)&&Array.isArray(i.shortcuts)&&Array.isArray(d.cursors)&&i.rules.length===d.cursors.length,'ITEM_SHAPE');need(i.shortcuts.every(a=>keys(a,['id','slot','amount'])),'SHORTCUT_SHAPE');return {...i,R:d.R,B:d.B,rules:i.rules.map((r,j)=>{const c=d.cursors[j];need(keys(r,['id','revision','effectiveAt','unit','every','anchor','amount','resetBeforeCredit'])&&keys(c,['id','revision','nextOccurrence'])&&c.id===r.id&&c.revision===r.revision,'CURSOR_SHAPE');return {...r,nextOccurrence:c.nextOccurrence}})}});return E.validate({schemaVersion:2,timeZone:settings.timeZone,nextId:settings.nextId,lastTime:dynamic.lastTime,undo:dynamic.undo,items})}
function envelope(s,ch,gen,prev,receipt){return seal({schema:'mw-local/v2',schemaVersion:SCHEMA,appId:APP,channel:ch,generation:gen,previous:prev,...split(s),receipt})}
function decode(x,ch){const b=unseal(x);need(keys(b,['schema','schemaVersion','appId','channel','generation','previous','settings','dynamic','receipt'])&&b.schema==='mw-local/v2'&&b.schemaVersion===2,'UNSUPPORTED_SCHEMA');need(b.appId===APP&&b.channel===ch&&pos(b.generation),'OWNER');need(b.generation===1?b.previous===null:hex(b.previous),'LINEAGE');const r=b.receipt;if(r!==null){need(keys(r,['base','request','resultId'])&&pos(r.base)&&r.base===b.generation-1&&hex(r.request)&&(r.resultId===null||typeof r.resultId==='string'),'RECEIPT')}return {x,b,state:join(b.settings,b.dynamic)}}
function journal(from,next){return seal({schema:'mw-transaction/v2',from:from?from.x.sha256:null,next:next.x})}
function readJournal(x,ch){const b=unseal(x);need(keys(b,['schema','from','next'])&&b.schema==='mw-transaction/v2'&&(b.from===null||hex(b.from)),'TRANSACTION');const next=decode(b.next,ch);need(next.b.previous===b.from&&(b.from===null)===(next.b.generation===1),'TRANSACTION_LINEAGE');return {from:b.from,next}}
function compatible(version,range){return version===SCHEMA&&!!range&&pos(range.readMin)&&pos(range.readMax)&&pos(range.write)&&range.readMin===SCHEMA&&range.readMax===SCHEMA&&range.write===SCHEMA}
function store(io,{channel,assertLock,compat={readMin:2,readMax:2,write:2}}){need(chan(channel),'CHANNEL');const lock=()=>{need(typeof assertLock==='function','LOCK_REQUIRED');assertLock()};const known=Object.values(FILE);let busy=false;
 function list(){const a=io.list();need(Array.isArray(a)&&a.every(x=>known.includes(x)),'UNKNOWN_DATA');return a}
 const exists=n=>io.exists(n);function parse(n){return JSON.parse(io.read(n))}
 function get(n){return decode(parse(n),channel)}
 function inspect(){list();if(exists(FILE.pending))throw Error('RECOVERY_REQUIRED');if(!exists(FILE.state)){need(!exists(FILE.backup),'MISSING_STATE');return null}const c=get(FILE.state);need(compatible(c.b.schemaVersion,compat),'DATA_COMPAT');if(c.b.generation===1){need(!exists(FILE.backup),'UNEXPECTED_BACKUP')}else{need(exists(FILE.backup),'MISSING_BACKUP');const b=get(FILE.backup);need(b.x.sha256===c.b.previous&&b.b.generation===c.b.generation-1,'BACKUP_LINEAGE')}return c}
 function write(n,x){lock();io.write(n,canonical(x));lock();need(canonical(parse(n))===canonical(x),'WRITE_READBACK')}
 function remove(n){lock();io.remove(n);lock();need(!exists(n),'CLEANUP')}
 function exact(n,x){try{return exists(n)&&canonical(parse(n))===canonical(x)}catch(_){return false}}
 function finish(from,next){if(from&&!exact(FILE.backup,from.x))write(FILE.backup,from.x);if(!exact(FILE.state,next.x))write(FILE.state,next.x);lock();need(get(FILE.state).x.sha256===next.x.sha256,'STATE_READBACK');if(from)need(get(FILE.backup).x.sha256===from.x.sha256,'BACKUP_READBACK');remove(FILE.pending);return inspect()}
 function commit(from,next){lock();const actual=inspect();need((actual?.x.sha256??null)===(from?.x.sha256??null),'BASE_CHANGED');need(next.b.generation===(from?from.b.generation+1:1),'GENERATION');write(FILE.pending,journal(from,next));return finish(from,next)}
 function exclusive(f){need(!busy,'BUSY');busy=true;try{lock();return f()}finally{busy=false}}
 const output=(c,status,resultId=null)=>({status,generation:c.b.generation,view:E.view(c.state),state:clone(c.state),resultId});
 function initialize({now,timeZone,imported}={}){return exclusive(()=>{const c=inspect();if(c)return output(c,'EXISTING');need(compatible(SCHEMA,compat),'DATA_COMPAT');return output(commit(null,decode(envelope(imported===undefined?E.create({now,timeZone}):E.validate(clone(imported)),channel,1,null,null),channel)),'INITIALIZED')})}
 function read(){return exclusive(()=>{const c=inspect();need(c,'NOT_INITIALIZED');return output(c,'READ')})}
 function health(){try{const c=inspect();return {healthy:true,compatible:compatible(c?.b.schemaVersion??SCHEMA,compat),empty:c===null}}catch(e){return {healthy:false,compatible:false,error:String(e.message)}}}
 function advance(now){return exclusive(()=>{const c=inspect();need(c,'NOT_INITIALIZED');const s=c.state;need(safe(now),'TIME');if(now<s.lastTime)return output(c,'CLOCK_ROLLBACK');if(E.localDate(now,s.timeZone)===E.localDate(s.lastTime,s.timeZone))return output(c,'UNCHANGED');const a=E.settle(s,now);const n=decode(envelope(a.state,channel,c.b.generation+1,c.x.sha256,null),channel);return output(commit(c,n),'SETTLED')})}
 function transact(request,now){return exclusive(()=>{const c=inspect();need(c,'NOT_INITIALIZED');need(keys(request,['appId','channel','generation','operation'])&&request.appId===APP&&request.channel===channel&&pos(request.generation),'REQUEST');const op=request.operation;need(op&&['addItem','editItem','reorder','deleteItem','adjust','credit','triggerRule','action','undo','addRule','editRule','deleteRule'].includes(op.type),'OP');if(op.type==='credit')need(keys(op,['type','itemId','amount']),'CREDIT_FIELDS');if(op.type==='triggerRule')need(keys(op,['type','itemId','ruleId','ruleRevision','mode','confirmed']),'TRIGGER_FIELDS');if(op.type==='action')need(keys(op,['type','itemId','actionId','revision']),'ACTION_FIELDS');if(op.type==='undo')need(keys(op,['type','itemId','undoId','revision']),'ACTION_FIELDS');const req=digest(request);const r=c.b.receipt;if(r&&r.base===request.generation&&r.request===req)return output(c,'ALREADY_COMMITTED_RELOAD',r.resultId);need(request.generation===c.b.generation,'STALE_GENERATION');const a=E.apply(c.state,now,op);const n=decode(envelope(a.state,channel,c.b.generation+1,c.x.sha256,{base:c.b.generation,request:req,resultId:a.resultId}),channel);return output(commit(c,n),'COMMITTED',a.resultId)})}
 function recover(){return exclusive(()=>{list();if(!exists(FILE.pending)){const c=inspect();need(c,'NOT_INITIALIZED');return output(c,'NO_RECOVERY')}const j=readJournal(parse(FILE.pending),channel),n=j.next;need(compatible(n.b.schemaVersion,compat),'DATA_COMPAT');let c=null,b=null;try{if(exists(FILE.state))c=get(FILE.state)}catch(_){}try{if(exists(FILE.backup))b=get(FILE.backup)}catch(_){}
 if(j.from===null){need(!exists(FILE.backup)&&(!c||c.x.sha256===n.x.sha256),'RECOVERY_CONFLICT');return output(finish(null,n),'RECOVERED_FORWARD')}
 const predecessor=x=>x&&x.x.sha256===j.from&&x.b.generation===n.b.generation-1;
 if(c&&c.x.sha256===n.x.sha256){need(predecessor(b),'RECOVERY_BACKUP');return output(finish(b,n),'RECOVERED_FORWARD')}
 if(c){need(predecessor(c),'RECOVERY_CONFLICT');if(b)need(b.x.sha256===c.x.sha256||b.x.sha256===c.b.previous&&b.b.generation===c.b.generation-1,'RECOVERY_BACKUP_CONFLICT');return output(finish(c,n),'RECOVERED_FORWARD')}
 need(predecessor(b),'RECOVERY_UNPROVEN');return output(finish(b,n),'RECOVERED_FORWARD')})}
 return Object.freeze({initialize,read,health,advance,transact,recover})
}
// The v2 runtime never interprets legacy bytes as active state. A verified, read-only
// one-time import creates a new namespace; old files are not moved, changed or removed.
const LEGACY=['state.json','backup.json','transaction.json'], START='schema2-start.json', DONE='schema2-ready.json', DIR='v2';
function legacyState(io,ch){
 need(io.exists('state.json')&&!io.exists('transaction.json'),'LEGACY_PENDING_OR_MISSING');
 function readOld(n){const b=unseal(JSON.parse(io.read(n)));need(keys(b,['schema','schemaVersion','appId','channel','generation','previous','settings','dynamic','receipt'])&&b.schema==='mw-local/v1'&&b.schemaVersion===1&&b.appId===APP&&b.channel===ch&&pos(b.generation),'LEGACY_IDENTITY');need(b.generation===1?b.previous===null:hex(b.previous),'LEGACY_LINEAGE');if(b.receipt!==null)need(keys(b.receipt,['base','request','resultId'])&&b.receipt.base===b.generation-1&&hex(b.receipt.request)&&(b.receipt.resultId===null||typeof b.receipt.resultId==='string'),'LEGACY_RECEIPT');
  const a=clone(b.settings),d=clone(b.dynamic);need(keys(a,['timeZone','nextId','items'])&&keys(d,['lastTime','items'])&&Array.isArray(a.items)&&Array.isArray(d.items)&&a.items.length===d.items.length,'LEGACY_SHAPE');
  const all=new Set();const checkId=(id,p)=>{need(typeof id==='string'&&new RegExp('^'+p+'[1-9]\\d*$').test(id)&&pos(Number(id.slice(1)))&&Number(id.slice(1))<a.nextId&&!all.has(id),'LEGACY_ID');all.add(id)};
  for(let k=0;k<a.items.length;k++){const i=a.items[k],v=d.items[k];need(keys(i,['id','name','revision','shortcuts','rules'])&&keys(v,['id','R','B','cursors'])&&i.id===v.id&&Array.isArray(i.shortcuts)&&i.shortcuts.length>=2&&i.shortcuts.length<=4&&i.shortcuts.some(x=>x.amount>0)&&i.shortcuts.some(x=>x.amount<0)&&Array.isArray(i.rules),'LEGACY_SHAPE');checkId(i.id,'i');for(const x of i.shortcuts){need(keys(x,['id','amount'])&&safe(x.amount)&&x.amount!==0,'LEGACY_SHORTCUT');checkId(x.id,'a')}for(const r of i.rules)checkId(r.id,'r');const negatives=i.shortcuts.filter(x=>x.amount<0);need(negatives.length<=2,'LEGACY_SELECT_DEBITS_REQUIRED');need(pos(i.revision)&&safe(i.revision+1),'LEGACY_REVISION');i.shortcuts=negatives.map((x,k)=>({...x,slot:k+1}));i.revision++;}
  return {body:b,state:join(a,{...d,undo:null}),hash:digest(b)};
 }
 const c=readOld('state.json');if(c.body.generation===1)need(!io.exists('backup.json'),'LEGACY_LINEAGE');else{need(io.exists('backup.json'),'LEGACY_LINEAGE');const b=readOld('backup.json');need(b.hash===c.body.previous&&b.body.generation===c.body.generation-1,'LEGACY_LINEAGE');}
 return {state:c.state,hash:c.hash};
}
function nativeStore(context,compat={readMin:2,readMax:2,write:2}){
 need(context&&context.appId===APP&&chan(context.channel),'CONTEXT');const fm=FileManager.local(),j=(a,b)=>fm.joinPath(a,b),slot=j(j(j(j(fm.documentsDirectory(),'SAM-R2'),context.channel),'apps'),APP),root=j(slot,'data'),dir=j(root,DIR),mark=j(root,START),done=j(root,DONE),ch=context.channel;need(context.dataRoot===root&&fm.fileExists(slot)&&fm.isDirectory(slot)&&fm.fileExists(root)&&fm.isDirectory(root),'ROOT');const o=JSON.parse(fm.readString(j(slot,'owner.json')));need(keys(o,['schema','channel','appId'])&&o.schema==='sam-r2-owner/v1'&&o.channel===ch&&o.appId===APP,'OWNER');
 const lock=()=>{need(typeof context.assertLock==='function','LOCK_REQUIRED');context.assertLock()};
 const ioAt=(base,allowed)=>{const p=n=>{need(allowed.includes(n),'FILE');return j(base,n)};return {list:()=>fm.fileExists(base)?fm.listContents(base):[],exists:n=>fm.fileExists(p(n)),read:n=>{need(!fm.isDirectory(p(n)),'FILE_TYPE');return fm.readString(p(n))},write:(n,s)=>{lock();need(fm.isDirectory(base),'ROOT');fm.writeString(p(n),s)},remove:n=>{lock();need(!fm.isDirectory(p(n)),'FILE_TYPE');fm.remove(p(n))}}};
 const old=ioAt(root,LEGACY),io=ioAt(dir,Object.values(FILE)),active=store(io,{channel:ch,compat,assertLock:context.assertLock});
 function initial(m){const names=fm.listContents(root);let imported;if(m.source!==null){const l=legacyState(old,ch);need(l.hash===m.source,'MIGRATION_SOURCE_CHANGED');imported=l.state}else need(!names.some(n=>LEGACY.includes(n)),'UNEXPECTED_LEGACY');const state=imported??E.create({now:m.now,timeZone:m.timeZone});need(envelope(state,ch,1,null,null).sha256===m.initial,'INITIAL_INTENT_CHANGED');return state}
 function marker(p){need(!fm.isDirectory(p),'MARKER_TYPE');return unseal(JSON.parse(fm.readString(p)))}
 function status(){need(compatible(2,compat),'DATA_COMPAT');const names=fm.listContents(root);need(names.every(n=>[...LEGACY,START,DONE,DIR].includes(n)),'UNKNOWN_DATA');
  if(fm.fileExists(mark)){const m=marker(mark);need(keys(m,['schema','appId','channel','source','now','timeZone','initial'])&&m.schema==='mw-schema2-start/v2'&&m.appId===APP&&m.channel===ch&&(m.source===null||hex(m.source))&&safe(m.now)&&typeof m.timeZone==='string'&&hex(m.initial),'START_MARKER');
   if(fm.fileExists(done)){const d=marker(done);need(keys(d,['schema','intent'])&&d.schema==='mw-schema2-ready/v1'&&d.intent===digest(m),'READY_MARKER');need(fm.fileExists(dir)&&fm.isDirectory(dir)&&fm.listContents(dir).length>0,'V2_INITIALIZATION_INTERRUPTED');return {mode:'active',health:active.health()};}
   const state=initial(m);if(fm.fileExists(dir)){need(fm.isDirectory(dir),'ROOT');const ns=fm.listContents(dir);need(ns.every(n=>[FILE.state,FILE.pending].includes(n)),'INITIALIZATION_CONFLICT');if(io.exists(FILE.state)){const c=decode(JSON.parse(io.read(FILE.state)),ch);need(c.x.sha256===m.initial&&c.b.generation===1,'INITIALIZATION_CONFLICT')}if(io.exists(FILE.pending)){const j=readJournal(JSON.parse(io.read(FILE.pending)),ch);need(j.from===null&&j.next.x.sha256===m.initial,'INITIALIZATION_CONFLICT')}}
   return {mode:'resume',m,state,health:{healthy:true,compatible:true,empty:m.source===null,migrationRequired:m.source!==null,resumeRequired:true}};
  }
  need(!fm.fileExists(dir)&&!fm.fileExists(done),'UNMARKED_V2');if(names.length){const l=legacyState(old,ch);return {mode:'legacy',legacy:l,health:{healthy:true,compatible:true,empty:false,migrationRequired:true}};}return {mode:'fresh',health:{healthy:true,compatible:true,empty:true}};
 }
 function health(){try{return status().health}catch(e){return {healthy:false,compatible:false,error:String(e.message)}}}
 function writeMarker(p,m){lock();need(!fm.fileExists(p),'MARKER_EXISTS');const x=seal(m);fm.writeString(p,canonical(x));lock();need(canonical(JSON.parse(fm.readString(p)))===canonical(x),'MARKER_READBACK')}
 function prepare({now,migrate=false,timeZone}={}){lock();let x=status();if(x.mode==='active'){need(x.health.healthy&&x.health.compatible,'DATA_HEALTH_STOP');return active.read()}need(!!x.health.migrationRequired===migrate,'MIGRATION_CONFIRM_REQUIRED');if(x.mode!=='resume'){const state=x.legacy?.state??E.create({now,timeZone});const m={schema:'mw-schema2-start/v2',appId:APP,channel:ch,source:x.legacy?.hash??null,now:state.lastTime,timeZone:state.timeZone,initial:envelope(state,ch,1,null,null).sha256};writeMarker(mark,m);x=status()}
  if(!fm.fileExists(dir)){lock();fm.createDirectory(dir,false);lock()}const v=io.exists(FILE.pending)?active.recover():active.initialize({imported:x.state});lock();need(v.generation===1&&decode(JSON.parse(io.read(FILE.state)),ch).x.sha256===x.m.initial,'INITIAL_READBACK');writeMarker(done,{schema:'mw-schema2-ready/v1',intent:digest(x.m)});return active.read();}
 function use(method){return (...args)=>{lock();const x=status();need(x.mode==='active','INITIALIZATION_REQUIRED');return active[method](...args)}}
 return Object.freeze({health,prepare,read:use('read'),advance:use('advance'),transact:use('transact'),recover:use('recover')});
}
function nativeHealth(ctx){try{need(ctx&&ctx.component==='app'&&ctx.packageId===APP&&ctx.api===1&&ctx.readOnly===true,'HEALTH_CONTEXT');return nativeStore({appId:ctx.packageId,channel:ctx.channel,dataRoot:ctx.dataRoot},ctx.compat??{readMin:2,readMax:2,write:2}).health()}catch(e){return {healthy:false,compatible:false,error:String(e.message)}}}
module.exports=Object.freeze({VERSION,SCHEMA,FILE,store,nativeStore,nativeHealth,legacyState,canonical,digest,compatible});

},"./gui":(module,exports,require)=>{
'use strict';
const E=require('./engine');
const check=(v,m)=>{if(!v)throw Error(m)};
const money=n=>{check(Number.isSafeInteger(n),'MONEY');let s=String(Math.abs(n)).padStart(3,'0');return (n<0?'-':'')+s.slice(0,-2)+(s.endsWith('00')?'':'.'+s.slice(-2))};
function debitFields(a){check(Array.isArray(a)&&a.length===2&&a.every(x=>typeof x==='string'),'DEBIT_FIELDS');const slots=a.map(x=>{if(x.trim()==='')return null;const n=E.parseMoney(x.trim());check(n>0,'DEBIT_POSITIVE');return -n});while(slots.length&&slots.at(-1)===null)slots.pop();return slots}
function ruleFields(f){check(f&&['day','week','month','year'].includes(f.unit)&&typeof f.every==='string'&&/^[1-9]\d*$/.test(f.every)&&Number.isSafeInteger(Number(f.every))&&typeof f.reset==='boolean','RULE_FIELDS');const amount=E.parseMoney(f.amount.trim());check(amount>0,'CREDIT_AMOUNT');const rule={amount,unit:f.unit,every:Number(f.every),anchor:f.anchor,resetBeforeCredit:f.reset};check(E.occurrence(rule,0)!==null,'RULE_DATE');if(['month','year'].includes(rule.unit))check(Number(rule.anchor.slice(-2))<=28,'DAY_1_28');return rule}
function operation(message,snap){check(message&&message.generation===snap.generation,'STALE_FORM');const f=message.fields||{},i=snap.state.items.find(x=>x.id===message.itemId);switch(message.kind){
 case 'addItem':return {type:'addItem',name:f.name,initial:E.parseMoney(f.balance.trim()),shortcuts:debitFields(f.debits)};
 case 'editItem':check(i,'ITEM_UNKNOWN');return {type:'editItem',itemId:i.id,name:f.name,balance:E.parseMoney(f.balance.trim()),shortcuts:debitFields(f.debits)};
 case 'reorder':{check(i&&[1,-1].includes(f.delta),'ORDER');const ids=snap.state.items.map(x=>x.id),a=ids.indexOf(i.id),b=a+f.delta;check(b>=0&&b<ids.length,'ORDER');[ids[a],ids[b]]=[ids[b],ids[a]];return {type:'reorder',ids}}
 case 'deleteItem':check(i&&f.confirmed===true,'DELETE_CONFIRM');return {type:'deleteItem',itemId:i.id,confirmed:true};
 case 'credit':{check(i&&typeof f.amount==='string','CREDIT_FIELDS');const amount=E.parseMoney(f.amount.trim());check(amount>0,'CREDIT_AMOUNT');return {type:'credit',itemId:i.id,amount}}
 case 'triggerRule':{const r=i?.rules.find(x=>x.id===message.ruleId);check(r&&f.confirmed===true&&f.mode==='extra'&&f.ruleRevision===r.revision,'RULE_TRIGGER_CONFIRM');return {type:'triggerRule',itemId:i.id,ruleId:r.id,ruleRevision:r.revision,mode:'extra',confirmed:true}}
 case 'debit':{const a=i?.shortcuts.find(x=>x.id===f.actionId);check(a&&f.revision===i.revision,'STALE_ACTION');return {type:'action',itemId:i.id,revision:i.revision,actionId:a.id}}
 case 'undo':check(i&&snap.state.undo?.itemId===i.id&&f.undoId===snap.state.undo.id&&f.revision===i.revision,'UNDO_UNAVAILABLE');return {type:'undo',itemId:i.id,revision:i.revision,undoId:f.undoId};
 case 'addRule':check(i,'ITEM_UNKNOWN');return {type:'addRule',itemId:i.id,rule:ruleFields(f)};
 case 'editRule':check(i&&i.rules.some(r=>r.id===message.ruleId),'RULE_UNKNOWN');return {type:'editRule',itemId:i.id,ruleId:message.ruleId,rule:ruleFields(f)};
 case 'deleteRule':check(i&&i.rules.some(r=>r.id===message.ruleId)&&f.confirmed===true,'DELETE_CONFIRM');return {type:'deleteRule',itemId:i.id,ruleId:message.ruleId};
 default:throw Error('GUI_OPERATION');}}
// Explicit allow-list bridge. The HTML is wholly local, with no remote resources or scripts.
function page(snapshot,channel){const json=JSON.stringify({snapshot,channel}).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; connect-src 'none'"><title>MoneyWidget</title><style>
:root{color-scheme:light dark;--bg:#fff;--card:#f2f3f5;--fg:#1c1c1e;--muted:#68686e;--line:#e5e5ea;--blue:#1767c2;--danger:#b32635}@media(prefers-color-scheme:dark){:root{--bg:#151517;--card:#27272a;--fg:#f5f5f7;--muted:#b0b0b6;--line:#3a3a3c;--blue:#8cbfff;--danger:#ff999e}}*{box-sizing:border-box}body{margin:0;padding:16px 20px 24px;background:var(--bg);color:var(--fg);font:16px -apple-system,BlinkMacSystemFont,sans-serif;max-width:600px;margin-inline:auto}header{padding:8px 0 14px}h1{font-size:25px;margin:0}h2{font-size:19px;margin:8px 0 12px}p{margin:6px 0}small,.muted,label{color:var(--muted)}small{font-size:12px}.card{padding:12px 0;margin:0;border-bottom:1px solid var(--line)}.total{font-size:32px;font-weight:650;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.row{display:flex;align-items:center;gap:8px;justify-content:space-between;flex-wrap:wrap}.row strong{overflow-wrap:anywhere}.itemname{flex:1;min-width:0}.buttons{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.buttons button{flex:1;min-width:64px}button,input,select{font:inherit;color:var(--fg);border:0;border-radius:10px;background:var(--card);padding:10px 12px;min-height:44px}button{cursor:pointer}button.primary{color:var(--blue);font-weight:600}button.plain{background:transparent;color:var(--blue);padding:6px 8px}button.danger{color:var(--danger)}button:disabled{opacity:.4}label{display:block;margin:12px 0 5px}input:not([type=checkbox]),select{width:100%}input[type=checkbox]{min-height:0;width:20px;height:20px;vertical-align:middle}nav{position:sticky;bottom:0;padding:10px 0;background:var(--bg);display:flex;gap:8px;justify-content:space-between}nav button{flex:1}.error{color:var(--danger);overflow-wrap:anywhere}.hint{font-size:13px;line-height:1.4}.number{font-variant-numeric:tabular-nums;font-weight:650}.track{height:4px;background:var(--line);border-radius:4px;overflow:hidden;margin:7px 0}.fill{height:100%;background:var(--blue);border-radius:4px}dialog{color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:14px;max-width:90%;padding:18px}dialog::backdrop{background:#0008}.menu{margin-top:8px}.menu summary{cursor:pointer;color:var(--muted);min-height:36px;display:flex;align-items:center;justify-content:flex-end;list-style:none}.menu summary::-webkit-details-marker{display:none}.menu[open] summary{color:var(--blue)}#notice:empty{display:none}#notice{font-size:13px;margin:6px 0}.toolbar{display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:14px}.toolbar button{flex:1}
</style></head><body><header><h1>MoneyWidget</h1><small id="channel"></small></header><div id="notice" role="status" aria-live="polite">正在載入測試帳本…</div><main id="main"><p>正在初始化 MoneyWidget 管理介面。</p></main><script>
'use strict';const initial=${json};let snap=initial.snapshot, pending=false, handler=null, queued=null;const main=document.getElementById('main'),notice=document.getElementById('notice');window.mwReady=false;window.addEventListener('error',()=>{window.mwReady=false;notice.className='error';notice.textContent='管理介面初始化失敗，請關閉並回報。'});document.getElementById('channel').textContent=initial.channel==='test'?'隔離測試｜勿輸入真實財務資料':'正式環境';
const node=(tag,t,cls)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x};function add(p,...xs){p.append(...xs);return p}function clear(){main.replaceChildren()}function fmt(n){let s=String(Math.abs(n)).padStart(3,'0');return(n<0?'-':'')+s.slice(0,-2)+(s.endsWith('00')?'':'.'+s.slice(-2))}const display=n=>fmt(n).replace(/\\B(?=(\\d{3})+(?!\\d))/g,',');const item=id=>snap.state.items.find(x=>x.id===id);
function btn(label,fn,cls='',disabled=false){const x=node('button',label,cls);x.type='button';x.disabled=disabled;x.onclick=()=>{if(!pending)fn()};return x}function card(){return node('section',undefined,'card')}function message(kind,fields={},itemId,ruleId){if(pending)return;pending=true;notice.textContent='處理中…';const m={kind,fields,generation:snap.generation,itemId,ruleId};if(handler){const h=handler;handler=null;h(m)}else queued=m;}
window.mwTake=cb=>{if(queued){const m=queued;queued=null;cb(m)}else handler=cb};window.mwTakeString=()=>{if(!queued)return "";const m=queued;queued=null;return JSON.stringify(m)};window.mwResult=r=>{pending=false;if(r.snapshot)snap=r.snapshot;notice.className=r.ok?'muted':'error';notice.textContent=r.message||'';home();if(r.stop){pending=true;for(const b of main.querySelectorAll('button'))b.disabled=true}};
function home(){clear();const t=card(),head=node('div',undefined,'row'),balance=node('div');add(balance,node('small','總剩餘'),node('div','$'+display(snap.view.total.R),'total'));add(head,balance,btn('↻',()=>message('refresh'),'plain'));if(snap.state.undo){const u=snap.state.undo,i=item(u.itemId);head.append(btn('復原',()=>message('undo',{undoId:u.id,revision:i.revision},i.id),'plain'))}t.append(head);main.append(t);for(const [index,i] of snap.state.items.entries()){const c=card(),r=node('div',undefined,'row');add(r,node('strong',i.name,'itemname'),node('strong','$'+display(i.R),'number'));const track=node('div',undefined,'track'),fill=node('div',undefined,'fill');const v=snap.view.items.find(x=>x.id===i.id);fill.style.width=(Math.max(0,Math.min(1,v.fill))*100)+'%';track.append(fill);add(c,r,track);if(i.shortcuts.length){const b=node('div',undefined,'buttons');for(const a of i.shortcuts)b.append(btn('−'+display(-a.amount),()=>message('debit',{actionId:a.id,revision:i.revision},i.id)));c.append(b)}const menu=node('details',undefined,'menu'),summary=node('summary','更多 ⋯'),b=node('div',undefined,'buttons');add(b,btn('編輯',()=>edit(i.id)),btn('手動入帳',()=>credit(i.id)),btn('上移',()=>message('reorder',{delta:-1},i.id),'',index===0),btn('下移',()=>message('reorder',{delta:1},i.id),'',index===snap.state.items.length-1));add(menu,summary,b);c.append(menu);main.append(c)}const tools=node('div',undefined,'toolbar');tools.append(btn('＋ 新增預算項目',()=>edit(null),'primary',snap.state.items.length>=12));main.append(tools)}
function ask(text,yes){const d=node('dialog'),p=node('p',text),b=node('div',undefined,'buttons');add(b,btn('取消',()=>{d.close();d.remove()}),btn('確認',()=>{d.close();d.remove();yes()},'danger'));add(d,p,b);document.body.append(d);d.addEventListener('cancel',()=>d.remove(),{once:true});d.showModal()}
function field(p,label,value,type='text'){const id='f'+Math.random().toString(36).slice(2),l=node('label',label),x=node('input');l.htmlFor=id;x.id=id;x.type=type;x.value=value;x.autocomplete='off';if(type==='text'&&label.includes('金額')||label.includes('餘額')||label.includes('扣款'))x.inputMode='decimal';add(p,l,x);return x}
function credit(id){const i=item(id);if(!i)return home();clear();const c=card();add(c,node('h2','手動入帳 · '+i.name),node('p','增加可用餘額並更新滿格基準；不變更定期入帳規則。','hint muted'));const a=field(c,'入帳金額','','text');add(c,btn('取消',home),btn('確認入帳',()=>ask('確認新增此筆入帳？',()=>message('credit',{amount:a.value},id)),'primary'));main.append(c)}
function edit(id){clear();const i=id?item(id):null;if(id&&!i){home();return}const c=card();add(c,node('h2',i?'編輯預算':'新增預算'));const n=field(c,'項目名稱',i?i.name:''),b=field(c,'目前餘額',i?fmt(i.R):'0'),first=i?.shortcuts.find(a=>a.slot===1),second=i?.shortcuts.find(a=>a.slot===2),d1=field(c,'扣款 1（選填）',first?fmt(-first.amount):''),d2=field(c,'扣款 2（選填）',second?fmt(-second.amount):'');const orig=[n.value,b.value,d1.value,d2.value],dirty=()=>[n.value,b.value,d1.value,d2.value].some((v,k)=>v!==orig[k]),leave=fn=>dirty()?ask('放棄未儲存的編輯？',fn):fn();add(c,node('p','輸入正數扣款金額；空白不顯示。修改餘額會清除該項復原資訊。','hint muted'));main.append(c);const nav=node('nav');add(nav,btn('取消',()=>leave(home)),btn('儲存',()=>message(i?'editItem':'addItem',{name:n.value,balance:b.value,debits:[d1.value,d2.value]},id),'primary'));main.append(nav);if(i){const rr=card();add(rr,node('h2','入帳規則'),node('p','管理規則前請先儲存或取消本頁變更。','hint muted'));for(const r of i.rules){const q=node('div',undefined,'row');add(q,node('span',fmt(r.amount)+' 元 · 每 '+r.every+' '+({day:'日',week:'週',month:'月',year:'年'})[r.unit]+' · '+r.anchor+(r.resetBeforeCredit?' · 重置':'')),btn('編輯',()=>leave(()=>ruleEdit(i.id,r.id))),btn('額外執行一次',()=>leave(()=>ask('額外入帳 '+fmt(r.amount)+' 元'+(r.resetBeforeCredit?'；將先清空此項餘額':'')+'。原定期排程不變，到期仍會入帳。確定？',()=>message('triggerRule',{mode:'extra',confirmed:true,ruleRevision:r.revision},i.id,r.id)))));rr.append(q)}rr.append(btn('＋ 新增入帳規則',()=>leave(()=>ruleEdit(i.id,null))));main.append(rr);main.append(btn('刪除項目',()=>ask('刪除「'+i.name+'」及其所有規則？',()=>message('deleteItem',{confirmed:true},i.id)),'danger'))}}
function ruleEdit(id,rid){clear();const i=item(id),r=i.rules.find(x=>x.id===rid),c=card();add(c,node('h2',r?'編輯入帳規則':'新增入帳規則'));const a=field(c,'入帳金額',r?fmt(r.amount):''),e=field(c,'每 N 個週期',r?String(r.every):'1'),sel=node('select');for(const [k,t] of Object.entries({day:'日',week:'週',month:'月',year:'年'})){const o=node('option',t);o.value=k;sel.append(o)}sel.value=r?r.unit:'month';add(c,node('label','週期'),sel);const dt=field(c,'起始日期',r?r.anchor:snap.date,'date'),l=node('label',''),ck=node('input');ck.type='checkbox';ck.checked=!!r?.resetBeforeCredit;add(l,ck,node('span',' 入帳前重置餘額'));add(c,l,node('p','月／年週期只接受 1–28 日；規則生效當日不補登。','hint muted'));main.append(c);const nav=node('nav');add(nav,btn('取消',()=>edit(id)),btn('儲存',()=>message(r?'editRule':'addRule',{amount:a.value,every:e.value,unit:sel.value,anchor:dt.value,reset:ck.checked},id,rid),'primary'));main.append(nav);if(r)main.append(btn('刪除規則',()=>ask('只停止未來入帳，確定刪除？',()=>message('deleteRule',{confirmed:true},id,rid)),'danger'))}home();notice.textContent='';window.mwReady=true;
</script></body></html>`}
// Bridge is injectable for desktop tests. A closed WebView cannot initiate a new transaction.
async function manage(session,webFactory=()=>new WebView(),nativeWait=null){
 let snapshot=await session.snapshot();const w=webFactory();const ready="window.mwReady === true && document.getElementById('main').children.length > 0";const bounded=(work,stage)=>nativeWait?Promise.race([Promise.resolve().then(work),nativeWait(4000).then(()=>{throw Error(stage+'_TIMEOUT')})]):Promise.resolve().then(work);await bounded(()=>w.loadHTML(page(snapshot,session.channel)),'GUI_LOAD');if(nativeWait)check(await bounded(()=>w.evaluateJavaScript(ready,false),'GUI_PREFLIGHT')===true,'GUI_PAGE_NOT_READY');w.shouldAllowRequest=()=>false;let closed=false,presentError=null;const closing=Promise.resolve(w.present(nativeWait?false:true)).then(()=>{closed=true;return {closed:true}},error=>{presentError=error;closed=true;return {closed:true}});try{if(nativeWait){await Promise.race([nativeWait(300),closing]);if(presentError)throw presentError;if(closed)return;check(await bounded(()=>w.evaluateJavaScript(ready,false),'GUI_FIRST_RENDER')===true,'GUI_FIRST_RENDER_NOT_READY')}while(!closed){const waiting=(nativeWait?w.evaluateJavaScript('window.mwTakeString()',false).then(async raw=>{check(typeof raw==='string','GUI_MESSAGE_TYPE');if(!raw){await nativeWait(150);return {idle:true}}return {message:JSON.parse(raw)}}):w.evaluateJavaScript('window.mwTake(completion)',true).then(message=>({message}))).catch(error=>({error}));const v=await Promise.race([closing,waiting]);if(presentError)throw presentError;if(closed||v.closed)break;if(v.error)throw v.error;if(v.idle)continue;let result;try{const m=v.message;check(m&&typeof m==='object','GUI_MESSAGE');if(m.kind==='refresh'){snapshot=await session.snapshot();result={ok:true,message:'已重新讀取',snapshot}}else{const op=operation(m,snapshot);const committed=await session.commit(m.generation,op);snapshot=committed.snapshot;result={ok:true,message:committed.status==='ALREADY_COMMITTED_RELOAD'?'已處理，請重新操作':'已儲存',snapshot}}}catch(e){const msg=String(e.message||e),stop=/COMMIT_UNKNOWN|UNFINISHED_COMMIT|STAGE_CHANGED|BACKUP_CHANGED|RECOVERY_CHANGED|DATA_CONFLICT|DATA_READBACK|STAGE_READBACK|BACKUP_READBACK/.test(msg);try{if(session.readOnlySnapshot)snapshot=await session.readOnlySnapshot()}catch(_){}result={ok:false,stop,message:'未確認成功：'+msg+(stop?'。請結束本次操作並核對資料；不要直接重送。':'。請核對目前資料後重新操作。'),snapshot}}if(!closed){const payload=JSON.stringify(result).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');await w.evaluateJavaScript('window.mwResult('+payload+')'+(nativeWait?'; "OK"':''),false);if(result.stop){await closing;break}}}if(presentError)throw presentError}finally{closed=true}}
module.exports=Object.freeze({debitFields,ruleFields,operation,page,manage});

},"./native-widget":(module,exports,require)=>{
'use strict';
const E=require('./engine');
const need=(x,m)=>{if(!x)throw Error(m)};
const money=n=>{const a=String(Math.abs(n)).padStart(3,'0');return(n<0?'-':'')+a.slice(0,-2).replace(/\B(?=(\d{3})+(?!\d))/g,',')+(a.endsWith('00')?'':'.'+a.slice(-2))};
// IDs bind the displayed operation to this exact build, generation, item revision and action.
function actionID(snap,entryId,kind,i,a){return ['mw150',entryId,snap.generation,kind,i.id,i.revision,a].join(':')}
function choices(snap,entryId){need(/^[a-f0-9]{64}$/.test(entryId),'MW_ENTRY_ID');const out=[];for(const i of snap.state.items)for(const a of i.shortcuts)out.push({id:actionID(snap,entryId,'debit',i,a.id),label:'−'+money(-a.amount),itemId:i.id,op:{type:'action',itemId:i.id,revision:i.revision,actionId:a.id}});const u=snap.state.undo;if(u){const i=snap.state.items.find(x=>x.id===u.itemId);need(i,'UNDO_STATE');out.push({id:actionID(snap,entryId,'undo',i,u.id),label:'復原',op:{type:'undo',itemId:i.id,revision:i.revision,undoId:u.id}})}return out}
function currentDay(snap){return snap.date===E.localDate(snap.state.lastTime,snap.state.timeZone)}
function resolveAction(snap,entryId,action){need(action&&typeof action.id==='string'&&action.id.length<=256&&action.isOn===undefined,'WIDGET_ACTION');need(currentDay(snap),'STALE_FORM_DATE');const selected=choices(snap,entryId).find(c=>c.id===action.id);need(selected,'STALE_WIDGET_ACTION');return selected.op}
function refreshID(entryId){need(/^[a-f0-9]{64}$/.test(entryId),'MW_ENTRY_ID');return 'mw150:'+entryId+':refresh'}
function isRefresh(entryId,action){return !!action&&action.isOn===undefined&&action.id===refreshID(entryId)}
function runAction(session,entryId,action){if(isRefresh(entryId,action))return {status:'REFRESHED',snapshot:session.readOnlySnapshot()};return session.commitResolved(snap=>resolveAction(snap,entryId,action))}
// Point budgets estimate the large Widget frame from screen size; no native frame measurement.
function layoutPlan(count,screenWidth=390){need(Number.isInteger(count)&&count>=0&&count<=12,'WIDGET_COUNT');const sw=Number.isFinite(screenWidth)?screenWidth:390,compact=sw<380,wide=sw>=420,width=compact?292:wide?348:320,height=compact?300:wide?356:330,pad=8,head=42,gap=count>=9?3:count>=5?4:6,inner=width-2*pad,cols=count<=2?1:2,rows=Math.ceil(count/cols),row=rows?Math.floor((height-2*pad-head-gap-(rows-1)*gap)/rows):0;const tiles=Array.from({length:rows},(_,r)=>{const n=Math.min(cols,count-r*cols),w=Math.floor((inner-(n-1)*gap)/n);return Array.from({length:n},(_,c)=>({index:r*cols+c,width:w,height:row}))});return {width,height,pad,head,gap,inner,cols,rows,row,tiles}}
function consumption(i){return i.B>0?Math.max(0,Math.min(1,1-i.R/i.B)):i.R<0?1:0}
function actionZones(width,count){need(Number.isInteger(count)&&count>=0&&count<=2,'ACTION_COUNT');const secondary=count===2?Math.min(width-50,Math.max(44,Math.round(width*.20))):0;return {primary:width-secondary,secondary}}
function makeWidget(snapshot,{ListWidget,Color,Font,Size,Rect,Point,Path,DrawContext,entryId,Device},message='隔離測試 · 直接扣款'){
 const w=new ListWidget(),screen=Device&&typeof Device.screenSize==='function'?Device.screenSize():null,p=layoutPlan(snapshot?snapshot.view.items.length:0,screen?Math.min(screen.width,screen.height):390);
 const dark=Device&&typeof Device.isUsingDarkAppearance==='function'?Device.isUsingDarkAppearance():true;
 const color=(l,d)=>new Color(dark?d:l);
 const colors={bg:color('#f7f8fa','#141c27'),base:color('#edf1f5','#263343'),used:color('#bfd6eb','#3c5872'),warn:color('#f0d6ae','#765a38'),bad:color('#ecc3c8','#793e49'),text:color('#182b3e','#f4f6fa'),muted:color('#40576b','#c3d4e3'),track:color('#d9e0e8','#34465b'),ring:color('#4c86b6','#8cb7d9'),secondary:color('#d8e2ec','#324559')};
 w.backgroundColor=colors.bg;w.spacing=0;w.setPadding(p.pad,p.pad,p.pad,p.pad);w.refreshAfterDate=new Date(Date.now()+5*60*1000);
 const font=(n,bold=false)=>bold&&typeof Font.semiboldSystemFont==='function'?Font.semiboldSystemFont(n):Font.systemFont(n);
 const txt=(s,v,n,c=colors.text,bold=false)=>{const t=s.addText(v);t.font=font(n,bold);t.textColor=c;t.lineLimit=1;t.minimumScaleFactor=.55;return t};
 const amountSize=(s,max,width)=>Math.max(9,Math.min(max,Math.floor((width-8)/(Math.max(4,s.length)*.57))));
 const drawFill=(i,width,height)=>{const d=new DrawContext();d.size=new Size(width,height);d.opaque=true;d.respectScreenScale=false;d.setFillColor(colors.base);d.fillRect(new Rect(0,0,width,height));const f=consumption(i);if(f>0){d.setFillColor(i.R<0?colors.bad:f>=.75?colors.warn:colors.used);d.fillRect(new Rect(0,0,width*f,height))}return d.getImage()};
 const ringImage=(parent,i)=>{const f=consumption(i);if(typeof parent.addProgress==='function'){const a=parent.addProgress(f*100,{style:'circular',progressColor:colors.ring,trackColor:colors.track,thickness:4});a.size=new Size(36,36);return}const d=new DrawContext();d.size=new Size(36,36);d.opaque=false;d.respectScreenScale=false;d.setStrokeColor(colors.track);d.setLineWidth(4);d.strokeEllipse(new Rect(3,3,30,30));if(f>0){const path=new Path(),pts=[],n=Math.max(2,Math.ceil(f*40));for(let k=0;k<=n;k++){const a=-Math.PI/2+Math.PI*2*f*k/n;pts.push(new Point(18+15*Math.cos(a),18+15*Math.sin(a)))}path.addLines(pts);d.addPath(path);d.setStrokeColor(colors.ring);d.strokePath()}parent.addImage(d.getImage()).imageSize=new Size(36,36)};
 if(!snapshot){txt(w,'MoneyWidget · 測試',15);w.addSpacer();txt(w,message,12);return w}
 const view=snapshot.view,head=w.addStack();head.size=new Size(0,p.head);head.centerAlignContent();head.spacing=0;
 const ring=head.addStack();ring.size=new Size(42,42);ring.centerAlignContent();ring.addSpacer();ringImage(ring,view.total);ring.addSpacer();const native=typeof ring.setAction==='function',day=currentDay(snapshot);if(native)ring.setAction('重新整理總覽',{id:refreshID(entryId)});head.addSpacer(6);
 const info=head.addStack();info.layoutVertically();info.spacing=0;const total='$'+money(view.total.R);txt(info,total,amountSize(total,23,p.inner-94),colors.text,true);txt(info,!native?'需新版 Scriptable · 唯讀':!day?'跨日 · 開啟管理結算':message,9,colors.muted);head.addSpacer();
 const opts=native&&day?choices(snapshot,entryId):[],undo=opts.find(o=>o.op.type==='undo'),u=head.addStack();u.size=new Size(38,38);u.centerAlignContent();u.addSpacer();txt(u,'↶',21,undo?colors.text:colors.track,true);u.addSpacer();if(undo)u.setAction('復原最近扣款',{id:undo.id});w.addSpacer(p.gap);
 if(!view.items.length){txt(w,'尚無預算項目',16);w.addSpacer(5);txt(w,'開啟 MoneyWidget 新增',12,colors.muted);return w}
 for(const [ri,tiles] of p.tiles.entries()){if(ri)w.addSpacer(p.gap);const row=w.addStack();row.spacing=0;row.size=new Size(0,p.row);
 for(const [ci,g] of tiles.entries()){if(ci)row.addSpacer(p.gap);const i=view.items[g.index],itemOpts=opts.filter(o=>o.itemId===i.id),zone=actionZones(g.width,itemOpts.length);
 const tile=row.addStack();tile.size=new Size(g.width,g.height);tile.spacing=0;tile.cornerRadius=p.rows>=5?6:10;tile.backgroundImage=drawFill(i,g.width,g.height);tile.setPadding(0,0,0,0);
 const primary=tile.addStack();primary.size=new Size(zone.primary,g.height);primary.layoutVertically();primary.spacing=0;primary.setPadding(3,6,3,4);primary.addSpacer();const balance='$'+money(i.R);txt(primary,i.name,p.rows>=5?10:p.rows>=3?12:15,colors.muted);txt(primary,balance,amountSize(balance,p.rows>=5?15:p.rows>=3?19:28,zone.primary),colors.text,true);primary.addSpacer();
 if(itemOpts[0])primary.setAction(i.name+' 扣款 '+itemOpts[0].label,{id:itemOpts[0].id});
 if(zone.secondary){const second=tile.addStack();second.size=new Size(zone.secondary,g.height);second.centerAlignContent();second.spacing=0;second.backgroundColor=colors.secondary;second.setPadding(2,2,2,2);second.addSpacer();txt(second,itemOpts[1].label,amountSize(itemOpts[1].label,p.rows>=5?11:13,zone.secondary),colors.text,true);second.addSpacer();second.setAction(i.name+' 次要扣款 '+itemOpts[1].label,{id:itemOpts[1].id})}
 }}
 return w
}
module.exports={makeWidget,choices,resolveAction,runAction,currentDay,money,layoutPlan,refreshID,isRefresh,consumption,actionZones};

},"./local-data":(module,exports,require)=>{
'use strict';
const S=require('./storage');const need=(x,m)=>{if(!x)throw Error(m)},APP='moneywidget',CH='test',SCHEMA='mw-independent/v1';
function validateFiles(files){need(files&&typeof files==='object'&&!Array.isArray(files)&&Object.keys(files).every(k=>Object.values(S.FILE).includes(k)&&typeof files[k]==='string')&&JSON.stringify(files).length<=300000,'FILES');const m={...files},io={list:()=>Object.keys(m),exists:k=>Object.hasOwn(m,k),read:k=>m[k],write:(k,v)=>m[k]=v,remove:k=>delete m[k]};const st=S.store(io,{channel:CH,assertLock:()=>{}}),h=st.health();need(h.healthy&&h.compatible&&!h.empty,'DATA_HEALTH:'+h.error);return {map:m,store:st}}
function pack(files){validateFiles(files);const body={schema:SCHEMA,appId:APP,channel:CH,files};return S.canonical({body,sha256:S.digest(body)})}
function checked(raw){const x=JSON.parse(raw);need(x?.body?.schema===SCHEMA&&x.body.appId===APP&&x.body.channel===CH&&x.sha256===S.digest(x.body),'DATA_INTEGRITY');return {files:x.body.files,verified:validateFiles(x.body.files)}}
function decode(raw){return checked(raw).files}
function createData(io){
 const active='state.json',backup='backup.json',stage='candidate.json';
 const current=k=>io.exists(k)?io.read(k):null;
 const batch=fn=>typeof io.readBatch==='function'?io.readBatch(fn):fn();
 const inner=raw=>JSON.parse(decode(raw)[S.FILE.state]);
 function predecessor(old,next){const a=inner(old),b=inner(next);need(b.body.generation===a.body.generation+1,'RECOVERY_GENERATION');need(b.body.previous===a.sha256,'RECOVERY_LINEAGE')}
 function checkBackup(next){const n=inner(next);if(n.body.generation===1)need(!io.exists(backup),'UNEXPECTED_BACKUP');else{need(io.exists(backup),'MISSING_BACKUP');predecessor(io.read(backup),next)}}
 const read=()=>{const raw=batch(()=>{if(io.exists(stage))throw Error('UNFINISHED_COMMIT');if(!io.exists(active)){need(!io.exists(backup),'MISSING_STATE');return null}return io.read(active)});return raw===null?{raw:null,files:null}:{raw,...checked(raw)}};
 function guard(old,next){batch(()=>{need(current(active)===old,'DATA_CONFLICT');need(current(stage)===next,'STAGE_CHANGED');need(current(backup)===old,'BACKUP_CHANGED')})}
 function replace(old,next){guard(old,next);io.replace(stage,active,{old,next,backup});batch(()=>{need(current(active)===next,'DATA_READBACK');need(current(backup)===old,'BACKUP_CHANGED');need(!io.exists(stage),'STAGE_CLEANUP')})}
 function commit(base,files){const raw=pack(files);if(raw===base.raw)return 'UNCHANGED';batch(()=>{need(!io.exists(stage),'UNFINISHED_COMMIT');need(current(active)===base.raw,'DATA_CONFLICT');if(base.raw===null)need(!io.exists(backup),'MISSING_STATE')});if(base.raw!==null)predecessor(base.raw,raw);io.write(stage,raw);need(current(stage)===raw,'STAGE_READBACK');if(base.raw!==null){io.write(backup,base.raw);need(current(backup)===base.raw,'BACKUP_READBACK')}try{replace(base.raw,raw);return 'COMMITTED'}catch(e){throw Error('COMMIT_UNKNOWN:'+e.message)}}
 // Explicit recovery; complete candidate plus proved predecessor, never guess from torn/foreign bytes.
 function recover(){need(io.exists(stage),'NO_CANDIDATE');const next=io.read(stage),n=inner(next),old=current(active);if(old===next){checkBackup(next);need(current(stage)===next&&current(active)===next,'RECOVERY_CHANGED');io.remove(stage);need(!io.exists(stage)&&current(active)===next,'RECOVERY_READBACK');return 'ALREADY_COMMITTED'}if(old===null){need(!io.exists(backup)&&n.body.generation===1,'RECOVERY_UNKNOWN')}else{predecessor(old,next);const saved=current(backup);if(saved!==null&&saved!==old)predecessor(saved,old);if(saved!==old){io.write(backup,old);need(current(backup)===old,'BACKUP_READBACK')}}try{replace(old,next);return 'RECOVERED'}catch(e){throw Error('COMMIT_UNKNOWN:'+e.message)}}
 return {read,commit,recover};}
// Scriptable move does not replace an existing destination. Keep the verified candidate
// and predecessor while writing the destination; do not delete the old state to make room.
// This is bounded recovery, not an atomic compare-and-swap or an interprocess lock.
function nativeIO(fm,root,guard=()=>{}){const p=k=>fm.joinPath(root,k),exists=k=>fm.fileExists(p(k)),read=k=>fm.readString(p(k)),current=k=>exists(k)?read(k):null,write=(k,v)=>{guard();if(!fm.fileExists(root))fm.createDirectory(root,true);fm.writeString(p(k),v)};return {exists,read,write,replace(a,b,{old,next,backup}){need(current(a)===next&&current(b)===old&&current(backup)===old,'NATIVE_REPLACE_GUARD');write(b,next);need(current(b)===next&&current(a)===next&&current(backup)===old,'NATIVE_REPLACE_READBACK');guard();fm.remove(p(a));need(!exists(a)&&current(b)===next&&current(backup)===old,'NATIVE_REPLACE_CLEANUP')},remove:k=>{guard();fm.remove(p(k))}}}
function session(data,clock=Date.now){const decorate=s=>({...s,date:require('./engine').localDate(clock(),s.state.timeZone)});function read(){const b=data.read();return {base:b,x:b.files===null?null:(b.verified||validateFiles(b.files))}}function mutate(fn){const {base,x}=read();need(x,'NOT_INITIALIZED');const r=fn(x.store);if(S.canonical(x.map)!==S.canonical(base.files))data.commit(base,x.map);return r}function apply(s,before,g,operation){need(require('./engine').localDate(clock(),before.state.timeZone)===require('./engine').localDate(before.state.lastTime,before.state.timeZone),'STALE_FORM_DATE');const r=s.transact({appId:APP,channel:CH,generation:g,operation},clock());return {status:r.status,snapshot:decorate({...r,status:'READ',resultId:null})}}return {channel:CH,health(){try{return {healthy:true,compatible:true,empty:read().x===null}}catch(e){return {healthy:false,compatible:false,error:e.message}}},prepare(){const {base,x}=read();if(x)return decorate(x.store.read());const map={},io={list:()=>Object.keys(map),exists:k=>Object.hasOwn(map,k),read:k=>map[k],write:(k,v)=>map[k]=v,remove:k=>delete map[k]};const st=S.store(io,{channel:CH,assertLock:()=>{}});const out=st.initialize({now:clock(),timeZone:'Asia/Taipei'});data.commit(base,map);return decorate(out)},readOnlySnapshot(){const {x}=read();need(x,'NOT_INITIALIZED');return decorate(x.store.read())},snapshot(){return mutate(s=>{const r=s.advance(clock());need(r.status!=='CLOCK_ROLLBACK','CLOCK_ROLLBACK');return decorate(s.read())})},commit(g,operation){return mutate(s=>apply(s,s.read(),g,operation))},commitResolved(resolve){return mutate(s=>{const before=s.read();const op=resolve(decorate(before));return apply(s,before,before.generation,op)})}}}
module.exports={createData,nativeIO,session,validateFiles,pack,decode};

},"./script-body":(module,exports,require)=>{
'use strict';
// Only recognize the platform's three ASCII icon metadata comment lines.
// No arbitrary comment removal, trimming, newline conversion or executable changes.
const ICON=/^\/\/ Variables used by Scriptable\.\r?\n\/\/ These must be at the very top of the file\. Do not edit\.\r?\n\/\/ icon-color: [a-z0-9-]{1,64}; icon-glyph: (?:[a-z0-9-]{1,64}|sf:(?=[a-z0-9.-]{1,96};)[a-z0-9-]+(?:\.[a-z0-9-]+)*);\r?\n(?:\r?\n)?/;
function body(raw){return raw.replace(ICON,'')}
function verify(raw,id,name,hashText){const code=body(raw),prefix='const '+name+'="',marker=prefix+id+'";\n';if(!code.startsWith(marker))throw Error(name.replace('_ENTRY_ID','')+'_EXECUTION_CHANGED:'+(code.startsWith(prefix)?'MARKER_ID':'MARKER_MISSING'));const observed=hashText(prefix+'0'.repeat(64)+'";\n'+code.slice(marker.length));if(observed!==id)throw Error(name.replace('_ENTRY_ID','')+'_EXECUTION_CHANGED:BODY_DIGEST:'+observed.slice(0,12));return code}
module.exports={body,verify};

},"./admission":(module,exports,require)=>{
'use strict';
const hash=require('./hash'),{verify}=require('./script-body');
const need=(v,m)=>{if(!v)throw Error(m)};
const ROOT='MoneyWidget-R5-synthetic-test-v1', OWNER='owner.json', BODY=JSON.stringify({schema:'mw-r5-test-owner/v1',scope:'synthetic-only',channel:'test',appId:'moneywidget'});
const DATA=['state.json','backup.json','candidate.json'];
function admit(e){
 const {FileManager,module,entryId,Data}=e,fm=FileManager.local(),cloud=FileManager.iCloud(),roots=[fm,cloud];
 need(fm.documentsDirectory()!==cloud.documentsDirectory(),'TEST_ROOT_ID');
 const matches=roots.filter(f=>f.joinPath(f.documentsDirectory(),'MoneyWidget.js')===module?.filename);
 need(matches.length===1,'TEST_SCRIPT_PATH_REQUIRED');
 const scripts=matches[0],other=roots.find(f=>f!==scripts),file=module.filename;
 function checkScript(){need(scripts.fileExists(file)&&!scripts.isDirectory(file),'TEST_SCRIPT_REQUIRED');const names=scripts.listContents(scripts.documentsDirectory());need(names.includes('MoneyWidget.js')&&!names.some(n=>n!=='MoneyWidget.js'&&n.toLowerCase()==='moneywidget.js'),'TEST_CASE_CONFLICT');need(!other.listContents(other.documentsDirectory()).some(n=>['moneywidget.js','moneywidget.js.backup','moneywidget.js.stage','moneywidget.js.receipt','moneywidget.js.intent'].includes(n.toLowerCase())),'TEST_OTHER_ROOT_CONFLICT')}
 checkScript();
 need(/^[a-f0-9]{64}$/.test(entryId),'MW_ENTRY_ID');
 const raw=scripts.readString(file);verify(raw,entryId,'MW_ENTRY_ID',x=>hash(Data.fromString(x).getBytes()));
 const root=fm.joinPath(fm.libraryDirectory(),ROOT),p=k=>fm.joinPath(root,k),owner=p(OWNER);
 const identity=()=>{checkScript();need(scripts.readString(file)===raw,'MW_EXECUTION_CHANGED')};
 function state(){identity();if(!fm.fileExists(root))return 'fresh';need(fm.isDirectory(root),'TEST_ROOT_TYPE');const names=fm.listContents(root);need(names.every(n=>n===OWNER||DATA.includes(n)),'TEST_UNKNOWN_FILE');need(fm.fileExists(owner)&&!fm.isDirectory(owner)&&fm.readString(owner)===BODY,'TEST_OWNER_REQUIRED');for(const n of names)need(!fm.isDirectory(p(n)),'TEST_FILE_TYPE');return 'owned'}
 function create(){need(e.config?.runsInApp===true&&!e.config?.runsInWidget,'TEST_APP_REQUIRED');need(state()==='fresh','TEST_ROOT_EXISTS');fm.createDirectory(root,false);need(fm.isDirectory(root)&&fm.listContents(root).length===0,'TEST_ROOT_CHANGED');identity();fm.writeString(owner,BODY);need(state()==='owned','TEST_OWNER_READBACK')}
 function guard(){need(state()==='owned','TEST_OWNER_REQUIRED')}
 function io(base){let reading=false;const check=k=>need(DATA.includes(k),'TEST_FILE_SCOPE'),readGuard=()=>{if(!reading)guard()},writeGuard=()=>{need(!reading,'TEST_READ_BATCH_WRITE');guard()};return {readBatch(fn){need(!reading,'TEST_READ_BATCH_NESTED');guard();reading=true;try{return fn()}finally{reading=false;guard()}},exists(k){check(k);readGuard();return base.exists(k)},read(k){check(k);readGuard();return base.read(k)},write(k,v){check(k);writeGuard();base.write(k,v);guard()},replace(a,b,o){check(a);check(b);check(o.backup);writeGuard();base.replace(a,b,o);guard()},remove(k){check(k);writeGuard();base.remove(k);guard()}}}
 return {fm,root,state,create,guard,io};
}
module.exports={admit,ROOT,OWNER,BODY};

},"./main":(module,exports,require)=>{
'use strict';
const {admit}=require('./admission'),G=require('./gui'),{createData,nativeIO,session}=require('./local-data'),{makeWidget,runAction}=require('./native-widget');
async function launch(e){const started=Date.now();const access=admit(e),admitted=Date.now(),{fm,root}=access;const data=createData(access.io(nativeIO(fm,root,access.guard))),s=session(data);const notice=async(t,m,c=false)=>{const a=new e.Alert();a.title=t;a.message=m;a.addAction(c?'確認':'關閉');if(c)a.addCancelAction('取消');return await a.presentAlert()===0};const render=(snap,msg)=>{const start=Date.now();const w=makeWidget(snap,e,msg);e.Script.setWidget(w);console.log('MW15 timing: admission='+(admitted-started)+'ms prepare='+(start-admitted)+'ms render='+(Date.now()-start)+'ms total='+(Date.now()-started)+'ms (excludes iOS scheduling)')};if(e.config.runsInWidget){try{if(access.state()==='fresh')return render(null,'先在 App 啟用合成 Test 帳本');if(e.config.widgetFamily!=='large')return render(null,'僅支援大型 Widget');if(e.args?.widgetAction!=null){try{const t=Date.now();const result=runAction(s,e.entryId,e.args.widgetAction);const ms=Date.now()-t;console.log('MW15 operation='+ms+'ms');return render(result.snapshot,(result.status==='REFRESHED'?'已刷新':result.status==='ALREADY_COMMITTED_RELOAD'?'已處理':'已儲存')+' · '+(Date.now()-started)+'ms')}catch(err){const code=String(err.message);let snap=null;try{snap=s.readOnlySnapshot()}catch(_){}return render(snap,/STALE|WIDGET_ACTION|UNDO_UNAVAILABLE/.test(code)?'操作過期／拒絕 · 已重讀':'未確認成功 · 請開啟管理核對')}}render(s.readOnlySnapshot(),'隔離測試 · 直接扣款')}catch(err){render(null,'安全停止：'+err.message)}return}if(!e.config.runsInApp)throw Error('CONTEXT');if(access.state()==='fresh'){if(!await notice('啟用 R5 Test','此版本僅供虛構資料驗收。建立獨立合成帳本；不匯入、不修改原資料。禁止輸入真實財務資料。',true))return;access.create()}let h=s.health();if(!h.healthy&&h.error==='UNFINISHED_COMMIT'){if(!await notice('未完成交易','僅在確認其他執行頁已結束後，嘗試恢復合成測試資料。',true))return;access.guard();data.recover();h=s.health()}if(!h.healthy)throw Error(h.error);if(h.empty){if(!await notice('首次設定','僅建立虛構測試帳本。原測試資料留在舊目錄，未自動遷移。',true))return;access.guard();s.prepare()}await G.manage(s,()=>new e.WebView(),ms=>new Promise(r=>e.Timer.schedule(ms,false,r)))}
module.exports={launch};

}};
const cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}
const env={module,Data,entryId:MW_ENTRY_ID,FileManager,Alert,WebView,Timer,Script,config,args,ListWidget,Color,Font,Size,Rect,Point,Path,DrawContext,Device:typeof Device==="undefined"?null:Device};await require("./main").launch(env).catch(async e=>{if(config.runsInWidget){const w=new ListWidget();w.addText("MoneyWidget Test｜安全停止");w.addText(String(e.message));Script.setWidget(w);return}const a=new Alert();a.title="安全停止";a.message=String(e.message);a.addAction("關閉");await a.presentAlert()}).finally(()=>Script.complete());
