'use strict';
// One surface across handoffs. No unrelated GUI lab, raw diagnostic data or
// financial operations in the Manager. A verified first render is the witness.
const UI_ORIGIN='https://sam-l11-ui.invalid';
const HTML='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\'"><style>body{font:17px -apple-system,system-ui;padding:20px;color-scheme:light dark}button{display:block;padding:14px;margin:12px 0;width:100%;font:inherit}p{white-space:pre-wrap;overflow-wrap:anywhere}</style><h2 id="title"></h2><p id="message"></p><div id="actions"></div><script>let event="",stamp="";window.render=f=>{event="";stamp=f.id;document.getElementById("title").textContent=f.title;document.getElementById("message").textContent=f.message;const a=document.getElementById("actions");a.replaceChildren();for(const [key,label] of f.actions){const b=document.createElement("button");b.textContent=label;b.onclick=()=>{if(!event){event=stamp+":"+key;for(const x of a.children)x.disabled=true}};a.append(b)}return "RENDERED:"+stamp};window.take=()=>{const e=event;event="";return e};</script>';
function createNativeUI({WebView,schedule,}){
 let w=null,live=true,presentation=null,failed=null,seq=0;
 const sleep=ms=>new Promise(r=>schedule(ms,r));
 const open=()=>live&&!failed;
 const bounded=async fn=>{let stop;try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{stop=schedule(5000,()=>reject(Error('UI_TIMEOUT')))})])}finally{stop?.()}};
 async function prepare(){if(w)return open();w=new WebView();w.shouldAllowRequest=x=>{const u=typeof x==='string'?x:x?.url;return u===UI_ORIGIN||u===UI_ORIGIN+'/'||u==='about:blank'};await bounded(()=>w.loadHTML(HTML,UI_ORIGIN+'/'));if(!open())return false;presentation=Promise.resolve(w.present(false)).then(()=>{live=false},e=>{failed=e;live=false});await sleep(250);return open()}
 async function frame(title,message,actions){if(!await prepare()||!open())return null;const id=String(++seq);const data={id,title,message:String(message),actions};const result=await bounded(()=>w.evaluateJavaScript('window.render('+JSON.stringify(data).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+')',false));if(!open())return null;if(result!=='RENDERED:'+id)throw Error('UI_RENDER_WITNESS');return {id,actions}}
 async function choose(f){if(!f)return null;while(open()){const v=await bounded(()=>w.evaluateJavaScript('window.take()',false));if(!open())return null;if(typeof v!=='string')throw Error('UI_EVENT_TYPE');if(v){const [id,key,...extra]=v.split(':');if(id===f.id&&!extra.length&&f.actions.some(x=>x[0]===key))return key}await sleep(150)}return null}
 return {open,frame,choose,async finish(){if(presentation)await presentation}};
}
module.exports={createNativeUI,HTML};
