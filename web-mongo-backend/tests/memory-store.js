'use strict';
// Test-only transaction model; runtime uses MongoDB exclusively.
const {NAMES}=require('../src/store');
const clone=x=>structuredClone(x);
const match=(row,f={})=>Object.entries(f).every(([k,v])=>{
 if(k==='$or')return v.some(x=>match(row,x));const a=row[k];if(v&&typeof v==='object'&&!Array.isArray(v)&&!(v instanceof Date))return Object.entries(v).every(([op,b])=>op==='$gt'?a>b:op==='$lt'?a<b:op==='$lte'?a<=b:op==='$in'?b.includes(a):op==='$ne'?a!==b:op==='$regex'?new RegExp(b,v.$options||'').test(a||''):op==='$options'?true:false);return v===null?a==null:v instanceof Date?a instanceof Date&&a.getTime()===v.getTime():a===v;
});
function createMemoryStore(){let state=Object.fromEntries(NAMES.map(n=>[n,new Map()])),queue=Promise.resolve();const withLock=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
 function methods(db){return {
 async get(n,f){const r=[...db[n].values()].find(x=>match(x,f));return r?clone(r):null;},
 async list(n,f={},o={}){let rows=[...db[n].values()].filter(x=>match(x,f));for(const [k,dir] of Object.entries(o.sort||{}))rows.sort((a,b)=>a[k]>b[k]?dir:a[k]<b[k]?-dir:0);rows=rows.slice(o.skip||0,o.limit?(o.skip||0)+o.limit:undefined);if(o.projection)rows=rows.map(r=>Object.fromEntries(Object.keys(o.projection).filter(k=>o.projection[k]&&r[k]!==undefined).map(k=>[k,r[k]])));return clone(rows);},
 async count(n,f){return [...db[n].values()].filter(x=>match(x,f)).length;},
 async insert(n,r){if(db[n].has(r._id)||n==='accounts'&&[...db[n].values()].some(x=>x.email===r.email))throw Object.assign(Error('Duplicate'),{code:11000});db[n].set(r._id,clone(r));return clone(r);},
 async update(n,f,d){const r=[...db[n].values()].find(x=>match(x,f));if(!r)return null;for(const [k,v] of Object.entries(d.$set||{}))r[k]=clone(v);for(const [k,v] of Object.entries(d.$inc||{}))r[k]=(r[k]||0)+v;for(const k of Object.keys(d.$unset||{}))delete r[k];return clone(r);},
 async remove(n,f){for(const r of db[n].values())if(match(r,f))db[n].delete(r._id);},
 };}
 const direct=Object.fromEntries(['get','list','count','insert','update','remove'].map(k=>[k,(...args)=>withLock(()=>methods(state)[k](...args))]));
 return {...direct,state:()=>state,ping:async()=>true,transaction:fn=>withLock(async()=>{const snapshot=clone(state);const result=await fn(methods(snapshot));state=snapshot;return result;}),rate:(id,expiresAt)=>withLock(()=>{const x=state.counters.get(id)||{_id:id,count:0,expiresAt};x.count++;state.counters.set(id,x);return x.count;}),cooldown:(id,now,expiresAt)=>withLock(()=>{const old=state.counters.get(id);if(old?.expiresAt>now)return false;state.counters.set(id,{_id:id,expiresAt});return true;})};
}
module.exports={createMemoryStore};
