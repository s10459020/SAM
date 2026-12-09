'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const code=fs.readFileSync(path.join(__dirname,'../debug/Debug.js'),'utf8'),Async=Object.getPrototypeOf(async function(){}).constructor;
test('Debug app menu and isolated layered benchmark',async()=>{
 const files=new Map(),dirs=new Set(),reads=[],writes=[],logs=[],alerts=[],queue=[],widgets=[];let touches=0,draws=0;
 const fm={documentsDirectory:()=>'/docs',joinPath:(a,b)=>a+'/'+b,fileExists:p=>files.has(p)||dirs.has(p),createDirectory:p=>dirs.add(p),readString:p=>{reads.push(p);return files.get(p)},writeString:(p,s)=>{writes.push(p);files.set(p,s)}};
 class Stack{constructor(){this.children=[]}addStack(){const s=new Stack();this.children.push(s);return s}addText(text){const s={text};this.children.push(s);return s}setPadding(){}centerAlignContent(){}setAction(label,o){this.action={label,...o}}}
 class Alert{constructor(){this.actions=[]}addAction(x){this.actions.push(x)}addCancelAction(){}async presentAlert(){alerts.push(this);return queue.shift()??-1}}
 class Draw{setFillColor(){}fillRect(){}getImage(){draws++;return {}}}
 const run=async(config,args={})=>{const env={config,args,FileManager:{local(){touches++;return fm}},Alert,ListWidget:Stack,Font:{systemFont:x=>x},Color:class{},Size:class{},Rect:class{},DrawContext:Draw,Script:{setWidget:w=>widgets.push(w),complete(){}},console:{log:s=>logs.push(s)}};await new Async(...Object.keys(env),code)(...Object.values(env))};
 await run({runsInApp:true});assert.equal(touches,0);assert.equal(alerts[0].title,'Debug 0.1.0');queue.push(0,0);await run({runsInApp:true});assert.equal(writes.length,4);assert.equal(files.size,4);
 const walk=n=>[n,...(n.children??[]).flatMap(walk)];const runWidget=async(args)=>{await run({runsInWidget:true},args);const v=logs.at(-1);assert(v.startsWith('WSL '),v);return JSON.parse(v.slice(4))};
 for(let l=0;l<5;l++){const a=await runWidget({widgetParameter:'L'+l}),buttons=walk(widgets.at(-1));assert.equal(a.mode,'L'+l);const button=buttons.find(n=>n.action?.label==='+1');assert(button);reads.length=0;writes.length=0;touches=0;draws=0;const b=await runWidget({widgetAction:{id:button.action.id}});assert.equal(b.count,a.count+1);assert.equal(reads.length,l===0?0:l>=3?2:1);assert.equal(writes.length,l>=2?1:0);assert.equal(touches,l===0?0:1);assert.equal(draws,l===4?12:0);if(l>=3){const raw=JSON.parse(files.get(writes[0]));assert.equal(raw.sha256,crypto.createHash('sha256').update(JSON.stringify(raw.body)).digest('hex'))}}
 assert([...files.keys()].every(p=>p.startsWith('/docs/Debug-Speed-0.1-synthetic/')));
});
