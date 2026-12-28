'use strict';
const crypto=require('node:crypto');const {fail,label,UUID}=require('./auth');
const newId=()=>crypto.randomUUID();const id=v=>{if(typeof v!=='string'||!UUID.test(v))fail(400,'Invalid identifier');return v;};
const role=(u,...allowed)=>{if(!u||!allowed.includes(u.role))fail(403,'Permission denied');};
const must=(record,name='Record')=>{if(!record)fail(404,name+' not found');return record;};
const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const pageOf=q=>({page:Math.min(1000,Math.max(1,Number.parseInt(q?.page,10)||1)),limit:Math.min(100,Math.max(1,Number.parseInt(q?.limit,10)||20))});
const pagination=(p,total)=>({...p,total,totalPages:Math.ceil(total/p.limit)});
const patientProfile=a=>({id:a._id,patient_id:'PAT-'+a._id.slice(0,8).toUpperCase(),full_name:a.full_name,created_at:a.created_at});
const publicHospital=h=>({id:h._id,name:h.name,registration_number:h.registration_number,address:h.address,city:h.city,state:h.state,phone:h.phone,email:h.email,is_verified:h.is_verified,created_at:h.created_at,updated_at:h.updated_at,signing_public_key:h.signing_public_key});
const publicDoctor=(d,h,a)=>({id:d._id,user_id:d.user_id,hospital_id:d.hospital_id,license_number:d.license_number,specialization:d.specialization,is_verified:d.is_verified,is_active:d.is_active,created_at:d.created_at,updated_at:d.updated_at,hospitals:h?publicHospital(h):undefined,profiles:a?{id:a._id,full_name:a.full_name,role:a.role}:undefined});
const liveStatus=['PENDING','VERIFIED','INVALID'];
async function provider(tx,u,{hospitalId=null,pending=false,staffAdmin=false}={}){role(u,'doctor','hospital_admin');const m=await tx.get(u.role==='doctor'?'doctors':'staff',{user_id:u._id,is_active:true});if(!m||hospitalId&&m.hospital_id!==hospitalId||staffAdmin&&(u.role!=='hospital_admin'||m.role!=='admin')||!pending&&u.role==='doctor'&&!m.is_verified)fail(403,'Active verified provider membership required');const h=await tx.get('hospitals',{_id:m.hospital_id});if(!h||!pending&&!h.is_verified)fail(403,'Hospital verification required');return {membership:m,hospital:h};}
async function linked(tx,patientId,hospitalId){return!!await tx.get('links',{patient_id:patientId,used_by_hospital_id:hospitalId,used:true});}
async function audit(tx,u,action,type,resourceId,patientId=null,result='success',metadata=null,now=new Date()){await tx.insert('audit',{_id:newId(),actor_id:u._id,actor_role:u.role,action,resource_type:type,resource_id:resourceId||null,patient_id:patientId||null,result,metadata,created_at:now});}
function response(res,data,message='OK',status=200){return res.status(status).json({success:true,message,data});}
function paged(res,data,p,total,message='OK'){return res.json({success:true,message,data,...pagination(p,total)});}
async function listPage(tx,collection,filter,p,sort,projection){const rows=await tx.list(collection,filter,{skip:(p.page-1)*p.limit,limit:p.limit,sort,projection});const total=await tx.count(collection,filter);return {rows,total};}
async function mapAsync(rows,fn){const result=[];for(const row of rows)result.push(await fn(row));return result;}
module.exports={mapAsync,newId,id,role,must,escapeRegex,pageOf,pagination,patientProfile,publicHospital,publicDoctor,liveStatus,provider,linked,audit,response,paged,listPage,label,fail};
