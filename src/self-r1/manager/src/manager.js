'use strict';
const {must}=require('./source');const native=require('./native');
// Generated identity is injected only by build.py. Top level/health have no native side effects.
function manager(identity,filename,heading){const describe=()=>({...identity,filename});const matches=ctx=>ctx&&Object.entries(describe()).every(([k,v])=>ctx[k]===v);const health=ctx=>({...describe(),nonce:ctx?.nonce,healthy:!!(matches(ctx)&&ctx.readOnly===true&&typeof ctx.nonce==='string'&&ctx.nonce.length),compatible:!!(matches(ctx)&&ctx.readOnly===true&&typeof ctx.nonce==='string'&&ctx.nonce.length),readOnly:true});return {describe,health,run:async ctx=>{must(ctx&&ctx.loaderAbi===identity.loaderAbi&&ctx.channel===identity.channel&&matches(ctx.identity)&&typeof ctx.assertCurrent==='function'&&typeof ctx.withCurrent==='function'&&ctx.self&&['readState','adopt','confirm','cleanup'].every(k=>typeof ctx.self[k]==='function')&&typeof ctx.sessionToken==='string','MANAGER_CONTEXT');return native.run(ctx,heading)}}}
module.exports={manager};

