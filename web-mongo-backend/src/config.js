'use strict';
function integer(v,f,min,max,name){if(v==null||v==='')return f;if(!/^\d+$/.test(v)||+v<min||+v>max)throw new Error('Invalid '+name);return +v;}
function legalOrigin(v,prod){try{const u=new URL(v);return u.origin===v&&(u.protocol==='https:'||!prod&&u.protocol==='http:'&&u.hostname==='localhost');}catch{return false;}}
function loadConfig(e=process.env){
 const mailTransport=e.MAIL_TRANSPORT===undefined?'smtp':e.MAIL_TRANSPORT;
 if(!['smtp','brevo-api'].includes(mailTransport))throw new Error('MAIL_TRANSPORT must be smtp or brevo-api');
 const required=['MONGODB_URI','MONGODB_DB','OTP_SECRET_HEX','MASTER_ENCRYPTION_KEY','CORS_ORIGIN',...(mailTransport==='smtp'?['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM']:['BREVO_API_KEY','MAIL_FROM'])];const missing=required.filter(k=>!e[k]);if(missing.length)throw new Error('Missing configuration: '+missing.join(', '));
 const production=e.NODE_ENV==='production';if(e.MONGODB_DB!=='cryptohealth_web_staging'||!/^mongodb\+srv:\/\//.test(e.MONGODB_URI))throw new Error('Dedicated cryptohealth_web_staging Atlas database required');
 if(!/^[a-f0-9]{64}$/i.test(e.OTP_SECRET_HEX)||!/^[a-f0-9]{64}$/i.test(e.MASTER_ENCRYPTION_KEY)||e.OTP_SECRET_HEX.toLowerCase()===e.MASTER_ENCRYPTION_KEY.toLowerCase())throw new Error('Use distinct 32-byte hex OTP and encryption keys');
 if(!legalOrigin(e.CORS_ORIGIN,production))throw new Error('One exact frontend origin required');const mailFrom=mailTransport==='smtp'?e.SMTP_FROM:e.MAIL_FROM;
 if(mailTransport==='smtp'&&(!/^[a-z\d.-]+$/i.test(e.SMTP_HOST)||![465,587].includes(+e.SMTP_PORT)))throw new Error('Encrypted SMTP endpoint required');
 if(typeof mailFrom!=='string'||mailFrom.length>254||!/^[a-z\d.!#$%&'*+/=?^_`{|}~-]+@[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)+$/i.test(mailFrom))throw new Error('Verified sender address required');
 if(mailTransport==='brevo-api'&&(typeof e.BREVO_API_KEY!=='string'||!/^\S+$/.test(e.BREVO_API_KEY)||/[\x00-\x1f\x7f]/.test(e.BREVO_API_KEY)||e.BREVO_API_KEY.length>1024))throw new Error('Invalid BREVO_API_KEY');
 return {production,mongoUri:e.MONGODB_URI,dbName:e.MONGODB_DB,otpKey:Buffer.from(e.OTP_SECRET_HEX,'hex'),masterKey:e.MASTER_ENCRYPTION_KEY,origin:e.CORS_ORIGIN,mailTransport,mailFrom,brevoApiKey:mailTransport==='brevo-api'?e.BREVO_API_KEY:undefined,smtpHost:e.SMTP_HOST,smtpPort:+e.SMTP_PORT,smtpUser:e.SMTP_USER,smtpPassword:e.SMTP_PASSWORD,smtpFrom:e.SMTP_FROM,port:integer(e.PORT,5001,1,65535,'PORT'),trustProxy:e.TRUST_PROXY_HOPS==='1'?1:0,hourlyMailLimit:integer(e.HOURLY_MAIL_LIMIT,25,1,1000,'HOURLY_MAIL_LIMIT'),dailyMailLimit:integer(e.DAILY_MAIL_LIMIT,100,1,10000,'DAILY_MAIL_LIMIT'),adminEmail:e.ADMIN_EMAIL?.trim().toLowerCase()||null};
}
module.exports={loadConfig};
