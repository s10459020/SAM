'use strict';
// Reuse the exact paired fixture harness, not a replacement Loader or Manager.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {env,seed,next,official,NS,LOCK,createLoader}=require('./test');
const equal=(p,b)=>fs.existsSync(p)&&fs.readFileSync(p).equals(b);
const ops=['mkdir','write','writeText','copy','remove'];
const digest=(p)=>fs.readFileSync(p);
const dir=e=>path.join(e.dir,NS,'test');
const files=e=>fs.existsSync(dir(e))?fs.readdirSync(dir(e)).filter(n=>n.endsWith('.js')):[];
const record=(e,version)=>{const name=files(e).find(n=>n.startsWith('manager-'+version+'-'));assert(name);return [path.join(dir(e),name),digest(path.join(dir(e),name))]};
const setup=async(e,phase)=>{
 if(phase==='seed')return;
 await e.host.launch();
 if(phase==='adopt')return;
 e.opts.customRun=async ctx=>{if(ctx.identity.version==='0.0.1'){ctx.self.adopt(ctx.self.readState(),next.t,next.bytes,'1'.repeat(32));return {status:'HANDOFF'}}return {status:'EXIT'}};
 assert.equal((await e.host.launch()).status,'PENDING_UNCONFIRMED');
 if(phase==='confirm'||phase==='recover')return;
 e.opts.customRun=async ctx=>{ctx.self.confirm(ctx.self.readState(),ctx.sessionToken);return {status:'EXIT'}};
 await e.host.launch();
};
const exercise=async(e,phase)=>{
 if(phase==='seed')return e.host.launch();
 if(phase==='recover')return e.host.recover();
 e.opts.customRun=async ctx=>{
  const s=ctx.self.readState();
  if(phase==='adopt'&&ctx.identity.version==='0.0.1'){ctx.self.adopt(s,next.t,next.bytes,'2'.repeat(32));return {status:'HANDOFF'}}
  if(phase==='confirm')ctx.self.confirm(s,ctx.sessionToken);
  if(phase==='cleanup')ctx.self.cleanup(s,ctx.sessionToken);
  return {status:'EXIT'};
 };return e.host.launch();
};
function instrument(e,at,mode){let count=0,hit=false;const points=[];const originals={};for(const op of ops){const old=e.p[op];originals[op]=old;e.p[op]=(...args)=>{const name=path.basename(args[op==='copy'?1:0]);const point={op,name};points.push(point);count++;if(count!==at)return old(...args);hit=true;if(mode==='before')throw Error('INJECT_BEFORE');if(mode==='torn'){if(op==='write')old(args[0],args[1].slice(0,Math.max(1,Math.floor(args[1].length/2))));else if(op==='writeText')old(args[0],args[1].slice(0,Math.max(1,Math.floor(args[1].length/2))));else if(op==='copy')fs.writeFileSync(args[1],'torn-copy',{flag:'wx'});else old(...args);throw Error('INJECT_TORN')}old(...args);throw Error('INJECT_AFTER')}}return {points,hit:()=>hit,restore:()=>{for(const op of ops)e.p[op]=originals[op]}}}
module.exports={setup,exercise,ops,files,record};
if(require.main===module)(async()=>{let total=0,safe=0,valid=0;for(const phase of ['seed','adopt','confirm','cleanup','recover']){
 let count;{const e=env();try{await setup(e,phase);const t=instrument(e,-1,'before');await exercise(e,phase);t.restore();count=t.points.length;console.log('POINTS',phase,count,t.points.map(x=>x.op+':'+x.name.replace(/manager-.+\.js/,'manager.js')).join(' '));}finally{e.finish()}}
 for(let i=1;i<=count;i++)for(const mode of ['before','after','torn']){const e=env();try{await setup(e,phase);const keep=phase==='seed'?null:record(e,phase==='cleanup'?'0.0.3':'0.0.1');const candidate=['confirm','recover'].includes(phase)?record(e,'0.0.3'):null;const t=instrument(e,i,mode);let result;try{result=await exercise(e,phase)}catch(err){result=String(err.message)}finally{t.restore()}assert(t.hit(),`${phase}/${i}/${mode} was not reached`);if(keep)assert(equal(...keep),`${phase}/${i}/${mode} confirmed bytes`);if(candidate)assert(equal(...candidate),`${phase}/${i}/${mode} candidate bytes`);let state;try{state=e.host.inspect();if(!fs.existsSync(path.join(e.dir,LOCK))){valid++;if(state.confirmed){const target=path.join(dir(e),state.confirmed.program);assert(fs.existsSync(target));}if(state.pending)assert(fs.existsSync(path.join(dir(e),state.pending.program)));}else {safe++;await assert.rejects(e.host.launch(),/BUSY_OR_INTERRUPTED/);}}catch(err){safe++;const prior=files(e).map(n=>[path.join(dir(e),n),digest(path.join(dir(e),n))]);await assert.rejects(e.host.launch());for(const b of prior)assert(equal(...b),'unsafe write after unknown state');}total++;}finally{e.finish()}}
 }console.log('TOTAL PASS',total,'valid snapshot',valid,'safe-stop/unknown lock',safe);})().catch(e=>{console.error(e);process.exitCode=1});
