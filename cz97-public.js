'use strict';
// Production candidate: anonymous read and explicit send only; disabled by default.
window.CZ97Public=(()=>{
 let activeClose=null;
 function enabled(){return ['preview','live'].includes(window.CZ97_CONFIG?.mode) &&
   location.origin==='https://camadazen.com' && ['/','/index.html'].includes(location.pathname);}
 const live=()=>window.CZ97_CONFIG?.mode==='live';
 const element=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;};
 function getHexColor(reference){
   const m=String(reference||'').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
   return m?'#'+(m[1].length===3?m[1].split('').map(v=>v+v).join(''):m[1]).toUpperCase():null;
 }
 function safePhoto(value){
   if(!value)return null;
   try{const u=new URL(value);return u.origin===SUPABASE_URL && u.pathname.startsWith('/storage/v1/object/public/catalogo-fotos/')&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:null;}catch{return null;}
 }
 async function invoke(action,payload){
   if(!enabled()||!['descriptor','model','preview','send'].includes(action))throw Error('Integração desativada.');
   const endpoint=SUPABASE_URL+'/functions/v1/cz3d-public-v1';
   const res=await fetch(endpoint,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({action,payload}),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(60000)});
   const data=await res.json();
   if(!res.ok)throw Error(data.error||'Serviço indisponível.');
   return data;
 }
 function open(item,photos,materials,filaments,onClassic,returnFocus=document.activeElement) {
  if(!enabled())throw Error('Integração pública desativada.');
  const allFilaments=structuredClone(filaments);
  const cz3dTransport=CZ3DTransport.create(invoke);
  const resolveArticle3d=item=>cz3dTransport.descriptor(item.id);
function renderChoiceSummary(container,choice,articleName){
  container.replaceChildren();container.hidden=!choice;
  if(!choice)return;
  const heading=document.createElement('h4');heading.textContent='A tua personalização';
  const layout=document.createElement('div');layout.className='cz-choice-layout';
  const figure=document.createElement('figure');figure.className='cz-choice-figure';
  const caption=document.createElement('figcaption');caption.textContent='Pré-visualização do modelo montado';
  const thumbnail=choice.thumbnail;
  if(typeof thumbnail==='string'&&thumbnail.length<=600000&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(thumbnail)){
    const img=document.createElement('img');img.className='cz-choice-thumbnail';img.alt='Modelo 3D de '+articleName+' com as cores confirmadas';img.width=640;img.height=480;img.src=thumbnail;
    img.onerror=()=>{img.remove();caption.textContent='Miniatura indisponível. As cores confirmadas estão na lista.';};
    figure.append(img);
  }else caption.textContent='Miniatura indisponível. As cores confirmadas estão na lista.';
  figure.append(caption);
  const list=document.createElement('ul');list.className='cz-choice-colors';list.setAttribute('aria-label','Cores confirmadas por peça');
  for(const row of Array.isArray(choice.rows)?choice.rows:[]){
    const li=document.createElement('li');li.className='cz-choice-color';
    const swatch=document.createElement('span');swatch.className='cz-choice-swatch';
    const hex=getHexColor(row.hex);
    if(hex){swatch.style.backgroundColor=hex;swatch.title=hex;}
    swatch.setAttribute('aria-hidden','true');
    const details=document.createElement('div');
    const name=document.createElement('strong');name.textContent=row.part+(row.zoneCount>1?' · Zona '+row.zone:'')+(row.fixed?' (fixa)':'');
    const material=document.createElement('span');material.textContent=[row.material,row.color||(hex?CZRequestPreview.descriptiveColor(hex,row.material,allFilaments):null),row.brand].filter(Boolean).join(' · ');
    const reference=document.createElement('small');reference.textContent=[hex,row.filamentId!=null?'Filamento '+row.filamentId:null].filter(Boolean).join(' · ');
    details.append(name,material,reference);li.append(swatch,details);list.append(li);
  }
  if(!list.children.length){
    const text=document.createElement('p');text.className='cz-choice-fallback';text.textContent=choice.text||'Cores confirmadas.';layout.append(figure,text);
  }else layout.append(figure,list);
  const note=document.createElement('p');note.className='cz-choice-note';note.textContent='Representação digital; as cores reais dos filamentos podem apresentar diferenças.';
  container.append(heading,layout,note);
}
async function openPrintDetails(item, photos, materials) {
  if(activeClose)activeClose();
  let activeViewer=null;
  const overlay=document.createElement("div");overlay.className="print-modal-backdrop";
  const modal=document.createElement("section");modal.className="print-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label",item.name);
  const close=document.createElement("button");close.className="modal-close";close.type="button";close.textContent="✕";close.setAttribute("aria-label","Fechar");
  close.addEventListener("click",()=>{if(!sending)closeDetails();});
  const heading=document.createElement("h2");heading.textContent=item.name;
  const gallery=document.createElement("div");gallery.className="print-modal-gallery";
  const mainPhoto=document.createElement("img");mainPhoto.alt=item.name;mainPhoto.className="print-modal-main";
  const urls=(photos||[]).map(x=>safePhoto(x.photo_url)).filter(Boolean).slice(0,4);
  const cover=safePhoto(item.photo_url);
  if(cover&&urls.includes(cover)){urls.splice(urls.indexOf(cover),1);urls.unshift(cover);}
  if(!urls.length&&cover)urls.push(cover);
  if(urls.length){mainPhoto.src=urls[0];gallery.append(mainPhoto);}
  const thumbs=document.createElement("div");thumbs.className="print-thumbnails";
  urls.forEach((url,index)=>{const thumb=document.createElement("button");thumb.type="button";thumb.className="print-thumb";const image=document.createElement("img");image.src=url;image.alt=item.name+" — fotografia "+(index+1);thumb.append(image);thumb.addEventListener("click",()=>{mainPhoto.src=url;});thumbs.append(thumb);});
  gallery.append(thumbs);
  const content=document.createElement("div");content.className="print-modal-content";
  const desc=document.createElement("p");desc.textContent=item.description||"";
  content.append(desc);

  if(item.useful_info){const h=document.createElement("h3");h.textContent="Informações úteis";const p=document.createElement("p");p.textContent=item.useful_info;content.append(h,p);}
  if(item.observations){const h=document.createElement("h3");h.textContent="Observações";const p=document.createElement("p");p.textContent=item.observations;content.append(h,p);}
  const allowed=(materials||[]).map(x=>x.material_name).filter(Boolean);
  if(allowed.length){const h=document.createElement("h3");h.textContent="Materiais disponíveis";const p=document.createElement("p");p.textContent=allowed.join(" · ");content.append(h,p);}

  let activeModel=null,visitorChoice=null,modelReady=false,revisionId=null;
  const modelSection=document.createElement("section");modelSection.className="cz-public-model";
  const modelHeading=document.createElement("h3");modelHeading.textContent="Modelo 3D";
  const modelInfo=document.createElement("p");modelInfo.setAttribute("role","status");modelInfo.textContent="A verificar a configuração 3D deste artigo…";
  const modelButton=document.createElement("button");modelButton.type="button";modelButton.className="hero-cta";modelButton.hidden=true;
  modelSection.append(modelHeading,modelInfo,modelButton);

  const summary=document.createElement("p");summary.hidden=true;summary.style.whiteSpace="pre-wrap";
  const visualSummary=document.createElement("section");visualSummary.className="cz-choice-summary";visualSummary.hidden=true;
  const request=document.createElement("form");request.className="print-request-form";request.autocomplete="off";
  const requestTitle=document.createElement("h3");requestTitle.textContent="Pedir informações";
  const intro=document.createElement("p");intro.textContent="Este formulário destina-se a pedidos de informação, não constituindo encomenda, reserva ou compromisso de produção."+(!live()?" Modo de pré-visualização: não há envio de email.":"");
  const field=(labelText,type,name,required=true)=>{
    const label=document.createElement("label");label.textContent=labelText;
    const input=document.createElement("input");input.type=type;input.name=name;input.required=required;
    if(type==="text"){input.spellcheck=true;input.lang="pt-PT";}
    if(name==="quantity"){input.min="1";input.max="10000";input.step="1";input.defaultValue="1";}
    if(name==="name")input.maxLength=200;
    if(name==="email"){input.maxLength=254;input.autocomplete="off";}
    if(name==="name")input.autocomplete="off";
    if(name==="phone"){input.maxLength=100;input.autocomplete="off";}
    label.append(input);return {label,input};
  };
  const nameField=field("Nome","text","name");
  const emailField=field("Email","email","email");
  const phoneField=field("Telefone (opcional)","tel","phone",false);
  const quantityField=field("Quantidade","number","quantity");
  const materialLabel=document.createElement("label");materialLabel.textContent="Material pretendido";
  const materialSelect=document.createElement("select");materialSelect.name="material";materialSelect.required=true;
  const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Escolhe um material";materialSelect.append(placeholder);
  allowed.forEach(value=>{const option=document.createElement("option");option.value=value;option.textContent=value;materialSelect.append(option);});
  if(!allowed.length){const option=document.createElement("option");option.value="A combinar";option.textContent="A combinar";materialSelect.append(option);}
  materialLabel.append(materialSelect);
  const colorLabel=document.createElement("label");colorLabel.textContent="Cor pretendida";
  const colorSelect=document.createElement("select");colorSelect.name="color";colorSelect.className="visually-hidden-color-select";colorSelect.tabIndex=-1;
  const colorMenu=document.createElement("details");colorMenu.className="color-picker-menu";
  colorSelect.setAttribute("aria-hidden","true");
  const colorSummary=document.createElement("summary");colorSummary.textContent="Escolhe primeiro o material";
  colorSummary.setAttribute("aria-label","Escolher cor pretendida");
  const colorOptions=document.createElement("div");colorOptions.className="color-picker-options";
  colorMenu.append(colorSummary,colorOptions);
  const chooseColor=(value,label,reference)=>{
    colorSelect.value=value;
    retryAttempt=null;clearPreview();
    colorSummary.replaceChildren();
    const hex=getHexColor(reference);
    if(hex){const swatch=document.createElement("span");swatch.className="color-picker-swatch";swatch.style.backgroundColor=hex;colorSummary.append(swatch);}
    const caption=document.createElement("span");caption.textContent=label;colorSummary.append(caption);
    colorMenu.open=false;
  };
  const addColorChoice=(value,label,reference)=>{
    const option=document.createElement("option");option.value=value;option.textContent=label;colorSelect.append(option);
    const button=document.createElement("button");button.type="button";button.className="color-picker-option";
    const hex=getHexColor(reference);
    const swatch=document.createElement("span");swatch.className="color-picker-swatch";
    if(hex)swatch.style.backgroundColor=hex;
    else swatch.classList.add("color-picker-swatch-unknown");
    button.append(swatch,document.createTextNode(label));
    button.addEventListener("click",()=>chooseColor(value,label,reference));
    colorOptions.append(button);
  };
  const updateColorChoices=()=>{
    const selectedMaterial=materialSelect.value;
    const choices=allFilaments.filter(f=>f.available && allowed.includes(f.material) && (!selectedMaterial || selectedMaterial==="A combinar" || f.material===selectedMaterial));
    colorSelect.replaceChildren();colorOptions.replaceChildren();colorMenu.open=false;
    const first=document.createElement("option");first.value="";first.textContent=selectedMaterial?"Escolhe uma cor":"Escolhe primeiro o material";colorSelect.append(first);
    colorSummary.textContent=first.textContent;
    const unique=new Map();
    choices.forEach(f=>{
      const label=[f.color_name,f.color_reference,f.brand].filter(Boolean).join(" · ");
      const key=[f.material,f.color_name,f.color_reference,f.brand].join("|");
      if(!unique.has(key))unique.set(key,{label,reference:f.color_reference});
    });
    [...unique.values()].forEach(choice=>addColorChoice(choice.label,choice.label,choice.reference));
    if(!choices.length&&selectedMaterial)addColorChoice("A combinar","A combinar / sem cor em stock",null);
    colorSummary.setAttribute("aria-disabled",!selectedMaterial?"true":"false");
  };
  materialSelect.addEventListener("change",updateColorChoices);
  updateColorChoices();
  colorLabel.append(colorMenu,colorSelect);
  const messageLabel=document.createElement("label");messageLabel.textContent="Mensagem ou detalhes (opcional)";
  const messageInput=document.createElement("textarea");messageInput.name="message";messageInput.rows=3;messageInput.spellcheck=true;messageInput.lang="pt-PT";messageInput.maxLength=3000;messageLabel.append(messageInput);
  const privacyNote=element("p",live()?"As escolhas ficam nesta ficha até ao envio. O pedido é transmitido por email, sem guardar a personalização na base de dados. ":"Usa dados fictícios (teste@example.invalid); o pedido não será enviado nem guardado. ","request-privacy-note");
  const privacyLink=element("a","Política de Privacidade");privacyLink.href="privacidade.html";privacyLink.target="_blank";privacyLink.rel="noopener noreferrer";privacyNote.append(privacyLink);
  const review=element("section",null,"cz-request-preview");review.hidden=true;
  const reviewText=element("pre");review.append(element("h4","Pedido — pré-visualização"),reviewText);
  const previewButton=element("button","Pré-visualizar pedido","secondary-button");previewButton.type="button";previewButton.disabled=true;
  const actions=element("div",null,"cz-request-actions");actions.append(previewButton);
  const challenge=element("div",null,"cz97-security");challenge.hidden=true;
  const sendButton=element("button","Enviar pedido de informações","hero-cta");sendButton.type="button";sendButton.disabled=true;sendButton.hidden=true;
  actions.append(sendButton);
  const status=element("p",live()?"Confirma o pedido antes de enviar.":"Nenhum email será enviado.", "request-message");status.setAttribute("role","status");
  let validationEpoch=0,validating=false,sending=false,retryAttempt=null,token=null,widget=null,confirmed=null,done=false;
  function resetWidget(){
    token=null;sendButton.disabled=true;
    if(widget!==null){try{window.turnstile.remove(widget);}catch{}widget=null;}
    challenge.hidden=true;sendButton.hidden=true;
  }
  function clearPreview(){
    validationEpoch++;confirmed=null;retryAttempt=null;resetWidget();review.hidden=true;reviewText.textContent="";
    status.textContent=live()?"Confirma o pedido antes de enviar.":"Nenhum email será enviado.";
    if(!validating&&!sending&&!done)previewButton.disabled=!modelReady;
  }
  function challengeWidget(){
    if(!live()||!confirmed||done||!overlay.isConnected)return;
    resetWidget();challenge.hidden=false;sendButton.hidden=false;
    if(!window.turnstile){status.textContent="Verificação de segurança indisponível. Atualiza a página.";return;}
    const epoch=validationEpoch;
    try{widget=window.turnstile.render(challenge,{sitekey:CZ97_CONFIG.sitekey,action:'cz3d_request',theme:'dark',
      callback:value=>{if(epoch===validationEpoch&&overlay.isConnected){token=value;sendButton.disabled=sending||done;}},
      'expired-callback':()=>{token=null;sendButton.disabled=true;},
      'error-callback':()=>{token=null;sendButton.disabled=true;status.textContent="Verificação de segurança indisponível.";}
    });}catch{status.textContent="Verificação de segurança indisponível.";}
  }
  function buildRequest(){
    if(!modelReady)throw Error("Aguarda a configuração do artigo.");
    if(activeModel?.articleMode==='custom'&&!visitorChoice)throw Error("Confirma primeiro as cores no personalizador 3D.");
    return CZRequestPreview.build({item,model:activeModel,revision:revisionId,choice:visitorChoice,allowed,filaments:allFilaments,fields:{
      name:nameField.input.value,email:emailField.input.value,phone:phoneField.input.value,
      quantity:quantityField.input.value,material:materialSelect.value,color:colorSelect.value,message:messageInput.value
    }});
  }
  request.append(requestTitle,intro,summary,visualSummary,nameField.label,emailField.label,phoneField.label,materialLabel,colorLabel,quantityField.label,messageLabel,privacyNote,review,challenge,actions,status);
  request.addEventListener("input",()=>{if(!sending&&!done)clearPreview();});request.addEventListener("change",()=>{if(!sending&&!done)clearPreview();});
  async function validateOnServer(){
    if(validating||sending||done||!request.reportValidity())return;
    let pending;
    try{pending=buildRequest().validation;}catch(error){clearPreview();status.textContent=error.message;return;}
    clearPreview();const epoch=validationEpoch;validating=true;previewButton.disabled=true;
    status.textContent="A validar o pedido…";
    try{
      const data=await cz3dTransport.preview(pending);
      if(!overlay.isConnected||epoch!==validationEpoch)return;
      reviewText.textContent='Assunto: '+data.subject+'\n\n'+data.text;
      review.hidden=false;confirmed=pending;
      status.textContent=live()?"Revê o pedido e confirma a segurança antes de enviar.":"Pedido validado — não enviado nem guardado.";
      if(live())challengeWidget();
    }catch(error){if(overlay.isConnected&&epoch===validationEpoch)status.textContent=error.message;}
    finally{pending=null;validating=false;if(overlay.isConnected)previewButton.disabled=!modelReady||done||(live()&&confirmed!==null);}
  }
  async function sendConfirmed(){
    if(!live()||!confirmed||!token||sending||done||!request.reportValidity())return;
    let pending;
    try{pending=buildRequest().validation;if(JSON.stringify(pending)!==JSON.stringify(confirmed)){clearPreview();throw Error('O pedido mudou. Volta a pré-visualizar.');}}catch(e){status.textContent=e.message;return;}
    if(!retryAttempt)retryAttempt=crypto.randomUUID();
    const used=token;token=null;sending=true;
    const controls=[...request.querySelectorAll('input,select,textarea,button'),modelButton,close];
    const states=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
    sendButton.textContent="A enviar…";status.textContent="A enviar o pedido…";
    try{
      const response=await invoke('send',{request:pending,turnstileToken:used,requestId:retryAttempt});
      if(!overlay.isConnected)return;
      if(response.ok!==true||response.delivery!=='accepted'||response.persisted!==false||response.mode!==pending.mode||response.revision!==pending.revision||response.reference!==retryAttempt)throw Error('O envio não foi confirmado.');
      done=true;
      status.textContent="Pedido aceite para envio. Obrigado! Não constitui encomenda.";
      if(window.CZRequestSuccess?.show(returnFocus))closeDetails();
      else {resetWidget();confirmed=null;retryAttempt=null;reviewText.textContent="";review.hidden=true;request.reset();visitorChoice=null;renderChoiceSummary(visualSummary,null,item.name);summary.textContent="";summary.hidden=true;}
    }catch(error){if(!done&&overlay.isConnected)status.textContent=error.message+" Confirma novamente a segurança para repetir o mesmo pedido.";}
    finally{
      sending=false;
      if(overlay.isConnected){
        controls.forEach((el,i)=>el.disabled=done?true:states[i]);close.disabled=false;
        if(!done&&confirmed){sendButton.textContent="Enviar pedido de informações";challengeWidget();}
      }
    }
  }
  previewButton.addEventListener("click",validateOnServer);
  sendButton.addEventListener("click",sendConfirmed);
  request.addEventListener("submit",event=>{event.preventDefault();return validateOnServer();});

  modal.append(close,heading);if(urls.length)modal.append(gallery);modal.append(content,modelSection,request);overlay.append(modal);
  function closeDetails(){resetWidget();if(activeViewer?.open)activeViewer.close();activeViewer=null;if(activeClose===closeDetails)activeClose=null;retryAttempt=null;clearPreview();request.reset();visitorChoice=null;renderChoiceSummary(visualSummary,null,item.name);overlay.remove();document.removeEventListener("keydown",esc);window.removeEventListener("hashchange",closeDetails);window.removeEventListener("pagehide",closeDetails);}

  overlay.addEventListener("click",event=>{if(!sending&&event.target===overlay)closeDetails();});
  function esc(event){if(!sending&&event.key==="Escape"&&!document.querySelector("dialog.cz-model-dialog[open]"))closeDetails();}
  document.addEventListener("keydown",esc);
  window.addEventListener("hashchange",closeDetails);window.addEventListener("pagehide",closeDetails);
  activeClose=closeDetails;document.body.append(overlay);
  // Wait for the correct article's stored model. Never show the old form while loading.
  function setClassicFields(visible){
    materialLabel.hidden=colorLabel.hidden=!visible;
    materialSelect.disabled=colorSelect.disabled=!visible;
    materialSelect.required=visible;
    colorSelect.required=false;
  }
  setClassicFields(false);
  try{
    const {mode,revision}=await resolveArticle3d(item);
    let loaded=false;
    if(!overlay.isConnected)return;
    if(mode==='custom'||mode==='view'){
      activeModel={articleMode:mode,parts:[]};revisionId=revision;
      modelInfo.textContent=mode==='custom'?'Personalizável: escolhe as cores autorizadas para cada peça e consulta as medidas.':'Cores e materiais definidos; consulta o modelo e as medidas.';
      modelButton.hidden=false;
      modelButton.textContent=mode==='custom'?'Personalizar cores em 3D':'Visualizar em 3D e consultar medidas';
      summary.hidden=false;
      summary.textContent=mode==='custom'?'Confirma as cores no modelo 3D antes de validar o pedido.':'Cores e materiais predefinidos pelo administrador.';
      modelButton.onclick=async()=>{
        if(sending||done||activeViewer?.open||modelButton.disabled)return;
        modelButton.disabled=true;
        try{
          if(!loaded){
            modelInfo.textContent='A carregar o modelo 3D…';
            const d=await cz3dTransport.model(item.id);
            if(!overlay.isConnected)return;
            if(d.mode!==mode||d.revision!==revision)throw Error('A publicação mudou. Fecha e reabre o artigo.');
            activeModel=d.model;loaded=true;
            modelInfo.textContent=mode==='custom'?'Personalizável: escolhe as cores autorizadas para cada peça e consulta as medidas.':'Cores e materiais definidos; consulta o modelo e as medidas.';
          }
          if(!overlay.isConnected)return;
          activeViewer=openModel(item,activeModel,choice=>{
            if(!overlay.isConnected)return;
            retryAttempt=null;clearPreview();visitorChoice=choice;
            renderChoiceSummary(visualSummary,choice,item.name);
            summary.hidden=true;summary.textContent=choice.text;
            modelButton.textContent='Alterar personalização 3D';
          },visitorChoice?{values:visitorChoice.values}:null);
        }catch(e){if(overlay.isConnected){modelInfo.textContent=e.message;status.textContent='Não foi possível abrir o modelo. Tenta novamente.';}}
        finally{modelButton.disabled=false;}
      };
    }else{
      if(typeof onClassic==='function'){closeDetails();onClassic();return;}
      // The conventional form is only used when 3D is explicitly off or never configured.
      modelInfo.textContent=mode==='off'?'Visualizador 3D desativado neste artigo.':'Não existe um modelo 3D publicado para este artigo.';
      setClassicFields(true);
    }
    modelReady=true;previewButton.disabled=false;
  }catch(error){
    if(!overlay.isConnected)return;
    if(typeof onClassic==='function'){closeDetails();onClassic();return;}
    modelInfo.textContent='Não foi possível carregar o modelo 3D: '+error.message;
    modelInfo.classList.add('cz-public-model-error');
    status.textContent='Não é possível validar o pedido até a configuração ser recuperada.';
  }

}
function openModel(item,data,onChoice,choice){
 const dialog=element('dialog',null,'cz-model-dialog'),frame=element('iframe'),close=element('button','Fechar visualização','secondary-button'),actions=element('div',null,'cz-model-actions'),status=element('p','A carregar o visualizador…','cz-model-status');
 status.setAttribute('role','status');dialog.setAttribute('aria-label','Visualização 3D: '+item.name);
 close.type='button';close.onclick=()=>dialog.close();actions.append(close);dialog.append(actions,status,frame);
 frame.title='Modelo 3D — '+item.name;
 let active=true;
 frame.onload=()=>{
   if(!active||!dialog.open)return;
   try{
     const api=frame.contentWindow.cz3dLocal;
     if(!api||api.version!=='0.6.19')throw Error('Versão incompatível.');
     api.initialize({model:structuredClone(data),visitor:true,choice:structuredClone(choice),filaments:structuredClone(allFilaments)},
       data.articleMode==='custom'?selection=>{
         if(!active||!dialog.open)return;
         onChoice(structuredClone(selection));dialog.close();
       }:null);
     status.textContent=data.articleMode==='view'?'Cores fixas — roda o modelo, utiliza o zoom e consulta as medidas.':'Escolhas temporárias, apenas nesta ficha.';
   }catch(error){status.textContent='Não foi possível abrir: '+error.message;status.classList.add('cz-model-error');}
 };
 dialog.addEventListener('close',()=>{active=false;dialog.remove();},{once:true});
 frame.src='personalizador-v0619.html?'+new URLSearchParams({article:item.name,v:'098a'});
 document.body.append(dialog);dialog.showModal();return dialog;
}
 return openPrintDetails(item,photos,materials);
 }
 return Object.freeze({enabled,open});
})();
