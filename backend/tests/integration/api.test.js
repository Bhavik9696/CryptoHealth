// Exercise the actual Express routes/services against an isolated in-memory
// Supabase substitute. No cloud credentials or patient data are needed.
// Supabase policy/migration behavior must be tested separately on a real instance.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const key = crypto.randomBytes(32).toString('hex');
process.env.MASTER_ENCRYPTION_KEY = key;
process.env.NODE_ENV = 'test';
const { generateSigningKeyPair } = require('../../src/crypto/signatures');
const { encryptBuffer } = require('../../src/crypto/envelopeEncryption');
const id = () => crypto.randomUUID();
const patient = id(), other = id(), doctor = id(), hospitalAdmin = id(), unverified = id(), hospital = id(), otherHospital = id();
const profiles = [{id: patient, role:'patient'}, {id:other,role:'patient'}, {id:doctor,role:'doctor'}, {id:unverified,role:'doctor'}, {id:hospitalAdmin,role:'hospital_admin'}].map(p=>({...p,full_name:'Synthetic user'}));
const keys = generateSigningKeyPair();
const wrapped = encryptBuffer(Buffer.from(keys.privateKey,'base64'), key);
const hospitals = [{id:hospital,name:'Synthetic Clinic',is_verified:true,signing_public_key:keys.publicKey,signing_private_key_encrypted:JSON.stringify({ciphertext:wrapped.ciphertext.toString('base64'),metadata:wrapped.metadata})},{id:otherHospital,name:'Synthetic Specialist Centre',is_verified:true}];
const tables = {profiles, hospitals, hospital_staff:[{id:id(),user_id:hospitalAdmin,hospital_id:hospital,is_active:true,role:'admin'}], doctors:[{id:id(),user_id:doctor,hospital_id:otherHospital,is_active:true,is_verified:true},{id:id(),user_id:unverified,hospital_id:otherHospital,is_active:true,is_verified:false}],patient_links:[],medical_reports:[],access_grants:[],audit_logs:[]};
const files = new Map();
class Query {
  constructor(table){this.table=table;this.filters=[];this.op='select';this.fields='*';}
  select(fields='*'){this.fields=fields;return this}
  eq(k,v){this.filters.push(r=>r[k]===v);return this}
  neq(k,v){this.filters.push(r=>r[k]!==v);return this}
  gt(k,v){this.filters.push(r=>r[k]>v);return this}
  lt(k,v){this.filters.push(r=>r[k]<v);return this}
  limit(){return this} order(){return this} range(){return this}
  insert(value){this.op='insert';this.value=value;return this}
  update(value){this.op='update';this.value=value;return this}
  single(){this.one=true;return this}
  maybeSingle(){this.one=true;return this}
  then(resolve,reject){try {resolve(this.execute())}catch(e){reject(e)}}
  execute(){
    let rows=tables[this.table].filter(r=>this.filters.every(f=>f(r)));
    if(this.op==='insert'){const row={id:id(),created_at:new Date().toISOString(),uploaded_at:new Date().toISOString(),...this.value};tables[this.table].push(row);rows=[row]}
    if(this.op==='update') rows.forEach(r=>Object.assign(r,this.value));
    const data=rows.map(r=>{
      const row={...r};
      if(this.fields.includes('hospitals(')) row.hospitals=hospitals.find(h=>h.id===r.hospital_id);
      if(this.fields.includes('profiles:patient_id')) row.profiles=profiles.find(p=>p.id===r.patient_id);
      if(this.fields.includes('medical_reports:report_id')) row.medical_reports=tables.medical_reports.find(p=>p.id===r.report_id);
      if(!this.fields.includes('*')&&!this.fields.includes('(')) {
        return Object.fromEntries(this.fields.split(',').map(k=>[k.trim(),row[k.trim()]]));
      }
      return row;
    });
    return {data:this.one?data[0]??null:data,error:null,count:data.length}
  }
}
const client={from:t=>new Query(t),storage:{from:()=>({
  upload:async(p,b)=>{files.set(p,Buffer.from(b));return {error:null}},
  download:async p=>({data:files.has(p)?new Blob([files.get(p)]):null,error:null}),
  remove:async paths=>{paths.forEach(p=>files.delete(p));return {error:null}},
})},auth:{getUser:async token=>({data:{user:profiles.find(p=>p.id===token)??null},error:null})}};
require.cache[require.resolve('../../src/config/supabase')]={exports:{supabase:client,supabaseAdmin:client,createAuthClient:()=>client}};
const app=require('../../src/app');
test('Secure cross-hospital MVP: link, encrypt/sign, own report, doctor share, replay, revoke, expiry, tamper', async t=>{
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port+'/api';
  async function req(path,token,method='GET',body) {
    const headers=token?{Authorization:'Bearer '+token}:{};
    if(body && !(body instanceof FormData)) {headers['Content-Type']='application/json';body=JSON.stringify(body)}
    const res=await fetch(base+path,{method,headers,body});
    const data=res.headers.get('content-type')?.includes('application/json')?await res.json():Buffer.from(await res.arrayBuffer());
    return {status:res.status,data,headers:res.headers}
  }
  assert.equal((await req('/health')).status,200);
  assert.equal((await req('/reports')).status,401);
  const link=await req('/patient-links/generate',patient,'POST');
  assert.equal(link.status,201,JSON.stringify(link.data));
  const code=link.data.data.code;
  assert.equal((await req('/patient-links/resolve',hospitalAdmin,'POST',{code,hospitalId:otherHospital})).status,403);
  assert.equal((await req('/patient-links/resolve',hospitalAdmin,'POST',{code,hospitalId:hospital})).status,200);
  assert.equal((await req('/patient-links/resolve',hospitalAdmin,'POST',{code,hospitalId:hospital})).status,409);
  const payload=Buffer.from('%PDF-1.4\nSynthetic test file only\n%%EOF');
  const form=new FormData();form.append('file',new Blob([payload],{type:'application/pdf'}),'synthetic.pdf');form.append('patient_id',patient);form.append('report_type','Other');
  const uploaded=await req('/reports',hospitalAdmin,'POST',form);
  assert.equal(uploaded.status,201,JSON.stringify(uploaded.data));
  const reportId=uploaded.data.data.id;
  assert(!uploaded.data.data.encryption_metadata);
  const report=tables.medical_reports.find(r=>r.id===reportId);
  assert.notDeepEqual(files.get(report.file_path),payload);
  assert.equal((await req('/reports/'+reportId,other)).status,403);
  assert.equal((await req('/reports/'+reportId+'/file',doctor)).status,403);
  const own=await req('/reports/'+reportId+'/file',patient);
  assert.equal(own.status,200);assert.deepEqual(own.data,payload);
  const verify=await req('/verification/reports/'+reportId,patient);
  assert.equal(verify.status,200);assert(verify.data.data.signature_valid && verify.data.data.hash_valid);
  async function share(){const r=await req('/sharing',patient,'POST',{report_id:reportId,duration_minutes:30,can_view:true,max_uses:1});assert.equal(r.status,201,JSON.stringify(r.data));return r.data.data}
  const shared=await share();
  assert(!tables.access_grants.some(g=>JSON.stringify(g).includes(shared.access_token)));
  assert.equal((await req('/sharing/validate',unverified,'POST',{token:shared.access_token})).status,403);
  const preview=await req('/sharing/validate',doctor,'POST',{token:shared.access_token});
  assert.equal(preview.status,200);assert.equal(preview.data.data.grant.useCount,0);
  const redeemed=await req('/sharing/file',doctor,'POST',{token:shared.access_token});
  assert.equal(redeemed.status,200,JSON.stringify(redeemed.data));assert.deepEqual(redeemed.data,payload);assert.equal(redeemed.headers.get('X-Issuer-Verified'),'true');
  assert.equal((await req('/sharing/file',doctor,'POST',{token:shared.access_token})).status,403);
  const revoked=await share();assert.equal((await req('/sharing/'+revoked.id+'/revoke',patient,'POST')).status,200);
  assert.equal((await req('/sharing/file',doctor,'POST',{token:revoked.access_token})).status,403);
  const expired=await share();tables.access_grants.find(g=>g.id===expired.id).expires_at=new Date(0).toISOString();
  assert.equal((await req('/sharing/file',doctor,'POST',{token:expired.access_token})).status,403);
  files.get(report.file_path)[0]^=1;
  assert.notEqual((await req('/reports/'+reportId+'/file',patient)).status,200);
  assert(tables.audit_logs.some(l=>l.result==='denied'));
  assert(tables.audit_logs.some(l=>l.action==='REPORT_VIEWED'));
});
