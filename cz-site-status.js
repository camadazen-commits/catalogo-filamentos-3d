(()=>{
'use strict';
const ROOT=document.documentElement;
if(!ROOT.hasAttribute('data-cz-guard'))return;
const URL_BASE='https://zvcifolrildgandjfkzy.supabase.co', KEY='sb_publishable_MX6RLJjYE1GzTom9Ath_Uw_AXPPOqPK';
const statusUrl=URL_BASE+'/rest/v1/cz_site_status?select=online,message,revision,changed_at&singleton=eq.true';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const $=id=>document.getElementById(id);
let state=null,mode='loading',running=false,wasBlocked=false;
const adminRoute=()=>['/','/index.html'].includes(location.pathname)&&location.hash==='#admin';
function render(){
 const admin=adminRoute()&&mode!=='online';
 ROOT.dataset.czGuard=admin?'admin':mode;
 if(mode!=='online'){
  for(const dialog of document.querySelectorAll('dialog.cz-model-dialog[open]'))dialog.close();
  for(const backdrop of document.querySelectorAll('.print-modal-backdrop'))backdrop.remove();
 }
 if(admin){const section=$('admin');if(section)section.hidden=false;}
 if($('cz-status-title')){
  $('cz-status-title').textContent=mode==='maintenance'?'Estamos a preparar novidades':mode==='loading'?'A verificar disponibilidade':'Site temporariamente indisponível';
  $('cz-status-message').textContent=mode==='maintenance'?state.message:mode==='loading'?'Só um momento…':'Não foi possível confirmar o estado do site. Tenta novamente mais tarde.';
  $('cz-status-retry').hidden=mode==='loading';
 }
}
async function refresh(){
 if(running)return;running=true;
 try{
  const r=await fetch(statusUrl,{headers:{apikey:KEY},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error('Estado indisponível');const data=await r.json();
  if(!Array.isArray(data)||data.length!==1||typeof data[0]?.online!=='boolean'||typeof data[0].message!=='string'||data[0].message.length<1||data[0].message.length>240||!uuid(data[0].revision))throw Error('Resposta inválida');
  state=data[0];mode=state.online?'online':'maintenance';
 }catch{state=null;mode='unknown';}
 finally{running=false;render();}
 // Reopening refreshes the public catalog, which may have loaded while gated.
 // Never reload an administrator's working page or lose their unsaved edits.
 if(mode==='online'&&wasBlocked&&!adminRoute()){location.reload();return;}
 if(mode!=='online')wasBlocked=true;
 else wasBlocked=false;
}
$('cz-status-retry')?.addEventListener('click',refresh);
window.addEventListener('hashchange',render);
window.addEventListener('focus',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
setInterval(()=>{if(!document.hidden)refresh();},20000);
render();refresh();
})();
