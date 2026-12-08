'use strict';
// Desktop contract double backed by real SQLite, never part of Scriptable build.
const {DatabaseSync}=require('node:sqlite');
function sqliteRPC(file){const db=new DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS revisions(rev INTEGER PRIMARY KEY, raw TEXT NOT NULL); CREATE TABLE IF NOT EXISTS blobs(store TEXT,key TEXT,raw TEXT NOT NULL,PRIMARY KEY(store,key));');
const head=()=>db.prepare('SELECT max(rev) n FROM revisions').get().n??-1,read=n=>db.prepare('SELECT raw FROM revisions WHERE rev=?').get(n)?.raw??null,blob=(store,key)=>db.prepare('SELECT raw FROM blobs WHERE store=? AND key=?').get(store,key)?.raw??null;
async function rpc(r){if(r.kind==='head')return {revision:head()};if(r.kind==='read')return read(r.revision);if(r.kind==='blob')return blob(r.store,r.key);if(r.kind==='snapshot'){const n=head(),records={};for(const id of new Set([n,...r.revisions])){const raw=read(id);if(raw!==null)records[id]=raw}return {revision:n,records}}
 if(r.kind!=='commit')throw Error('RPC');db.exec('BEGIN IMMEDIATE');try{const n=r.expected+1,prior=read(n);let res;if(prior!==null)res={status:prior===r.raw?'ALREADY_COMMITTED':'CONFLICT',revision:n};else if(head()!==r.expected)res={status:'CONFLICT'};else{for(const b of r.blobs){const old=blob(b.store,b.key);if(old!==null&&old!==b.raw)throw Error('BLOB_COLLISION');if(old===null)db.prepare('INSERT INTO blobs VALUES(?,?,?)').run(b.store,b.key,b.raw)}db.prepare('INSERT INTO revisions VALUES(?,?)').run(n,r.raw);if(r.abort)throw Error('TX_ABORTED');res={status:'COMMITTED',revision:n}}db.exec('COMMIT');return res}catch(e){db.exec('ROLLBACK');throw e}}
 return {rpc,close:()=>db.close()};
}
module.exports={sqliteRPC};
