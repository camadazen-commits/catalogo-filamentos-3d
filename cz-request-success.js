'use strict';
// Shared confirmation. No transport, persistence, or access to personal data.
window.CZRequestSuccess=(()=>{
  let active=null;
  function show(returnFocus){
    const root=document.documentElement;
    const available=()=>!root.hasAttribute('data-cz-guard')||root.dataset.czGuard==='online';
    if(!available())return false;
    if(active?.open)return true;
    const dialog=document.createElement('dialog');
    dialog.className='cz-request-success';
    dialog.setAttribute('aria-labelledby','cz-request-success-title');
    dialog.setAttribute('aria-describedby','cz-request-success-message');
    const mark=document.createElement('div');
    mark.className='cz-request-success-mark';mark.setAttribute('aria-hidden','true');mark.textContent='✓';
    const title=document.createElement('h2');title.id='cz-request-success-title';title.textContent='Pedido enviado com sucesso!';
    const message=document.createElement('p');message.id='cz-request-success-message';
    message.textContent='Obrigado pelo teu interesse na CamadaZen. Recebemos o teu pedido de informações e entraremos em contacto contigo assim que possível.';
    const note=document.createElement('p');note.className='cz-request-success-note';note.textContent='O pedido de informações não constitui uma encomenda.';
    const button=document.createElement('button');button.type='button';button.className='hero-cta';button.textContent='Continuar a explorar o catálogo';button.autofocus=true;
    dialog.append(mark,title,message,note,button);
    const close=()=>{if(dialog.open)dialog.close();};
    const observer=new MutationObserver(()=>{if(!available())close();});
    function cleanup(){
      observer.disconnect();
      window.removeEventListener('hashchange',close);
      window.removeEventListener('pagehide',close);
      dialog.remove();if(active===dialog)active=null;
      if(available()&&returnFocus?.isConnected)try{returnFocus.focus({preventScroll:true});}catch{}
    }
    button.addEventListener('click',close);
    dialog.addEventListener('close',cleanup,{once:true});
    try{
      document.body.append(dialog);dialog.showModal();active=dialog;
      observer.observe(root,{attributes:true,attributeFilter:['data-cz-guard']});
      window.addEventListener('hashchange',close);window.addEventListener('pagehide',close);
      button.focus();return true;
    }catch{cleanup();return false;}
  }
  return Object.freeze({show});
})();
