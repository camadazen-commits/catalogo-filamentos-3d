'use strict';
// C: small shared transport contract. No hardcoded project or credentials.
// The verified local UI uses the local transport. Edge transport is a draft
// for later integration; deliberately requires an explicit enable flag.
const CZ3DTransport=(()=>{
 const fields=['articleId','mode','revision','name','email','phone','quantity','message','material','color','choices'];
 const uid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
 const id=x=>Number.isSafeInteger(x)&&x>0;
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 function check(ok,msg){if(!ok)throw Error(msg);}
 function request(value){
  check(exact(value,fields)&&id(value.articleId)&&['off','view','custom'].includes(value.mode),'Formato do pedido inválido.');
  check(value.mode==='off'?value.revision===null:uid(value.revision),'Revisão inválida.');
  check(value.mode==='custom'?Array.isArray(value.choices)&&value.choices.length>0&&value.choices.every(p=>Array.isArray(p)&&p.length>0&&p.every(z=>exact(z,['hex','filamentId'])&&typeof z.hex==='string'&&/^#[a-f0-9]{6}$/i.test(z.hex)&&(z.filamentId===null||id(z.filamentId)))):value.choices===null,'Escolhas inválidas.');
  check(['name','email','phone','message','material','color'].every(k=>typeof value[k]==='string')&&Number.isSafeInteger(value.quantity),'Campos inválidos.');
  // No geometry, labels, price, credentials or other metadata.
  return Object.fromEntries(fields.map(k=>[k,value[k]]));
 }
 function create(invoke){
  check(typeof invoke==='function','Transporte indisponível.');
  return Object.freeze({
   async descriptor(articleId){
    check(id(articleId),'Artigo inválido.');
    const d=await invoke('descriptor',{articleId});
    check(exact(d,['mode','revision','bytes'])&&['off','view','custom'].includes(d.mode)&&Number.isSafeInteger(d.bytes)&&d.bytes>=0&&d.bytes<=10*1024*1024&&(d.mode==='off'?d.revision===null&&d.bytes===0:uid(d.revision)&&d.bytes>0),'Modelo indisponível.');
    return d;
   },
   async model(articleId){
    check(id(articleId),'Artigo inválido.');
    const d=await invoke('model',{articleId});
    check(exact(d,['mode','revision','model'])&&['off','view','custom'].includes(d.mode),'Modelo indisponível.');
    if(d.model?.codec==='czmesh-1')d.model=await CZMesh.decode(d.model);
    check(d.mode==='off'?d.revision===null&&d.model===null:uid(d.revision)&&obj(d.model)&&d.model.articleMode===d.mode&&Array.isArray(d.model.parts),'Modelo indisponível.');
    return d;
   },
   async preview(payload){
    const value=request(payload);
    const d=await invoke('preview',value);
    check(obj(d)&&d.ok===true&&d.persisted===false&&d.delivery==='simulated'&&d.mode===value.mode&&d.revision===value.revision&&typeof d.subject==='string'&&typeof d.text==='string','Resposta de validação inesperada.');
    return d;
   }
  });
 }
 function local(api){
  return create((op,body)=>op==='model'?api('/api/model/'+body.articleId):api('/api/request-check',body));
 }
 function edge(client,{enabled=false}={}){
  // Candidate only; a production endpoint does not exist in this package.
  check(enabled===true&&client?.functions&&typeof client.functions.invoke==='function','Integração Edge ainda desativada.');
  return create(async(op,body)=>{
   const {data,error}=await client.functions.invoke('cz3d-gateway-v1',{body:{action:op,payload:body}});
   if(error)throw Error('Serviço indisponível. Reabre o artigo.');
   return data;
  });
 }
 return Object.freeze({create,local,edge});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CZ3DTransport;
