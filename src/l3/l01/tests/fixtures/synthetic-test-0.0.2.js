'use strict';
const identity=Object.freeze({...{"component":"manager","packageId":"sam","channel":"test","version":"0.0.2","buildCommit":"630739e4b4dec6d568dae95313db9f57ce0ed005","loaderAbi":"sam-loader/v1"},filename:module.filename});
module.exports={describe:()=>identity,health:ctx=>({...identity,nonce:ctx.nonce,healthy:true,compatible:true,readOnly:true,...{}}),run:async ctx=>globalThis.__run(ctx,"synthetic manager 0.0.2")};
