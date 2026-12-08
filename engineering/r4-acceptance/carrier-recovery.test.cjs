'use strict';
const fs=require('node:fs'),path=require('node:path'),read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const legacyA=read('SAM-R4-Check.js'),legacyB=read('r4-legacy-b.js'),corrected=read('r4-corrected.js'),carrier=read('recovery-carrier.js'),v9=read('v9-module.js');
(async()=>{const results=await(async()=>{
const Async=Object.getPrototypeOf(async function(){}).constructor;
const enc=s=>Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0)),dec=b=>decodeURIComponent(escape(String.fromCharCode(...b))),data=b=>({getBytes:()=>Array.from(b),toRawString:()=>dec(b)}),Data={fromString:s=>data(enc(s)),fromBytes:data};
const assert=(c,m)=>{if(!c)throw Error(m)},p='SAM-R4-Check.js',results=[];
function setup(initial){
const local=new Map([['SAM.js','KEEP SAM'],['MoneyWidget.js','KEEP MW'],['ledger','KEEP DATA']]),cloud=new Map();if(initial!==null)local.set(p,initial);
let fault='',choices=[],messages=[],widget=[];
const fm=(map,dir)=>({documentsDirectory:()=>dir,joinPath:(_,n)=>dir+'/'+n,fileExists:q=>map.has(q.slice(dir.length+1)),isDirectory:()=>false,listContents:()=>[...map.keys()],read:q=>Data.fromString(map.get(q.slice(dir.length+1))),write:(q,b)=>{const n=q.slice(dir.length+1);if(n===p&&fault==='write'){map.set(n,'torn');throw Error('WRITE_FAULT')}map.set(n,b.toRawString())},move:(q,r)=>{const s=q.slice(dir.length+1),t=r.slice(dir.length+1);if(map.has(t))throw Error('DEST_EXISTS');map.set(t,map.get(s));map.delete(s)},remove:q=>map.delete(q.slice(dir.length+1))});
class Alert{addAction(){}addCancelAction(){}async presentAlert(){messages.push(this.message);return choices.shift()??0}}
class ListWidget{addText(t){widget.push(t)}}
const env={args:{queryParameters:{r4:'install'}},module:{filename:'local/SAM.js'},config:{runsInApp:true,runsInWidget:false},FileManager:{local:()=>fm(local,'local'),iCloud:()=>fm(cloud,'cloud')},Data,Alert,ListWidget,Script:{complete(){},setWidget(){}}};
const run=(code,e)=>new Async(...Object.keys(e),code)(...Object.values(e));
return {local,cloud,messages,widget,setFault:f=>fault=f,choose:(...c)=>choices.push(...c),carrier:()=>run(carrier,env),probe:(w=false)=>run(local.get(p),{...env,module:{filename:'local/'+p},config:{runsInApp:!w,runsInWidget:w}}),keep:()=>assert(local.get('SAM.js')==='KEEP SAM'&&local.get('MoneyWidget.js')==='KEEP MW'&&local.get('ledger')==='KEEP DATA','unrelated changes')}}
function done(s){assert(!s.local.has(p+'.stage')&&!s.local.has(p+'.intent'),'residual');s.keep()}
let s=setup(legacyA);await s.probe();assert(s.messages.at(-1).includes('DEST_EXISTS'),'legacy error not reproduced');assert(s.local.get(p+'.backup')===legacyA&&s.local.get(p+'.stage')===legacyB,'legacy stage differs');s.choose(1);await s.carrier();assert(s.local.has(p+'.intent')&&s.local.get(p)===legacyA,'cancel mutated');await s.carrier();assert(s.local.get(p)===legacyB,'legacy recovery incorrect');done(s);await s.probe();assert(s.messages.at(-1).includes('R4 B'),'legacy B app');await s.probe(true);assert(s.widget.at(-1).includes('R4 B'),'legacy B widget');await s.carrier();assert(s.messages.at(-1).includes('已恢復'),'legacy replay');results.push('legacy actual A failure, cancel, recovery, B app/widget and repeat');
s=setup(legacyA);await s.probe();s.setFault('write');await s.carrier();assert(s.local.has(p+'.intent')&&s.local.get(p+'.backup')===legacyA,'write failure lost recovery');s.setFault('');await s.carrier();done(s);assert(s.local.get(p)===legacyB,'legacy retry');results.push('legacy recovery interrupted target write and retry');
s=setup(legacyA);await s.probe();s.local.set(p+'.stage','foreign');await s.carrier();assert(s.local.get(p)===legacyA&&s.local.get(p+'.stage')==='foreign','foreign stage changed');s.keep();results.push('foreign stage fails closed');
s=setup(null);s.cloud.set(p,'foreign');await s.carrier();assert(!s.local.has(p)&&s.cloud.get(p)==='foreign','other root modified');s.keep();results.push('other-root conflict refused');
s=setup(null);await s.carrier();assert(s.local.get(p)===corrected,'fresh install mismatch');await s.probe(true);assert(s.widget.at(-1).includes('R4 A'),'fresh A widget');await s.probe();assert(s.messages.at(-1).includes('已替換為 B'),'fresh self replace');done(s);assert(s.local.get(p+'.backup')===corrected,'fresh backup mismatch');await s.probe();assert(s.messages.at(-1).includes('R4 B'),'fresh B app');await s.probe(true);assert(s.widget.at(-1).includes('R4 B'),'fresh B widget');results.push('fresh corrected A self-replacement B app/widget');
s=setup('foreign');await s.carrier();assert(s.local.get(p)==='foreign','foreign target changed');s.keep();results.push('foreign destination refused');
s=setup(null);await s.carrier();await s.probe();await s.carrier();assert(s.messages.at(-1).includes('已恢復'),'corrected repeat');done(s);results.push('corrected completed replay');
s=setup(null);await s.carrier();s.setFault('write');await s.probe();assert(s.local.has(p+'.intent'),'corrected interrupted state');s.setFault('');await s.carrier();done(s);await s.probe();assert(s.messages.at(-1).includes('R4 B'),'corrected recovered B');results.push('corrected torn target recovered from existing entrance');
assert(carrier.endsWith(v9+'}\n'),'normal v9 changed');results.push('unflagged module exact v9 preserved');
return results;})();for(const r of results)console.log('PASS '+r)})().catch(e=>{console.error(e);process.exitCode=1});
