'use strict';
// Fixed Test app entry, separate from SAM. No unknown-script overwrite or deletion.
const NAME='MoneyWidget.js',LIMIT=1048576;
function makeEntry({FileManager,module,Data,nonce,hash,code}){
 const roots=[FileManager.local(),FileManager.iCloud()].map(fm=>({fm,dir:fm.documentsDirectory()}));
 const matches=roots.filter(r=>r.fm.joinPath(r.dir,'SAM.js')===module.filename);
 if(matches.length!==1||!matches[0].fm.fileExists(module.filename))throw Error('SAM_ENTRY_IDENTITY');
 const {fm,dir}=matches[0],dst=fm.joinPath(dir,NAME),bytes=Data.fromString(code).getBytes(),digest=hash(bytes);
 if(bytes.length>LIMIT)throw Error('ENTRY_SIZE');
 function exact(f,p){if(!f.fileExists(p)||f.isDirectory(p))return false;const raw=f.read(p);if(!raw)return false;const b=raw.getBytes();return b.length===bytes.length&&hash(b)===digest}
 function inspect(){for(const r of roots){const p=r.fm.joinPath(r.dir,NAME);if(p!==dst&&r.fm.fileExists(p))return 'OTHER_ROOT_CONFLICT'}return !fm.fileExists(dst)?'MISSING':exact(fm,dst)?'OWNED':'UNKNOWN_ENTRY'}
 function ensure(){const initial=inspect();if(initial==='OWNED')return 'OWNED';if(initial!=='MISSING')throw Error(initial);const id=nonce();if(!/^[a-f0-9]{32}$/.test(id))throw Error('ENTRY_NONCE');const stage=fm.joinPath(dir,'.sam-entry-'+id+'.tmp');if(fm.fileExists(stage))throw Error('ENTRY_STAGE_EXISTS');fm.write(stage,Data.fromString(code));if(!exact(fm,stage))throw Error('ENTRY_STAGE_HASH');if(inspect()!=='MISSING')throw Error('ENTRY_CONFLICT');fm.copy(stage,dst);if(inspect()!=='OWNED')throw Error('ENTRY_READBACK');if(exact(fm,stage))fm.remove(stage);return 'CREATED'}
 // Explicitly confirmed repair only. Never touch the data store or the other root.
 function repair(){
  const initial=inspect();if(initial==='OWNED')return 'OWNED';if(initial==='MISSING')return ensure();if(initial!=='UNKNOWN_ENTRY'||fm.isDirectory(dst))throw Error(initial);
  const old=fm.read(dst);if(!old)throw Error('ENTRY_BACKUP_READ');const ob=old.getBytes(),oh=hash(ob);if(ob.length>LIMIT)throw Error('ENTRY_BACKUP_LIMIT');
  const id=nonce();if(!/^[a-f0-9]{32}$/.test(id))throw Error('ENTRY_NONCE');
  const backup=fm.joinPath(dir,'MoneyWidget-backup-'+id+'.txt'),stage=fm.joinPath(dir,'.sam-entry-'+id+'.tmp');
  if(fm.fileExists(backup)||fm.fileExists(stage))throw Error('ENTRY_STAGE_EXISTS');
  const same=(p,b,h)=>{if(!fm.fileExists(p)||fm.isDirectory(p))return false;const d=fm.read(p);if(!d)return false;const a=d.getBytes();return a.length===b.length&&hash(a)===h};
  fm.write(backup,old);if(!same(backup,ob,oh))throw Error('ENTRY_BACKUP_HASH');
  fm.write(stage,Data.fromString(code));if(!exact(fm,stage))throw Error('ENTRY_STAGE_HASH');
  if(inspect()!=='UNKNOWN_ENTRY'||!same(dst,ob,oh))throw Error('ENTRY_CONFLICT');
  try{fm.write(dst,Data.fromString(code));if(inspect()!=='OWNED')throw Error('ENTRY_READBACK')}
  catch(e){throw Error('ENTRY_REPAIR_STOP: '+String(e.message||e)+'；原件備份 '+backup)}
  if(exact(fm,stage))fm.remove(stage);return 'REPLACED';
 }
 return {inspect,ensure,repair};
}
module.exports={makeEntry,NAME};
