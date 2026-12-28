'use strict';
const NAMES=['accounts','challenges','sessions','counters','hospitals','staff','doctors','links','reports','chunks','grants','audit'];
function createMongoStore(client,db){
 const cols=Object.fromEntries(NAMES.map(n=>[n,db.collection('web_'+n)]));
 function txApi(session){const opts=session?{session}:{};return {
  get:(n,filter)=>cols[n].findOne(filter,opts),
  list:(n,filter={},options={})=>{let q=cols[n].find(filter,{...opts,projection:options.projection});if(options.sort)q=q.sort(options.sort);if(options.skip)q=q.skip(options.skip);if(options.limit)q=q.limit(options.limit);return q.toArray();},
  count:(n,filter)=>cols[n].countDocuments(filter,opts),
  insert:async(n,row)=>{await cols[n].insertOne(row,opts);return row;},
  update:(n,filter,delta)=>cols[n].findOneAndUpdate(filter,delta,{...opts,returnDocument:'after'}),
  remove:async(n,filter)=>{await cols[n].deleteMany(filter,opts);},
 };}
 return {...txApi(),async prepare(){const indexes=[
 ['accounts',{email:1},{unique:true}],['accounts',{role:1,created_at:-1},{}],['challenges',{expiresAt:1},{expireAfterSeconds:0}],['sessions',{expiresAt:1},{expireAfterSeconds:0}],['counters',{expiresAt:1},{expireAfterSeconds:0}],
 ['hospitals',{registration_number:1},{unique:true}],['staff',{user_id:1},{unique:true,partialFilterExpression:{is_active:true}}],['staff',{hospital_id:1,user_id:1},{unique:true}],['doctors',{user_id:1},{unique:true,partialFilterExpression:{is_active:true}}],['doctors',{license_number:1},{unique:true}],['links',{codeDigest:1},{unique:true,sparse:true}],['links',{patient_id:1,used_by_hospital_id:1,used:1},{}],['links',{used_by_hospital_id:1,used:1,used_at:-1},{}],
 ['reports',{patient_id:1,status:1,uploaded_at:-1},{}],['reports',{hospital_id:1,status:1,uploaded_at:-1},{}],['chunks',{report_id:1,sequence:1},{unique:true}],['grants',{access_token_hash:1},{unique:true}],['grants',{patient_id:1,created_at:-1},{}],['audit',{actor_id:1,created_at:-1},{}],['audit',{patient_id:1,created_at:-1},{}],['audit',{resource_id:1,created_at:-1},{}]];await Promise.all(indexes.map(([n,k,o])=>cols[n].createIndex(k,o)));},
 async ping(){if((await db.command({ping:1},{timeoutMS:3000})).ok!==1)return false;await client.withSession(session=>session.withTransaction(()=>cols.accounts.findOne({_id:'__readiness__'},{session}),{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'}));return true;},
 async transaction(fn){return client.withSession(session=>session.withTransaction(()=>fn(txApi(session)),{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'}));},
 async rate(id,expiresAt){try{return(await cols.counters.findOneAndUpdate({_id:id},{$inc:{count:1},$setOnInsert:{expiresAt}},{upsert:true,returnDocument:'after'})).count;}catch(e){if(e.code!==11000)throw e;return(await cols.counters.findOneAndUpdate({_id:id},{$inc:{count:1}},{returnDocument:'after'})).count;}},
 async cooldown(id,now,expiresAt){try{return!!await cols.counters.findOneAndUpdate({_id:id,expiresAt:{$lte:now}},{$set:{expiresAt}},{upsert:true,returnDocument:'after'});}catch(e){if(e.code===11000)return false;throw e;}},
 };
}
module.exports={createMongoStore,NAMES};
