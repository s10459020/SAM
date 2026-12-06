'use strict';
const identity=Object.freeze({...{"component":"manager","packageId":"sam","channel":"test","version":"0.0.1","buildCommit":"562cebf7e879eba3acaa074f2818e037321bf5e0","loaderAbi":"sam-loader/v1"},filename:module.filename});
module.exports={describe:()=>identity,health:ctx=>({...identity,nonce:ctx.nonce,healthy:true,compatible:true,readOnly:true,...{}}),run:async ctx=>globalThis.__run(ctx,"synthetic manager 0.0.1")};
