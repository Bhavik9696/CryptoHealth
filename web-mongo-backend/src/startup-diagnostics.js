'use strict';
// Values from external errors are never printed verbatim. Only known constant
// diagnostic labels and numeric provider status codes leave this boundary.
const stages=new Set(['configuration','atlas-init','atlas-connect','atlas-prepare','mail-init','mail-verify','http-listen']);
const types=new Set(['MongoParseError','MongoInvalidArgumentError','MongoServerSelectionError','MongoServerError','MongoNetworkError','MongoNetworkTimeoutError','MongoOperationTimeoutError','MongoAuthenticationError','MongoTopologyClosedError','MongoCompatibilityError','MongoWriteConcernError','TypeError','TimeoutError','AbortError']);
const codes=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','EHOSTUNREACH','ENETUNREACH','CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID','EAUTH','ECONNECTION','ESOCKET','ETLS','EDNS','ETIMEDOUT','EPROTOCOL','EENVELOPE']);
const mailKinds=new Set(['provider-http','provider-network','provider-timeout','provider-response','sender-inactive','smtp-verification','verification-false']);
const mongoCodes=new Set([13,18,26,48,50,67,85,86,11000,8000]);
function safeDiagnostic(stage,error){
 const detail={stage:stages.has(stage)?stage:'unknown'};
 if(stage==='mail-verify'){
  if(mailKinds.has(error?.diagnosticKind))detail.type=error.diagnosticKind;
  if(Number.isInteger(error?.providerStatus)&&error.providerStatus>=100&&error.providerStatus<=599)detail.http_status=error.providerStatus;
  if(codes.has(error?.code))detail.code=error.code;
  if(Number.isInteger(error?.smtpStatus)&&error.smtpStatus>=400&&error.smtpStatus<=599)detail.smtp_status=error.smtpStatus;
 }else if(stage==='atlas-connect'||stage==='atlas-prepare'||stage==='atlas-init'){
  if(types.has(error?.name))detail.type=error.name;
  const nested=error?.cause;
  if(mongoCodes.has(error?.code))detail.code=error.code;
  else if(codes.has(error?.code))detail.code=error.code;
  else if(mongoCodes.has(nested?.code)||codes.has(nested?.code))detail.code=nested.code;
 }
 return 'CryptoHealth startup failed '+JSON.stringify(detail);
}
module.exports={safeDiagnostic};
