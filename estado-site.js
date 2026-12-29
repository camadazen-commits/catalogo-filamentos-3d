(()=>{
'use strict';
const URL_BASE='https://zvcifolrildgandjfkzy.supabase.co', KEY='sb_publishable_MX6RLJjYE1GzTom9Ath_Uw_AXPPOqPK';
if(location.origin!=='https://camadazen.com'||location.pathname!=='/estado-site.html')return;
const $=id=>document.getElementById(id);
const client=window.supabase.createClient(URL_BASE,KEY);
const text=(id,value)=>{$(id).textContent=value;};
const hide=(id,value=true)=>{$(id).hidden=value;};
let factor=null,pending=null,activeSession=null,epoch=0,state=null,busy=false;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
function clearEnrollment(){text('secret','');$('qr').removeAttribute('src');$('code').value='';hide('setup');pending=null;factor=null;}
function disablePanel(message){state=null;hide('panel');text('accessStatus',message);hide('access',false);}
const guard=async()=>{
 const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error('Inicia sessão na área privada.');
 const session=data.session;
 if(!session.access_token)throw Error('Sessão indisponível.');
 return session;
};
async function api(action,payload={}){
 const session=await guard();
 const r=await fetch(URL_BASE+'/functions/v1/cz-site-admin-v1',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,payload}),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(45000)});
 let d;try{d=await r.json();}catch{throw Error('Serviço indisponível.');}
 if(!r.ok){const e=Error(d.error||'Operação recusada.');e.status=r.status;throw e;}return d;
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
   hide('mfa',false);text('accessStatus',verified.length?'Confirma o segundo fator para gerir o estado do site.':'Inscreve um autenticador para proteger o estado do site.');
   const select=$('factorSelect');select.replaceChildren();for(const f of verified){const o=document.createElement('option');o.value=f.id;o.textContent=f.friendly_name||'Autenticador';select.append(o);}
   factor=verified[0]?.id??null;hide('factorSelect',verified.length<2);hide('verify',!factor);hide('enroll',!!factor);
   return;
  }
  const result=await api('get');if(t!==epoch)return;
  showState(result);hide('access');hide('panel',false);
 }catch(e){if(t!==epoch)return;disablePanel(e.message);hide('login',false);hide('retry',false);}
}
$('factorSelect').onchange=()=>{factor=$('factorSelect').value;};
$('enroll').onclick=async()=>{
 $('enroll').disabled=true;const t=epoch;
 try{
  const {data,error}=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'CamadaZen',issuer:'CamadaZen'});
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

function controls(){
 $('site-apply').disabled=busy||!state;
 $('site-online').disabled=busy||!state||state.online;
 $('site-message').disabled=busy||!state;
 $('site-refresh').disabled=busy;
}
function showState(result){
 const d=result?.state;
 if(typeof d?.online!=='boolean'||!uuid(d.revision)||typeof d.message!=='string'||!Array.isArray(result.history))throw Error('Estado não confirmado.');
 state=d;$('site-state').dataset.mode=d.online?'online':'maintenance';text('site-state',d.online?'Site online':'Em manutenção');
 const fmt=x=>{const t=new Date(x);return isNaN(t)?'Data indisponível':t.toLocaleString('pt-PT',{timeZone:'Europe/Lisbon'});};
 text('site-changed','Última alteração: '+fmt(d.changed_at));$('site-message').value=d.message;
 const list=$('site-history');list.replaceChildren();
 for(const h of result.history){const li=document.createElement('li');li.textContent=(h.online?'Online':'Manutenção')+' — '+h.message;const small=document.createElement('small');small.textContent=fmt(h.changed_at)+' · '+h.actor;li.append(small);list.append(li);}
 if(!result.history.length){const li=document.createElement('li');li.textContent='Ainda não existem alterações registadas.';list.append(li);}
 controls();
}
async function change(online){
 if(busy||!state)return;const msg=$('site-message').value.trim();
 if(!msg||msg.length>240){text('site-result','Indica uma mensagem de 1 a 240 caracteres.');return;}
 if(!window.confirm(online?'Colocar o catálogo e os pedidos novamente online?':'Suspender o acesso público ao catálogo e os novos pedidos? A administração continua acessível.'))return;
 const t=epoch,expected=state.revision;busy=true;controls();text('site-result','A confirmar alteração…');
 try{const r=await api('set',{expected,online,message:msg});if(t!==epoch)return;showState(r);text('site-result',r.state.online?'Site colocado online.':'Manutenção ativa.');}
 catch(e){if(t!==epoch)return;text('site-result',e.message+' Atualiza o estado antes de repetir.');state=null;$('site-state').dataset.mode='unknown';text('site-state','Estado por confirmar');if([401,403].includes(e.status))await initialize();}
 finally{busy=false;controls();}
}
$('site-apply').onclick=()=>change(false);$('site-online').onclick=()=>change(true);
$('site-refresh').onclick=async()=>{if(busy)return;const t=epoch;busy=true;controls();try{const r=await api('get');if(t===epoch){showState(r);text('site-result','Estado atualizado.');}}catch(e){if(t===epoch){state=null;text('site-state','Estado por confirmar');$('site-state').dataset.mode='unknown';text('site-result',e.message);if([401,403].includes(e.status))await initialize();}}finally{busy=false;controls();}};
$('retry').onclick=initialize;
$('logout').onclick=async()=>{++epoch;clearEnrollment();disablePanel('Sessão terminada.');await client.auth.signOut({scope:'local'});hide('login',false);};
client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||!session){++epoch;clearEnrollment();disablePanel('Sessão terminada.');hide('login',false);}else if(activeSession&&session.user.id!==activeSession)setTimeout(initialize,0);});
initialize();
})();
