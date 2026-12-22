(()=>{
'use strict';
const URL_BASE='https://zvcifolrildgandjfkzy.supabase.co', KEY='sb_publishable_MX6RLJjYE1GzTom9Ath_Uw_AXPPOqPK';
if(location.origin!=='https://camadazen.com'||location.pathname!=='/admin-3d.html')return;
const $=id=>document.getElementById(id);
const client=window.supabase.createClient(URL_BASE,KEY);
const text=(id,value)=>{$(id).textContent=value;};
const hide=(id,value=true)=>{$(id).hidden=value;};
let factor=null,pending=null,activeSession=null,epoch=0,modelEpoch=0,state=null,selected=null,viewer=null,globalEnabled=false,busy=false;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
function clearEnrollment(){text('secret','');$('qr').removeAttribute('src');$('code').value='';hide('setup');pending=null;factor=null;}
function closeEditor(){modelEpoch++;viewer=null;state=null;selected=null;$('viewer').removeAttribute('src');hide('editor');text('articleStatus','');text('meshStatus','');text('storageStatus','');}
function disablePanel(message){closeEditor();hide('panel');text('accessStatus',message);hide('access',false);}
const guard=async()=>{
 const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error('Inicia sessão na área privada.');
 const session=data.session;
 if(!session.access_token)throw Error('Sessão indisponível.');
 return session;
};
async function api(action,payload={}){
 const session=await guard();
 const r=await fetch(URL_BASE+'/functions/v1/cz3d-admin-v2',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,payload}),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(45000)});
 let d;try{d=await r.json();}catch{throw Error('Serviço indisponível.');}
 if(!r.ok){const e=Error(d.error||'Operação recusada.');e.status=r.status;throw e;}return d;
}
function buttons(){
 $('save').disabled=busy||!viewer;
 $('optimize').disabled=busy||!viewer;
 const preparedCurrent=!!state?.prepared&&state.preparedDraft===state.draft?.updated_at;
 $('prepare').disabled=busy||!viewer||!state?.draft||state.draft.mode==='off'||preparedCurrent||state.revisionCount>=10;
 $('activate').disabled=busy||!viewer||!state?.publicEnabled||!preparedCurrent||state.active?.revision===state.prepared?.revision;
 $('deactivate').disabled=busy||!state?.active;
 $('reload').disabled=busy||!selected;
 $('article').disabled=busy;
}
async function initialize(){
 const t=++epoch;disablePanel('A verificar sessão…');clearEnrollment();hide('mfa');hide('login');hide('retry');
 try{
  const s=await guard();if(t!==epoch)return;
  const {data:user,error:userError}=await client.auth.getUser();if(userError||user.user?.id!==s.user.id)throw Error('Sessão inválida.');
  const {data:role,error:roleError}=await client.rpc('cz_current_role');if(roleError||role!=='admin')throw Error('Acesso reservado ao administrador.');
  const {data:level,error:levelError}=await client.auth.mfa.getAuthenticatorAssuranceLevel();if(levelError||!level)throw Error('Não foi possível verificar MFA.');
  if(t!==epoch)return;activeSession=s.user.id;
  if(level.currentLevel!=='aal2'){
   const {data,error}=await client.auth.mfa.listFactors();if(error)throw Error('Não foi possível consultar os autenticadores.');
   if(t!==epoch)return;
   const verified=(data.totp||[]).filter(f=>f.status==='verified'&&uuid(f.id));
   hide('mfa',false);text('accessStatus',verified.length?'Confirma o segundo fator para aceder ao configurador.':'Inscreve um autenticador para proteger as publicações 3D.');
   const select=$('factorSelect');select.replaceChildren();for(const f of verified){const o=document.createElement('option');o.value=f.id;o.textContent=f.friendly_name||'Autenticador';select.append(o);}
   factor=verified[0]?.id??null;hide('factorSelect',verified.length<2);hide('verify',!factor);hide('enroll',!!factor);
   return;
  }
  const ok=await api('check');if(ok.ok!==true||typeof ok.publicEnabled!=='boolean')throw Error('Verificação administrativa incompleta.');
  const list=await api('list');if(typeof list.publicEnabled!=='boolean'||!Array.isArray(list.articles))throw Error('Catálogo indisponível.');
  if(t!==epoch)return;
  globalEnabled=list.publicEnabled;text('releaseStatus',globalEnabled?'Publicação global disponível':'Publicação global suspensa');const select=$('article');select.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='Seleciona um artigo';select.append(blank);
  for(const a of list.articles){if(!Number.isSafeInteger(a.id)||typeof a.name!=='string')continue;const o=document.createElement('option');o.value=String(a.id);o.textContent=a.name+(a.hasActive?' — 3D ativo':'');select.append(o);}
  hide('access');hide('panel',false);
 }catch(e){if(t!==epoch)return;disablePanel(e.message);hide('login',false);hide('retry',false);}
}
$('factorSelect').onchange=()=>{factor=$('factorSelect').value;};
$('enroll').onclick=async()=>{
 $('enroll').disabled=true;const t=epoch;
 try{
  const {data,error}=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'CamadaZen 3D',issuer:'CamadaZen'});
  if(error||!uuid(data?.id)||!data.totp?.secret)throw Error('Não foi possível iniciar a inscrição. Verifica os autenticadores na conta.');
  if(t!==epoch)return;
  pending=data.id;factor=data.id;const qr=data.totp.qr_code;
  if(typeof qr==='string'&&qr.startsWith('data:image/svg+xml')){$('qr').src=qr;hide('qr',false);}
  else if(typeof qr==='string'&&qr.trimStart().startsWith('<svg')){$('qr').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(qr);hide('qr',false);}
  else hide('qr');
  text('secret',data.totp.secret);hide('setup',false);hide('verify',false);hide('enroll');
  text('accessStatus','Lê o QR (ou a chave manual) e introduz o código atual.');
 }catch(e){text('accessStatus',e.message);}finally{$('enroll').disabled=false;}
};
$('cancel').onclick=async()=>{
 const f=pending;if(!f)return;$('cancel').disabled=true;
 try{const {error}=await client.auth.mfa.unenroll({factorId:f});if(error)throw Error('Não foi possível cancelar.');clearEnrollment();await initialize();}
 catch(e){text('accessStatus',e.message);}finally{$('cancel').disabled=false;}
};
$('verify').onsubmit=async e=>{
 e.preventDefault();const code=$('code').value.trim(),f=factor;if(!uuid(f)||!/^\d{6}$/.test(code))return;
 const b=$('verify').querySelector('button');b.disabled=true;$('code').value='';
 try{const {error}=await client.auth.mfa.challengeAndVerify({factorId:f,code});if(error)throw Error('Código inválido ou expirado. Tenta novamente.');clearEnrollment();await initialize();}
 catch(e){text('accessStatus',e.message);}finally{b.disabled=false;}
};
async function openArticle(id){
 closeEditor();if(!Number.isSafeInteger(id)||id<1)return;selected=id;const t=++modelEpoch;text('articleStatus','A carregar configuração…');buttons();
 try{
  const d=await api('state',{articleId:id});if(t!==modelEpoch)return;
  state=d;hide('editor',false);
  globalEnabled=d.publicEnabled;text('releaseStatus',globalEnabled?'Publicação global disponível':'Publicação global suspensa');
  for(const o of $('article').options)if(Number(o.value)===id)o.textContent=d.article.name+(d.active?' — 3D ativo':'');
  text('activeStatus',d.active?(globalEnabled?'Publicado: ':'Suspenso globalmente: ')+(d.active.mode==='view'?'Visualização':'Personalização'):'Sem modelo 3D publicado');
  if(d.storage)text('storageStatus','Armazenamento 3D (rascunhos e revisões): '+mib(d.storage.bytes)+' / '+mib(d.storage.limit)+' · '+d.storage.objects+' objetos.');
  text('draftStatus',d.draft?'Rascunho guardado · '+d.revisionCount+'/10 revisões':'Sem rascunho');
  text('preparedStatus',d.prepared?(d.preparedDraft===d.draft?.updated_at?(d.active?.revision===d.prepared.revision?'Revisão já ativa':'Revisão preparada — pronta para publicar'):'Revisão preparada desatualizada'):'Sem nova revisão preparada');
  const frame=$('viewer');frame.onload=async()=>{if(t!==modelEpoch)return;try{
   const v=frame.contentWindow.cz3dLocal;if(v?.version!=='0.6.19')throw Error('Editor incompatível.');
   const model=d.draft?(d.draft.config?.codec==='czmesh-1'?await CZMesh.decode(d.draft.config):structuredClone(d.draft.config)):null;
   if(t!==modelEpoch)return;
   v.initialize({model,visitor:false,filaments:structuredClone(d.catalog.filaments)},null);viewer=v;buttons();
   if(d.draft?.config?.codec==='czmesh-1')text('meshStatus','Rascunho otimizado: '+mib(CZMesh.size(d.draft.config)));
   text('articleStatus',d.draft?'Edita o rascunho ou pré-visualiza como visitante.':'Importa um 3MF e define as opções.');
  }catch(e){text('articleStatus',e.message);}};
  frame.src='cz3d-admin-viewer.html?'+new URLSearchParams({article:d.article.name});
 }catch(e){text('articleStatus',e.message);if([401,403].includes(e.status))await initialize();}
}
$('article').onchange=()=>openArticle(Number($('article').value));
$('reload').onclick=()=>openArticle(selected);
const mib=n=>(n/1048576).toFixed(2).replace('.',',')+' MiB';
async function optimized(){
 const original=viewer.exportAdministrative(),snapshot=JSON.stringify(original),r=await CZMesh.optimize(original);
 if(JSON.stringify(viewer.exportAdministrative())!==snapshot)throw Error('O modelo mudou durante a otimização. Tenta novamente.');
 text('meshStatus',mib(r.before)+' → '+mib(r.bytes)+' · '+r.originalTriangles.toLocaleString('pt-PT')+' → '+r.triangles.toLocaleString('pt-PT')+' triângulos'+(r.cell?' · malha simplificada; confirma o aspeto e as zonas.':' · sem redução de triângulos.'));
 return r;
}
async function run(action){
 if(busy||!state||!selected)return;const id=selected;busy=true;buttons();try{
  if(action==='optimize'||action==='save'){
   text('articleStatus','A otimizar a geometria para o site…');
   const opt=await optimized();
   if(action==='optimize'||opt.cell){
    viewer.applyOptimized(opt.model);
    text('articleStatus','Modelo otimizado. Pré-visualiza e confirma o aspeto antes de guardar o rascunho.');
    return;
   }
   text('articleStatus','A guardar o modelo otimizado em armazenamento privado…');
   const r=await api('save',{articleId:id,expectedDraft:state.draft?.updated_at??null,model:opt.wire});
   if(!uuid(r.updated_at)||typeof r.publicEnabled!=='boolean')throw Error('Gravação não confirmada.');
   // Refresh immutable draft and revision after each write.
  }else if(action==='prepare'||action==='activate'){
   if(!state.draft)return;
   if(action==='prepare'){
    if(!window.confirm('Preparar a revisão do rascunho GUARDADO? O modelo público atual não será alterado.'))return;
   }else{
    if(!state.publicEnabled||!state.prepared||state.preparedDraft!==state.draft.updated_at)return;
    if(!window.confirm('Publicar a revisão PREPARADA deste artigo? Confirma que a pré-visualizaste. Alterações ainda não guardadas não serão publicadas.'))return;
   }
   const r=await api(action,{articleId:id,expectedDraft:state.draft.updated_at,expectedRevision:state.active?.revision??null,expectedPrepared:state.prepared?.revision??null});
   if(r.verified!==true||!uuid(r.revision)||typeof r.publicEnabled!=='boolean')throw Error('Revisão não confirmada.');
  }else if(action==='deactivate'){
   if(!state.active||!window.confirm('Desativar o 3D deste artigo? O artigo clássico, rascunho e histórico serão preservados.'))return;
   const r=await api('deactivate',{articleId:id,expectedRevision:state.active.revision});
   if(r.mode!=='off')throw Error('Desativação não confirmada.');
  }else return;
  await openArticle(id);
 }catch(e){text('articleStatus',e.message);if([401,403].includes(e.status))await initialize();}
 finally{busy=false;buttons();}
}
$('optimize').onclick=()=>run('optimize');$('save').onclick=()=>run('save');$('prepare').onclick=()=>run('prepare');$('activate').onclick=()=>run('activate');$('deactivate').onclick=()=>run('deactivate');
$('retry').onclick=initialize;
$('logout').onclick=async()=>{++epoch;clearEnrollment();disablePanel('Sessão terminada.');await client.auth.signOut({scope:'local'});hide('login',false);};
client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||!session){++epoch;clearEnrollment();disablePanel('Sessão terminada.');hide('login',false);}else if(activeSession&&session.user.id!==activeSession)setTimeout(initialize,0);});
initialize();
})();
