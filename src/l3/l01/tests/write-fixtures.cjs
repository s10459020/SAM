'use strict';
const fs=require('node:fs'),path=require('node:path');const {mkfixture}=require('./fixture.cjs');
const dir=path.join(__dirname,'fixtures');fs.mkdirSync(dir,{recursive:true});
for(const version of ['0.0.1','0.0.2']){const f=mkfixture(version);const p=path.join(dir,'synthetic-test-'+version);fs.writeFileSync(p+'.js',f.b);fs.writeFileSync(p+'.manifest.json',f.mb);fs.writeFileSync(p+'.release.json',JSON.stringify(f.r,null,2)+'\n')}
