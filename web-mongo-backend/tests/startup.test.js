'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {main}=require('../src/server');const {safeDiagnostic}=require('../src/startup-diagnostics');const {createMailer}=require('../src/email');

const secret='never-log-mongodb+srv://user:password@private-host/key@example.com';
const error=(props={})=>Object.assign(Error(secret),props);
function harness({failed,thrown=error(),mailVerify}={}){
 const calls=[];class Client{constructor(){calls.push('atlas-init');if(failed==='atlas-init')throw thrown}async connect(){calls.push('atlas-connect');if(failed==='atlas-connect')throw thrown}db(){return{}}async close(){calls.push('atlas-close');}}
 return {calls,deps:{loadConfig(){calls.push('configuration');if(failed==='configuration')throw thrown;return{mongoUri:secret,dbName:'cryptohealth_web_staging'};},MongoClient:Client,createMongoStore:()=>({async prepare(){calls.push('atlas-prepare');if(failed==='atlas-prepare')throw thrown;}}),createMailer(){calls.push('mail-init');if(failed==='mail-init')throw thrown;return{async verify(){calls.push('mail-verify');if(failed==='mail-verify')throw thrown;return mailVerify??true;},close(){calls.push('mail-close')}};},createApp(){calls.push('http-listen');throw thrown;}}};
}
test('startup reports stages safely, never exposes provider messages, and never listens after failed readiness',async()=>{
 for(const stage of ['configuration','atlas-init','atlas-connect','atlas-prepare','mail-init','mail-verify','http-listen']){
  const h=harness({failed:stage});await assert.rejects(()=>main(h.deps),e=>e.message.includes('"stage":"'+stage+'"')&&!e.message.includes(secret));
  if(stage!=='http-listen')assert.ok(!h.calls.includes('http-listen'));
  if(['atlas-connect','atlas-prepare','mail-init','mail-verify','http-listen'].includes(stage))assert.ok(h.calls.includes('atlas-close'));
  if(['mail-verify','http-listen'].includes(stage))assert.ok(h.calls.includes('mail-close'));
 }
 const h=harness({mailVerify:false});await assert.rejects(()=>main(h.deps),/"type":"verification-false"/);assert.ok(!h.calls.includes('http-listen'));
});
test('Atlas diagnostic allowlists types and codes; raw names, messages, stack and nested values are excluded',async()=>{
 const h=harness({failed:'atlas-connect',thrown:error({name:'MongoServerError',code:18,cause:error({code:secret})})});
 await assert.rejects(()=>main(h.deps),e=>e.message.endsWith('{"stage":"atlas-connect","type":"MongoServerError","code":18}'));
 assert.equal(safeDiagnostic('atlas-prepare',error({name:secret,code:secret})), 'CryptoHealth startup failed {"stage":"atlas-prepare"}');
 assert.match(safeDiagnostic('atlas-connect',error({name:'MongoServerSelectionError',cause:error({code:'ENOTFOUND'})})),/"code":"ENOTFOUND"/);
});
test('Brevo status types and codes are safe through actual mail adapter and startup entrypoint',async()=>{
 for(const [fetchImpl,type,status] of [
  [async()=>new Response(secret,{status:403}),'provider-http',403],
  [async()=>{throw error({name:'TimeoutError'})},'provider-timeout'],
  [async()=>{throw error()},'provider-network'],
  [async()=>new Response(secret,{status:200}),'provider-response'],
  [async()=>Response.json({senders:[]}),'sender-inactive']
 ]){
  const h=harness();h.deps.createMailer=()=>createMailer({mailTransport:'brevo-api',mailFrom:'sender@example.com',brevoApiKey:secret},{fetchImpl});
  await assert.rejects(()=>main(h.deps),e=>e.message.includes('"stage":"mail-verify"')&&e.message.includes('"type":"'+type+'"')&&(!status||e.message.includes('"http_status":'+status))&&!e.message.includes(secret));assert.ok(!h.calls.includes('http-listen'));
 }
 const h=harness();h.deps.createMailer=()=>createMailer({mailTransport:'smtp',smtpPort:587},{createTransport:()=>({verify:async()=>{throw error({code:'EAUTH',responseCode:535})},close(){}})});
 await assert.rejects(()=>main(h.deps),e=>e.message.endsWith('{"stage":"mail-verify","type":"smtp-verification","code":"EAUTH","smtp_status":535}'));
});
