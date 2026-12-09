'use strict';
// Temporary installer: the product filename is fixed; the executing installer filename is not.
const {source,nativeTransport,eq}=require('./source'),{deployment,nativeIO}=require('./deploy'),{sha256}=require('./sha256'),{verify}=require('./script-body');
const need=(x,m)=>{if(!x)throw Error(m)},ASYNC=Object.getPrototypeOf(async function(){}).constructor;
function temporaryRuntime(e,ch){
 const {FileManager,Data,module,Request}=e,self=module.filename;
 need(typeof self==='string'&&self.startsWith('/')&&self.endsWith('.js'),'INSTALLER_PATH');
 const name=self.slice(self.lastIndexOf('/')+1);need(name.length>3&&!/[\/\\\x00-\x1f]/.test(name)&&name.toLowerCase()!=='sam.js','INSTALLER_NAME');
 const roots=[FileManager.local(),FileManager.iCloud()],dirs=roots.map(f=>f.documentsDirectory());
 need(dirs.every(d=>typeof d==='string'&&d.startsWith('/')&&d!=='/')&&dirs[0]!==dirs[1],'ROOT_ID');
 const matches=roots.filter((f,i)=>f.joinPath(dirs[i],name)===self&&f.fileExists(self)&&!f.isDirectory(self));need(matches.length===1,'INSTALLER_PATH');
 const fm=matches[0],dir=fm.documentsDirectory(),other=roots.find(f=>f!==fm),otherDir=other.documentsDirectory();
 const entry=fm.read(self);need(entry,'INSTALLER_READ');const original=sha256(entry.getBytes()),code=entry.toRawString();
 need(sha256(Data.fromString(code).getBytes())===original,'INSTALLER_ENCODING');
 verify(code,e.entryId,'SAM_ENTRY_ID',x=>sha256(Data.fromString(x).getBytes()));
 const guard=()=>{need(fm.listContents(dir).includes(name)&&!fm.listContents(dir).some(n=>n!==name&&n.toLowerCase()===name.toLowerCase())&&!other.listContents(otherDir).some(n=>n.toLowerCase()===name.toLowerCase()),'INSTALLER_PATH_CONFLICT');need(fm.fileExists(self)&&!fm.isDirectory(self)&&sha256(fm.read(self).getBytes())===original,'INSTALLER_CHANGED')};
 guard();
 const base=deployment({io:nativeIO(fm,dir,Data),other:nativeIO(other,otherDir,Data),channel:ch,compile:s=>new ASYNC(s)});
 const dep={status:a=>{guard();need(a.id==='sam'&&a.file==='SAM.js','INSTALLER_TARGET');return base.status(a)},deploy(a,t,b,o){const x=this.status(a);need(x.state==='absent'||x.state==='known'||x.state==='pending'&&x.recoverable,'TEST_TARGET_UNVERIFIED');return base.deploy(a,t,b,o)}};
 const cleanup=(a,t)=>{guard();const s=base.status(a);need(s.state==='known'&&eq(s.target,t),'INSTALLER_TARGET_NOT_VERIFIED');fm.remove(self);need(!fm.fileExists(self),'INSTALLER_SELF_REMAINS')};
 return {dep,remote:source(nativeTransport({Request,Data}),ch),guard,cleanup,name};
}
module.exports={temporaryRuntime};
