'use strict';
require('dotenv').config({quiet:true});
const {MongoClient}=require('mongodb');
const {loadConfig}=require('./config');
const {createMongoStore}=require('./store');
const {createMailer}=require('./email');
const {createApp}=require('./app');
const {safeDiagnostic}=require('./startup-diagnostics');

async function main(deps={}){
 const load=deps.loadConfig||loadConfig;
 const Client=deps.MongoClient||MongoClient;
 const makeStore=deps.createMongoStore||createMongoStore;
 const makeMailer=deps.createMailer||createMailer;
 const makeApp=deps.createApp||createApp;
 let stage='configuration',client,mailer;
 async function cleanup(){try{mailer?.close();}catch{}try{await client?.close();}catch{}}
 try{
  const config=load();
  stage='atlas-init';
  client=new Client(config.mongoUri,{tls:true,tlsAllowInvalidCertificates:false,tlsAllowInvalidHostnames:false,serverSelectionTimeoutMS:5000,connectTimeoutMS:5000,timeoutMS:20000,maxPoolSize:10});
  stage='atlas-connect';await client.connect();
  stage='atlas-prepare';const store=makeStore(client,client.db(config.dbName));await store.prepare();
  stage='mail-init';mailer=makeMailer(config);
  stage='mail-verify';
  if(!await mailer.verify())throw Object.assign(Error('Mail verification failed'),{diagnosticKind:'verification-false'});
  stage='http-listen';
  const server=makeApp({store,mailer,config}).listen(config.port,'0.0.0.0',()=>console.log('CryptoHealth synthetic Mongo web API listening'));
  server.on('error',async error=>{console.error(safeDiagnostic('http-listen',error));await cleanup();process.exit(1)});
  let stopping=false;const stop=()=>{if(stopping)return;stopping=true;server.close(async()=>{await cleanup();process.exit(0)});setTimeout(()=>process.exit(1),10000).unref()};
  process.on('SIGINT',stop);process.on('SIGTERM',stop);
 }catch(error){await cleanup();throw Error(safeDiagnostic(stage,error));}
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={main};
