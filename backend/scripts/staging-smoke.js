// Opt-in integration test against a dedicated, empty/synthetic staging project.
// All accounts and files are explicitly synthetic; no existing users are altered.
const { randomUUID, randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
const { createClient } = require('@supabase/supabase-js');
const { env } = require('../src/config/env');
async function main(){
  const api=process.env.CRYPTOHEALTH_STAGING_API;
  if(process.env.ALLOW_STAGING_SMOKE!=='1'||!api||process.env.CRYPTOHEALTH_STAGING_SUPABASE!==env.SUPABASE_URL) {
    throw new Error('Require ALLOW_STAGING_SMOKE=1 and matching dedicated staging API and Supabase URL.');
  }
  const admin=createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const prefix='cryptohealth-smoke-'+randomUUID().slice(0,8);
  async function req(route,token,method='GET',body,expected=200){
    const headers=token?{Authorization:'Bearer '+token}:{};
    if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
    const r=await fetch(api.replace(/\/$/,'')+'/api'+route,{method,headers,body,signal:AbortSignal.timeout(30000)});
    const data=r.headers.get('content-type')?.includes('application/json')?await r.json():Buffer.from(await r.arrayBuffer());
    assert.equal(r.status,expected,`${method} ${route.replace(/[a-f0-9]{96}/ig,'[redacted]')} returned ${r.status}`);
    return data;
  }
  const ready=await req('/ready');assert.equal(ready.ready,true);
  async function account(role){
    const email=prefix+'-'+role+'@example.com';const password=randomBytes(24).toString('base64url')+'A1!';
    const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});
    if(error||!data.user)throw new Error('Synthetic account provisioning failed');
    const {error:profileError}=await admin.from('profiles').insert({id:data.user.id,role,full_name:'Synthetic '+role+' '+prefix});
    if(profileError)throw new Error('Synthetic profile provisioning failed');
    const login=await req('/auth/login',null,'POST',{email,password});
    return {id:data.user.id,token:login.data.session.access_token};
  }
  const patient=await account('patient'),hospital=await account('hospital_admin'),doctor=await account('doctor'),operator=await account('admin');
  const facility=(await req('/hospitals',hospital.token,'POST',{name:'Synthetic '+prefix,registrationNumber:prefix},201)).data;
  await req('/hospitals/'+facility.id+'/verify',operator.token,'PATCH');
  const d=(await req('/doctors',hospital.token,'POST',{userId:doctor.id,hospitalId:facility.id,licenseNumber:prefix},201)).data;
  await req('/doctors/'+d.id+'/verify',operator.token,'PATCH');
  const link=(await req('/patient-links/generate',patient.token,'POST',{},201)).data;
  await req('/patient-links/resolve',hospital.token,'POST',{hospitalId:facility.id,code:link.code});
  const file=Buffer.from('%PDF-1.4\nSynthetic CryptoHealth staging fixture. No patient data.\n%%EOF');
  const form=new FormData();form.append('file',new Blob([file],{type:'application/pdf'}),'synthetic-smoke.pdf');form.append('patient_id',patient.id);form.append('report_type','Other');
  const report=(await req('/reports',hospital.token,'POST',form,201)).data;
  const direct=createClient(env.SUPABASE_URL,env.SUPABASE_PUBLISHABLE_KEY,{global:{headers:{Authorization:'Bearer '+patient.token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {error:denied}=await direct.from('medical_reports').select('id');
  assert(denied,'Direct browser database access unexpectedly allowed');
  const own=await req('/reports/'+report.id+'/file',patient.token);assert.deepEqual(own,file);
  const verify=(await req('/verification/reports/'+report.id,patient.token)).data;assert(verify.signature_valid&&verify.hash_valid);
  const share=(await req('/sharing',patient.token,'POST',{report_id:report.id,duration_minutes:15,can_view:true,max_uses:1,recipient_id:doctor.id},201)).data;
  const preview=await req('/sharing/validate',doctor.token,'POST',{token:share.access_token});assert.equal(preview.data.grant.useCount,0);
  assert.deepEqual(await req('/sharing/file',doctor.token,'POST',{token:share.access_token}),file);
  await req('/sharing/file',doctor.token,'POST',{token:share.access_token},403);
  console.log('Live synthetic Auth, provider approval, linking, encrypted storage, API authorization, signature, replay and byte retrieval checks passed. Synthetic fixture records remain in isolated staging.');
}
main().catch(e=>{console.error('Staging smoke failed:',e.message);process.exitCode=1});
