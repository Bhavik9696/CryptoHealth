'use strict';
function integer(v,f,min,max,name){if(v==null||v==='')return f;if(!/^\d+$/.test(v)||+v<min||+v>max)throw new Error('Invalid '+name);return +v;}
function legalOrigin(v,prod){try{const u=new URL(v);return u.origin===v&&(u.protocol==='https:'||!prod&&u.protocol==='http:'&&u.hostname==='localhost');}catch{return false;}}
function loadConfig(e=process.env){
 const required=['MONGODB_URI','MONGODB_DB','OTP_SECRET_HEX','MASTER_ENCRYPTION_KEY','CORS_ORIGIN','SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM'];const missing=required.filter(k=>!e[k]);if(missing.length)throw new Error('Missing configuration: '+missing.join(', '));
 const production=e.NODE_ENV==='production';if(e.MONGODB_DB!=='cryptohealth_web_staging'||!/^mongodb\+srv:\/\//.test(e.MONGODB_URI))throw new Error('Dedicated cryptohealth_web_staging Atlas database required');
 if(!/^[a-f0-9]{64}$/i.test(e.OTP_SECRET_HEX)||!/^[a-f0-9]{64}$/i.test(e.MASTER_ENCRYPTION_KEY)||e.OTP_SECRET_HEX.toLowerCase()===e.MASTER_ENCRYPTION_KEY.toLowerCase())throw new Error('Use distinct 32-byte hex OTP and encryption keys');
 if(!legalOrigin(e.CORS_ORIGIN,production))throw new Error('One exact frontend origin required');if(!/^[a-z\d.-]+$/i.test(e.SMTP_HOST)||![465,587].includes(+e.SMTP_PORT))throw new Error('Encrypted SMTP endpoint required');if(!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(e.SMTP_FROM))throw new Error('Verified sender address required');
 return {production,mongoUri:e.MONGODB_URI,dbName:e.MONGODB_DB,otpKey:Buffer.from(e.OTP_SECRET_HEX,'hex'),masterKey:e.MASTER_ENCRYPTION_KEY,origin:e.CORS_ORIGIN,smtpHost:e.SMTP_HOST,smtpPort:+e.SMTP_PORT,smtpUser:e.SMTP_USER,smtpPassword:e.SMTP_PASSWORD,smtpFrom:e.SMTP_FROM,port:integer(e.PORT,5001,1,65535,'PORT'),trustProxy:e.TRUST_PROXY_HOPS==='1'?1:0,hourlyMailLimit:integer(e.HOURLY_MAIL_LIMIT,25,1,1000,'HOURLY_MAIL_LIMIT'),dailyMailLimit:integer(e.DAILY_MAIL_LIMIT,100,1,10000,'DAILY_MAIL_LIMIT'),adminEmail:e.ADMIN_EMAIL?.trim().toLowerCase()||null};
}
module.exports={loadConfig};
