'use strict';
const nodemailer=require('nodemailer');
const {normalizeEmail}=require('./auth');
const SEND_URL='https://api.brevo.com/v3/smtp/email';
const SENDERS_URL='https://api.brevo.com/v3/senders';
const REQUEST_TIMEOUT_MS=10000;
const MAX_RESPONSE_BYTES=256*1024;
const SUBJECT='Your CryptoHealth web verification code';
const SENDER_NAME='CryptoHealth Staging';
function text(code){if(typeof code!=='string'||!/^\d{6}$/.test(code))throw Error('Invalid verification code');return `Your verification code is ${code}. It expires in ten minutes and can be used once. If you did not request it, ignore this email. CryptoHealth staging is for synthetic data only.`;}
async function boundedJson(response){
 if(!response.body)throw Error('Empty provider response');
 const reader=response.body.getReader();let bytes=0;const chunks=[];
 try{for(;;){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>MAX_RESPONSE_BYTES){await reader.cancel();throw Error('Provider response too large');}chunks.push(Buffer.from(r.value));}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}finally{reader.releaseLock();}
}
function mailError(kind,{status,code,smtpStatus}={}){
 const error=Error('Email service unavailable');
 error.diagnosticKind=kind;
 if(Number.isInteger(status))error.providerStatus=status;
 if(typeof code==='string')error.code=code;
 if(Number.isInteger(smtpStatus))error.smtpStatus=smtpStatus;
 return error;
}
function createBrevoMailer(c,fetchImpl){
 const from=normalizeEmail(c.mailFrom);
 if(typeof c.brevoApiKey!=='string'||!c.brevoApiKey)throw Error('Mail transport not configured');
 // Fixed provider hosts, no redirects, no retries; an ambiguous response must not
 // result in a second delivery. Never include provider bodies or secrets in errors.
 async function request(url,method,body,expected){
  let response;
  try{
   response=await fetchImpl(url,{method,headers:{'api-key':c.brevoApiKey,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS)});
  }catch(error){throw mailError(error?.name==='TimeoutError'||error?.name==='AbortError'?'provider-timeout':'provider-network');}
  if(response.status!==expected){try{await response.body?.cancel();}catch{}throw mailError('provider-http',{status:response.status});}
  try{return await boundedJson(response);}catch(error){throw mailError(error?.name==='TimeoutError'||error?.name==='AbortError'?'provider-timeout':'provider-response');}
 }
 return {
  async verify(){
   const domain=from.split('@')[1];
   const result=await request(`${SENDERS_URL}?domain=${encodeURIComponent(domain)}`,'GET',null,200);
   if(!Array.isArray(result?.senders)||!result.senders.some(s=>s?.active===true&&typeof s.email==='string'&&s.email.toLowerCase()===from))throw mailError('sender-inactive');
   return true;
  },
  async sendCode(to,code){
   const recipient=normalizeEmail(to);
   const result=await request(SEND_URL,'POST',{sender:{name:SENDER_NAME,email:from},to:[{email:recipient}],subject:SUBJECT,textContent:text(code)},201);
   if(typeof result?.messageId!=='string'||!result.messageId.trim())throw Error('Brevo email delivery acceptance unconfirmed');
  },
  close(){},
 };
}
function createMailer(c,{fetchImpl=globalThis.fetch,createTransport=nodemailer.createTransport}={}){
 const mode=c.mailTransport??'smtp';
 if(mode==='brevo-api')return createBrevoMailer(c,fetchImpl);
 if(mode!=='smtp')throw Error('Unsupported mail transport');
 const t=createTransport({host:c.smtpHost,port:c.smtpPort,secure:c.smtpPort===465,requireTLS:c.smtpPort===587,auth:{user:c.smtpUser,pass:c.smtpPassword},tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:10000,disableFileAccess:true,disableUrlAccess:true,logger:false,debug:false});
 return {async verify(){try{return await t.verify();}catch(error){throw mailError('smtp-verification',{code:error?.code,smtpStatus:error?.responseCode});}},async sendCode(to,code){try{const r=await t.sendMail({from:{name:SENDER_NAME,address:c.smtpFrom},to:normalizeEmail(to),subject:SUBJECT,text:text(code)});if(!r.accepted?.length||r.rejected?.length)throw Error('SMTP recipient unavailable');}catch{throw Error('SMTP email delivery unavailable');}},close:()=>t.close()};
}
module.exports={createMailer};
