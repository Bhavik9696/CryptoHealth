'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {loadConfig}=require('../src/config');const {createMailer}=require('../src/email');
const base={NODE_ENV:'production',MONGODB_URI:'mongodb+srv://example.invalid',MONGODB_DB:'cryptohealth_web_staging',OTP_SECRET_HEX:'ab'.repeat(32),MASTER_ENCRYPTION_KEY:'cd'.repeat(32),CORS_ORIGIN:'https://web.example.com'};
const smtp={...base,SMTP_HOST:'smtp.example.com',SMTP_PORT:'587',SMTP_USER:'mock-user',SMTP_PASSWORD:'mock-password',SMTP_FROM:'sender@example.com'};
const brevo={...base,MAIL_TRANSPORT:'brevo-api',BREVO_API_KEY:'test-only-not-a-real-key',MAIL_FROM:'sender@example.com'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});

test('transport config defaults to SMTP; Brevo requires explicit mode, key and verified sender address',()=>{
 assert.equal(loadConfig(smtp).mailTransport,'smtp');assert.equal(loadConfig({...smtp,MAIL_TRANSPORT:'smtp'}).smtpPort,587);
 const c=loadConfig(brevo);assert.equal(c.mailTransport,'brevo-api');assert.equal(c.mailFrom,'sender@example.com');assert.equal(c.brevoApiKey,brevo.BREVO_API_KEY);assert.equal(c.smtpHost,undefined);
 for(const b of [{MAIL_TRANSPORT:'other'},{MAIL_TRANSPORT:''},{BREVO_API_KEY:''},{BREVO_API_KEY:'secret\nother'},{BREVO_API_KEY:' spaced '},{MAIL_FROM:''},{MAIL_FROM:'sender@example.com\ncc:other@example.com'}])assert.throws(()=>loadConfig({...brevo,...b}));
 assert.throws(()=>loadConfig({...brevo,MAIL_TRANSPORT:undefined}));assert.throws(()=>loadConfig({...smtp,SMTP_PORT:'25'}));
});

test('SMTP still verifies and sends via TLS; unknown transport fails closed',async()=>{
 let options,mail,closed=false;const mailer=createMailer(loadConfig(smtp),{createTransport:c=>{options=c;return{verify:async()=>true,sendMail:async m=>{mail=m;return{accepted:['recipient@example.com'],rejected:[]}},close(){closed=true}}}});
 assert.equal(await mailer.verify(),true);await mailer.sendCode('recipient@example.com','001234');mailer.close();assert.equal(closed,true);assert.equal(options.requireTLS,true);assert.equal(options.tls.rejectUnauthorized,true);assert.equal(options.secure,false);assert.equal(mail.from.address,'sender@example.com');assert.match(mail.text,/001234/);assert.throws(()=>createMailer({mailTransport:'oops'}));
});

test('Brevo checks the configured active sender then sends a single TLS API request with no retries or redirects',async()=>{
 const calls=[];const mailer=createMailer(loadConfig(brevo),{fetchImpl:async(url,opts)=>{calls.push({url,opts});return opts.method==='GET'?json({senders:[{active:true,email:'sender@example.com'}]}):json({messageId:'synthetic-id'},201)},createTransport:()=>{throw Error('SMTP must not be initialized')}});
 assert.equal(await mailer.verify(),true);await mailer.sendCode('test@example.com','001234');assert.equal(calls.length,2);assert.equal(calls[0].url,'https://api.brevo.com/v3/senders?domain=example.com');assert.equal(calls[1].url,'https://api.brevo.com/v3/smtp/email');
 for(const c of calls){assert.equal(c.opts.headers['api-key'],brevo.BREVO_API_KEY);assert.equal(c.opts.redirect,'error');assert.ok(c.opts.signal instanceof AbortSignal);assert.equal(c.opts.signal.aborted,false)}
 assert.equal(calls[0].opts.body,undefined);const body=JSON.parse(calls[1].opts.body);assert.equal(body.sender.email,'sender@example.com');assert.deepEqual(body.to,[{email:'test@example.com'}]);assert.match(body.textContent,/001234/);assert.equal(body.htmlContent,undefined);assert.equal(body.headers,undefined);
 await assert.rejects(()=>mailer.sendCode('bad-address','001234'));await assert.rejects(()=>mailer.sendCode('test@example.com','not-code'));assert.equal(calls.length,2);
});

test('Brevo rejects inactive/missing/incorrect sender and unrecognized readiness response',async()=>{
 for(const reply of [json({senders:[{active:false,email:'sender@example.com'}]}),json({senders:[{active:true,email:'other@example.com'}]}),json({senders:[{active:'true',email:'sender@example.com'}]}),json({}),json({private:'do not log'},401)]){
  const m=createMailer(loadConfig(brevo),{fetchImpl:async()=>reply});await assert.rejects(()=>m.verify(),e=>!e.message.includes('do not log'));
 }
});

test('Brevo rejects errors, absent acceptance, oversized body or ambiguous network failure without retrying or leaking provider details',async()=>{
 const variants=[()=>json({secret:'do not echo'},429),()=>json({secret:'do not echo'},500),()=>json({messageId:'ok'},200),()=>json({},201),()=>new Response('invalid-json do not echo',{status:201}),()=>json({messageId:'a'.repeat(300000)},201),()=>{throw Error('network secret do not echo')}];
 for(const reply of variants){let calls=0;const m=createMailer(loadConfig(brevo),{fetchImpl:async()=>{calls++;return reply()}});await assert.rejects(()=>m.sendCode('test@example.com','001234'),e=>!e.message.includes('do not echo')&&!e.message.includes('001234'));assert.equal(calls,1);}
});

test('HTTP OTP entrypoint uses mocked Brevo transport and fails closed if acceptance is ambiguous',async t=>{
 const {createApp}=require('../src/app'),{createMemoryStore}=require('./memory-store');const store=createMemoryStore(),config=loadConfig(brevo);let posts=0,failSend=false;
 const mailer=createMailer(config,{fetchImpl:async(_url,opts)=>{if(opts.method==='GET')return json({senders:[{active:true,email:'sender@example.com'}]});posts++;assert.match(JSON.parse(opts.body).textContent,/001234/);if(failSend)throw Error('ambiguous test network error');return json({messageId:'synthetic-id'},201)}});
 const server=createApp({store,mailer,config,randomCode:()=> '001234'}).listen(0,'127.0.0.1');await new Promise((r,j)=>server.once('listening',r).once('error',j));t.after(()=>new Promise(r=>server.close(r)));const origin=`http://127.0.0.1:${server.address().port}/api`;
 async function req(path,body){const r=await fetch(origin+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Origin:config.origin},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,data:await r.json()};}
 assert.equal((await req('/ready')).status,200);const first=await req('/auth/email/request',{email:'patient@example.com',mode:'register',role:'patient',fullName:'Synthetic',acceptTerms:true});assert.equal(first.status,202);assert.equal(posts,1);assert.ok(!JSON.stringify(first.data).includes('001234'));const verified=await req('/auth/email/verify',{challenge_id:first.data.data.challenge_id,code:'001234'});assert.equal(verified.status,200);assert.equal(store.state().accounts.size,1);
 failSend=true;const rejected=await req('/auth/email/request',{email:'another@example.com',mode:'register',role:'patient',fullName:'Synthetic',acceptTerms:true});assert.equal(rejected.status,503);assert.equal(posts,2);assert.equal(store.state().accounts.size,1);assert.equal(store.state().challenges.size,1);assert.ok(!JSON.stringify(rejected.data).includes('ambiguous test network error'));
});
