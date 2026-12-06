'use strict';
const {setup,mkfixture}=require('./fixture.cjs');
const [root,phase,index,mode]=process.argv.slice(2);const e=setup(root);e.state.releases=[phase==='initial'?mkfixture('0.0.1'):phase==='retire'?mkfixture('0.0.3'):phase==='health-fail'?mkfixture('0.0.2','test',{health:{healthy:false}}):mkfixture('0.0.2')];e.state.run=()=>({status:phase==='initial'?'EXIT':'REQUEST_SAM_UPDATE'});e.state.fail={index:Number(index),mode,kill:true};e.make('test').launch().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
