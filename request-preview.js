'use strict';
// Local-only request preview and minimal validation envelope. No transport or storage.
const CZRequestPreview=(()=>{
 const ensure=(ok,msg)=>{if(!ok)throw Error(msg)};
 const hex=x=>typeof x==='string'&&/^#[a-f0-9]{6}$/i.test(x)?x.toUpperCase():null;
 const clean=x=>String(x??'').trim();
 const available=f=>f.available===true&&hex(f.color_reference);
 function descriptiveColor(ref,material,filaments){
  const names=[...new Set(filaments.filter(f=>f.material===material&&hex(f.color_reference)===ref&&typeof f.color_name==='string'&&f.color_name.trim()).map(f=>f.color_name.trim()))];
  if(names.length===1)return names[0];
  const exact={'#FFFFFF':'Branco','#000000':'Preto','#808080':'Cinzento','#E4BD68':'Dourado'};if(exact[ref])return exact[ref];
  const [r,g,b]=ref.slice(1).match(/../g).map(x=>parseInt(x,16)/255),v=Math.max(r,g,b),d=v-Math.min(r,g,b),sat=v?d/v:0;
  let h=0;if(d){h=(v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4)*60;if(h<0)h+=360;}
  let name=v<.13?'Preto':sat<.12?(v>.91?'Branco':'Cinzento'):h<15||h>=345?'Vermelho':h<45?(v<.66?'Castanho':'Laranja'):h<70?'Amarelo':h<165?'Verde':h<195?'Turquesa':h<255?'Azul':h<295?'Roxo':'Rosa';
  return name+' (aprox.)';
 }
 function describeModel(model,choice,filaments){
  const custom=model.articleMode==='custom';
  ensure(['custom','view'].includes(model.articleMode)&&Array.isArray(model.parts),'Modelo indisponível.');
  const colors=filaments.filter(available);
  if(custom)ensure(choice&&Array.isArray(choice.values)&&choice.values.length===model.parts.length,'Confirma primeiro as cores no personalizador 3D.');
  const zones=[];
  const parts=model.parts.map((p,i)=>{
   let lo=Infinity,hi=-Infinity;
   for(let j=1;j<p.v.length;j+=3){lo=Math.min(lo,p.v[j]);hi=Math.max(hi,p.v[j]);}
   if(custom)ensure(Array.isArray(choice.values[i])&&choice.values[i].length===p.zones.length,'Confirma novamente as cores.');
   const rows=p.zones.map((z,j)=>{
    const original=hex(z.original), originalId=z.originalId??null;
    const match=colors.find(f=>f.id===originalId&&hex(f.color_reference)===original);
    const v=custom?choice.values[i][j]:{hex:original,filamentId:match?.id??null};
    ensure(v&&hex(v.hex),'Cor inválida.');
    const ref=hex(v.hex),id=v.filamentId??null;
    const unchanged=ref===original&&id===originalId;
    const f=colors.find(f=>f.id===id&&hex(f.color_reference)===ref);
    const fixed=!!(p.fixed||z.fixed||!custom);
    const eligible=Boolean(f&&!fixed&&(z.allowedMaterials?z.allowedMaterials.includes(f.material):f.material.split(' ')[0]===z.mat.split(' ')[0])&&(!z.allowedIds||z.allowedIds.includes(f.id)));
    if(custom&&!unchanged)ensure(eligible,'Escolha não autorizada em '+p.name+'. Confirma novamente as cores.');
    zones.push({group:z.group,unchanged,id,ref,eligible});
    return {part:p.name,zone:j+1,zoneCount:p.zones.length,hex:ref,material:f?.material||z.mat,color:f?.color_name||descriptiveColor(ref,z.mat,filaments),brand:f?.brand||null,filamentId:f?.id??null,fixed};
   });
   return {i,height:Number.isFinite(lo)&&Number.isFinite(hi)?lo/2+hi/2:0,rows};
  });
  if(custom)for(const z of zones)if(z.group&&!z.unchanged)ensure(zones.filter(w=>w.group===z.group).every(w=>w.eligible&&w.id===z.id&&w.ref===z.ref),'Grupo de cores inconsistente.');
  return parts.sort((a,b)=>b.height-a.height||a.i-b.i).flatMap(p=>p.rows);
 }
 function build({item,model,revision,choice,allowed,filaments,fields}){
  const mode=model?.articleMode??'off';
  ensure(['off','view','custom'].includes(mode),'Modo de artigo inválido.');
  const name=clean(fields.name),email=clean(fields.email),phone=clean(fields.phone),message=clean(fields.message),quantity=Number(fields.quantity);
  ensure(name&&name.length<=200,'Indica um nome válido.');
  ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=254,'Indica um email válido.');
  ensure(phone.length<=100&&message.length<=3000,'Reduz o tamanho dos dados introduzidos.');
  ensure(Number.isInteger(quantity)&&quantity>=1&&quantity<=10000,'Indica uma quantidade inteira entre 1 e 10000.');
  let material,lines=[],rows=[];
  if(mode==='off'){
   material=clean(fields.material);
   ensure(allowed.length?allowed.includes(material):material==='A combinar','Seleciona um material permitido.');
   const labels=filaments.filter(f=>f.available&&allowed.includes(f.material)&&(material==='A combinar'||f.material===material)).map(f=>[f.color_name,f.color_reference,f.brand].filter(Boolean).join(' · '));
   const color=clean(fields.color);
   ensure(labels.length?labels.includes(color):color==='A combinar','Seleciona uma cor disponível.');
   lines.push('Cor pretendida: '+color);
  }else{
   ensure(revision,'Reabre o artigo para obter a revisão publicada.');
   rows=describeModel(model,choice,filaments);
   material=[...new Set(rows.map(r=>r.material))].join(' · ');
   lines.push(mode==='custom'?'Personalização 3D:':'Cores predefinidas (sem personalização):');
   for(const r of rows)lines.push(r.part+(r.zoneCount>1?' · Zona '+r.zone:'')+': '+[r.material,r.color,r.brand,r.color===r.hex?null:r.hex,r.filamentId!=null?'Filamento '+r.filamentId:null,r.fixed?'fixa':null].filter(Boolean).join(' · '));
  }
  if(message)lines.push('Mensagem: '+message);
  // In-memory representation for local checks. Never send this payload or a bypass token.
  const payload={name,email,phone,printName:item.name,printId:item.id,material,quantity,message:lines.join('\n')};
  const text=['Artigo: '+item.name,'Nome: '+name,'Email: '+email,phone?'Telefone: '+phone:null,'Quantidade: '+quantity,'Material: '+material,'',...lines].filter(x=>x!==null).join('\n');
  // Explicit allow-list: no thumbnail, geometry, display labels, admin data or token.
  const validation={articleId:item.id,mode,revision:mode==='off'?null:revision,name,email,phone,quantity,message,
    material:mode==='off'?material:'',color:mode==='off'?clean(fields.color):'',
    choices:mode==='custom'?choice.values.map(part=>part.map(v=>({hex:hex(v.hex),filamentId:v.filamentId??null}))):null};
  return {payload,text,mode,revision:mode==='off'?null:revision,rows,validation};
 }
 return Object.freeze({build,descriptiveColor});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CZRequestPreview;
