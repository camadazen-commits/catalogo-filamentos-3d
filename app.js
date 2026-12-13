// Catálogo público e administração privada através do Supabase.
const SUPABASE_URL = "https://zvcifolrildgandjfkzy.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_MX6RLJjYE1GzTom9Ath_Uw_AXPPOqPK";
const localPreview = ["localhost","127.0.0.1","[::1]"].includes(location.hostname);
const catalogDemo = localPreview && new URLSearchParams(location.search).get("demo")==="1";
function demoCatalogClient(){
  let next=100;
  const materials=[{id:1,name:"PLA"},{id:2,name:"PETG"}],brands=[{id:1,name:"Marca de teste"}];
  const tables={materials,brands,filaments:[
    {id:1,brand_id:1,material_id:1,color_name:"Branco",color_reference:"#FFFFFF",weight_total:1000,weight_remaining:800,is_public:true,is_archived:false},
    {id:2,brand_id:1,material_id:2,color_name:"Branco",color_reference:"#FFFFFF",weight_total:1000,weight_remaining:700,is_public:true,is_archived:false},
    {id:3,brand_id:1,material_id:1,color_name:"Preto",color_reference:"#222222",weight_total:1000,weight_remaining:600,is_public:true,is_archived:false}
  ],prints:[{id:10,name:"Artigo de teste",price:12.5,default_color:"Branco",default_material:"PLA",is_public:true}],print_materials:[{print_id:10,material_id:1}],print_photos:[]};
  const same=(a,b)=>String(a)===String(b);
  const session={user:{id:"demo-catalog",email:"demo@example.invalid"}};
  const urls=new Map();
  function rowsFor(t){
    if(t==="catalog_filaments")return tables.filaments.filter(f=>f.is_public&&!f.is_archived).map(f=>({...f,brand:brands.find(b=>same(b.id,f.brand_id))?.name,material:materials.find(m=>same(m.id,f.material_id))?.name,available:f.weight_remaining>0}));
    if(t==="catalog_prints")return tables.prints.filter(p=>p.is_public);
    if(t==="catalog_print_photos")return tables.print_photos.filter(p=>tables.prints.some(x=>x.is_public&&same(x.id,p.print_id)));
    if(t==="catalog_print_materials")return tables.print_materials.filter(p=>tables.prints.some(x=>x.is_public&&same(x.id,p.print_id))).map(p=>({...p,material_name:materials.find(m=>same(m.id,p.material_id))?.name}));
    if(!Object.hasOwn(tables,t))throw Error("Tabela indisponível na demonstração.");
    return tables[t];
  }
  return {
    auth:{getSession:async()=>({data:{session}}),onAuthStateChange:()=>{},signOut:async()=>({error:null}),signInWithPassword:async()=>({data:{session,user:session.user},error:null})},
    rpc:async(name,p)=>{if(name==="cz_current_role")return {data:"admin",error:null};if(name==="cz_set_filament_archived"){const f=tables.filaments.find(x=>same(x.id,p.p_filament_id));if(f)f.is_archived=p.p_archived;return {error:null};}return {error:Error("Operação indisponível na demonstração.")};},
    functions:{invoke:async()=>({error:Error("Envio externo desativado na demonstração.")})},
    storage:{from:()=>({upload:async(path,file)=>{urls.set(path,URL.createObjectURL(file));return {error:null};},getPublicUrl:path=>({data:{publicUrl:urls.get(path)}})})},
    from(t){
      let filters=[],sorts=[],mode="read",payload,single=false;
      const q={select(){return q},eq(k,v){filters.push(r=>same(r[k],v));return q},in(k,v){filters.push(r=>v.some(x=>same(x,r[k])));return q},order(k,o={}){sorts.push([k,o.ascending!==false]);return q},insert(p){mode="insert";payload=p;return q},upsert(p){mode="upsert";payload=p;return q},update(p){mode="update";payload=p;return q},delete(){mode="delete";return q},single(){single=true;return q},then(resolve,reject){
        return Promise.resolve().then(()=>{
          let rows=rowsFor(t).filter(r=>filters.every(f=>f(r)));
          if(mode==="insert"||mode==="upsert"){rows=(Array.isArray(payload)?payload:[payload]).map(p=>{let r=mode==="upsert"?tables[t].find(x=>x.name===p.name):null;if(r){Object.assign(r,p);return r;}r={id:next++,...(t==="filaments"?{is_archived:false}:{}),...p};tables[t].push(r);return r;});}
          if(mode==="update")rows.forEach(r=>Object.assign(r,payload));
          if(mode==="delete"){const removed=new Set(rows);tables[t]=tables[t].filter(r=>!removed.has(r));}
          rows=rows.map(r=>t==="filaments"?{...r,brands:brands.find(b=>same(b.id,r.brand_id)),materials:materials.find(m=>same(m.id,r.material_id))}:{...r});
          rows.sort((a,b)=>{for(const [k,asc] of sorts){const c=String(a[k]??"").localeCompare(String(b[k]??""));if(c)return asc?c:-c;}return 0;});
          return {data:single?rows[0]:rows,error:null};
        }).catch(error=>({data:null,error})).then(resolve,reject);
      }};return q;
    }
  };
}
const client = catalogDemo ? demoCatalogClient() : window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  global: {fetch: (input, init) => {
    const url = new URL(typeof input==="string"?input:input.url||String(input),location.href);
    const method = (init?.method || input?.method || "GET").toUpperCase();
    if(localPreview && !["GET","HEAD","OPTIONS"].includes(method) &&
       !url.pathname.startsWith("/auth/v1/") &&
       url.pathname!=="/rest/v1/rpc/cz_current_role"){
      return Promise.resolve(new Response(JSON.stringify({message:"Modo de teste local: escrita bloqueada."}),{status:403,headers:{"Content-Type":"application/json"}}));
    }
    return window.fetch(input,init);
  }}
});

const $ = (selector) => document.querySelector(selector);
const searchInput = $("#search");
const materialFilter = $("#material-filter");
const brandFilter = $("#brand-filter");
const filamentGrid = $("#filament-grid");
const printsGrid = $("#prints-grid");
const countLabel = $("#filament-count");
let allFilaments = [];
let adminFilaments = [];
const selectedIds = new Set();

function showMessage(container, title, message) {
  if (!container) return;
  const box = document.createElement("div");
  box.className = "empty-state";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const paragraph = document.createElement("p");
  paragraph.textContent = message;
  box.append(heading, paragraph);
  container.replaceChildren(box);
}

function makeImage(url, alt) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol) && !(catalogDemo && parsed.protocol==="blob:")) return null;
    const img = document.createElement("img");
    img.src = parsed.href; img.alt = alt; img.loading = "lazy"; img.className = "catalog-photo";
    img.onerror = () => img.remove();
    return img;
  } catch { return null; }
}


function getHexColor(reference) {
  const value = String(reference || "").trim();
  const match = value.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return null;
  const hex = match[1].length === 3 ? match[1].split("").map(ch => ch + ch).join("") : match[1];
  return "#" + hex.toUpperCase();
}

function makeColorSwatch(reference, className = "filament-swatch") {
  const swatch = document.createElement("div");
  swatch.className = className;
  const color = getHexColor(reference);
  if (color) {
    swatch.style.background = color;
    swatch.title = color;
    swatch.setAttribute("aria-label", "Amostra de cor " + color);
  }
  return swatch;
}

function updateColorPreview() {
  const preview = $("#color-preview");
  if (!preview) return;
  const color = getHexColor($("#color-reference")?.value);
  preview.style.background = color || "linear-gradient(135deg,#33394a,#202431)";
  preview.textContent = color || "Pré-visualização da cor";
  preview.classList.toggle("has-color", !!color);
}

function renderFilaments() {
  if (!filamentGrid) return;
  const query = (searchInput?.value || "").trim().toLocaleLowerCase("pt-PT");
  const material = materialFilter?.value || "";
  const brand = brandFilter?.value || "";
  const filtered = allFilaments.filter(item => {
    const searchable = [item.brand,item.material,item.color_name,item.color_reference].filter(Boolean).join(" ").toLocaleLowerCase("pt-PT");
    return searchable.includes(query) && (!material || item.material === material) && (!brand || item.brand === brand);
  });
  filamentGrid.replaceChildren();
  if (countLabel) countLabel.textContent = `${filtered.length} filamento(s) publicado(s)`;
  if (!filtered.length) return showMessage(filamentGrid,"Ainda não há filamentos publicados.","Quando adicionares filamentos e os publicares, aparecem aqui.");
  filtered.forEach(item => {
    const card=document.createElement("article"); card.className="filament-card";
    const color=getHexColor(item.color_reference);
    if(color) card.append(makeColorSwatch(item.color_reference));
    else {const photo=makeImage(item.photo_url,item.color_name);if(photo) card.append(photo);else card.append(makeColorSwatch(null));}
    const details=document.createElement("div");details.className="filament-details";
    const brandName=document.createElement("p");brandName.className="filament-brand";brandName.textContent=item.brand||"Marca não indicada";
    const name=document.createElement("h3");name.textContent=item.color_name;
    const meta=document.createElement("p");meta.className="filament-meta";meta.textContent=[item.material,item.color_reference].filter(Boolean).join(" · ");
    const status=document.createElement("span");status.className=item.available?"availability available":"availability unavailable";status.textContent=item.available?"Disponível":"Esgotado";
    details.append(brandName,name,meta,status);card.append(details);filamentGrid.append(card);
  });
}

function openPrintDetails(item, photos, materials) {
  const overlay=document.createElement("div");overlay.className="print-modal-backdrop";
  const modal=document.createElement("section");modal.className="print-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label",item.name);
  const close=document.createElement("button");close.className="modal-close";close.type="button";close.textContent="✕";close.setAttribute("aria-label","Fechar");
  close.addEventListener("click",()=>overlay.remove());
  const heading=document.createElement("h2");heading.textContent=item.name;
  const gallery=document.createElement("div");gallery.className="print-modal-gallery";
  const mainPhoto=document.createElement("img");mainPhoto.alt=item.name;mainPhoto.className="print-modal-main";
  const urls=(photos||[]).map(x=>x.photo_url).filter(Boolean);
  if(!urls.length&&item.photo_url)urls.push(item.photo_url);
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

  const request=document.createElement("form");request.className="print-request-form";
  const requestTitle=document.createElement("h3");requestTitle.textContent="Pedir informações";
  const intro=document.createElement("p");intro.textContent="Este formulário serve apenas para pedir informações e avaliar possibilidades de impressão. O envio não constitui uma encomenda, reserva ou compromisso de produção. Entraremos em contacto contigo.";
  const field=(labelText,type,name,required=true)=>{
    const label=document.createElement("label");label.textContent=labelText;
    const input=document.createElement("input");input.type=type;input.name=name;input.required=required;
    if(type==="text"){input.spellcheck=true;input.lang="pt-PT";}
    if(name==="quantity"){input.min="1";input.max="10000";input.step="1";input.value="1";}
    if(name==="email")input.autocomplete="email";
    if(name==="name")input.autocomplete="name";
    if(name==="phone")input.autocomplete="tel";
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
  const privacyNote=document.createElement("p");privacyNote.className="request-privacy-note";privacyNote.append("Os dados deste formulário são tratados por João Cardoso para responder ao teu pedido. Consulta a ");const privacyLink=document.createElement("a");privacyLink.href="privacidade.html";privacyLink.target="_blank";privacyLink.rel="noopener noreferrer";privacyLink.textContent="Política de Privacidade";privacyNote.append(privacyLink,".");
  const turnstileContainer=document.createElement("div");turnstileContainer.className="turnstile-container";
  let turnstileWidgetId=null;
  const submit=document.createElement("button");submit.type="submit";submit.className="hero-cta";submit.textContent="Enviar pedido de informações";
  const status=document.createElement("p");status.className="request-message";status.setAttribute("role","status");
  request.append(requestTitle,intro,nameField.label,emailField.label,phoneField.label,materialLabel,colorLabel,quantityField.label,messageLabel,privacyNote,turnstileContainer,submit,status);
  request.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!colorSelect.value){status.textContent="Seleciona uma cor antes de enviar.";colorSummary.focus();return;}
    const turnstileToken=turnstileWidgetId!==null?window.turnstile?.getResponse(turnstileWidgetId):"";
    if(!turnstileToken){status.textContent="Confirma a verificação de segurança antes de enviar.";return;}
    submit.disabled=true;submit.textContent="A enviar…";status.textContent="";
    try{
      const payload={turnstileToken,name:nameField.input.value.trim(),email:emailField.input.value.trim(),phone:phoneField.input.value.trim(),printName:item.name,printId:item.id,material:materialSelect.value,quantity:Number(quantityField.input.value),message:("Cor pretendida: "+colorSelect.value+(messageInput.value.trim()?"\\n\\n"+messageInput.value.trim():""))};
      const {data,error}=await client.functions.invoke("print-request",{body:payload});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.error||"Não foi possível enviar o pedido.");
      status.textContent="Pedido de informações enviado com sucesso! Obrigado. Não foi confirmada qualquer encomenda.";
      request.reset();quantityField.input.value="1";updateColorChoices();
    }catch(error){
      console.error(error);
      status.textContent="Não foi possível enviar. Tenta novamente ou contacta-nos por email.";
    }finally{
      if(turnstileWidgetId!==null)window.turnstile?.reset(turnstileWidgetId);
      submit.disabled=false;submit.textContent="Enviar pedido de informações";
    }
  });

  modal.append(close,heading,gallery,content,request);overlay.append(modal);
  overlay.addEventListener("click",event=>{if(event.target===overlay)overlay.remove();});
  document.addEventListener("keydown",function esc(event){if(event.key==="Escape"){overlay.remove();document.removeEventListener("keydown",esc);}});
  document.body.append(overlay);
  if(window.turnstile){
    turnstileWidgetId=window.turnstile.render(turnstileContainer,{
      sitekey:"0x4AAAAAAF9efbZHP_zUi88v",
      theme:"dark",
    });
  }else{
    status.textContent="A verificação de segurança não carregou. Atualiza a página e tenta novamente.";
    submit.disabled=true;
  }
}
async function loadPublicCatalog() {
  try {
    const [fr,pr,photoResult,materialResult]=await Promise.all([
      client.from("catalog_filaments").select("id,brand,material,color_name,color_reference,photo_url,available").order("brand").order("color_name"),
      client.from("catalog_prints").select("id,name,description,photo_url,price,useful_info,observations").order("name"),
      client.from("catalog_print_photos").select("print_id,photo_url,sort_order").order("sort_order"),
      client.from("catalog_print_materials").select("print_id,material_id,material_name")
    ]);
    if(fr.error) throw fr.error;
    allFilaments=fr.data||[];
    const mats=[...new Set(allFilaments.map(x=>x.material).filter(Boolean))].sort();
    const brands=[...new Set(allFilaments.map(x=>x.brand).filter(Boolean))].sort();
    mats.forEach(v=>{if(![...materialFilter.options].some(o=>o.value===v))materialFilter?.add(new Option(v,v));});
    brands.forEach(v=>{if(![...brandFilter.options].some(o=>o.value===v))brandFilter?.add(new Option(v,v));});
    renderFilaments();
    if(pr.error) throw pr.error;
    if(photoResult.error) throw photoResult.error;
    if(materialResult.error) throw materialResult.error;
    const prints=pr.data||[],photos=photoResult.data||[],allowed=materialResult.data||[];
    printsGrid.replaceChildren();
    if(!prints.length) return showMessage(printsGrid,"Em breve, novas formas.","As impressões publicadas serão apresentadas nesta galeria.");
    prints.forEach(item=>{
      const itemPhotos=photos.filter(x=>x.print_id===item.id).sort((a,b)=>a.sort_order-b.sort_order);
      const card=document.createElement("button");card.type="button";card.className="print-card print-card-button";card.setAttribute("aria-label","Ver detalhes de "+item.name);
      const cover=item.photo_url||itemPhotos[0]?.photo_url;
      const img=makeImage(cover,item.name);if(img)card.append(img);
      const details=document.createElement("div");details.className="print-details";
      const title=document.createElement("h3");title.textContent=item.name;
      const desc=document.createElement("p");desc.className="print-card-summary";desc.textContent=(item.description||"").replace(/\s+/g," ").trim();
      const price=document.createElement("p");price.className="print-card-price";price.textContent="Projeto demonstrativo";
      const hint=document.createElement("span");hint.className="print-open-hint";hint.textContent="Ver peça e fotografias →";
      details.append(title,desc,price,hint);card.append(details);
      card.addEventListener("click",()=>openPrintDetails(item,itemPhotos,allowed.filter(x=>x.print_id===item.id)));
      printsGrid.append(card);
    });
  } catch(error) {
    console.error(error);
    showMessage(filamentGrid,"Não foi possível carregar o catálogo.","Verifica a ligação e as permissões do Supabase.");
    showMessage(printsGrid,"Não foi possível carregar as impressões.","Confirma as permissões das vistas públicas no Supabase.");
  }
}

let adminStateEpoch=0;
async function setAdminState(user) {
  const token=++adminStateEpoch;
  $("#admin-dashboard").hidden=true;
  $("#admin-login").hidden=false;
  if(!user)return;
  $("#login-message").textContent="A verificar permissões…";
  try {
    const {data,error}=await client.rpc("cz_current_role");
    if(token!==adminStateEpoch)return;
    if(error)throw error;
    if(data==="operator"){location.replace("gestao.html");return;}
    if(data!=="admin"){
      await client.auth.signOut();
      $("#login-message").textContent="Conta sem autorização para a área privada.";
      return;
    }
    $("#admin-login").hidden=true;
    $("#admin-dashboard").hidden=false;
    $("#admin-user").textContent="Sessão iniciada: "+user.email;
    loadAdminFilaments();
  } catch(error) {
    if(token===adminStateEpoch)$("#login-message").textContent="Não foi possível verificar as permissões. Tenta novamente.";
  }
}

async function loadAdminFilaments() {
  const list=$("#admin-filament-list");
  list.textContent="A carregar inventário…";
  const {data,error}=await client.from("filaments").select("id,brand_id,material_id,color_name,color_reference,photo_url,weight_total,weight_remaining,is_public,brands(name),materials(name)").eq("is_archived",false).order("created_at",{ascending:false});
  if(error){list.textContent="Não foi possível carregar o inventário: "+error.message;return;}
  adminFilaments=data||[];selectedIds.clear();renderAdminList();
  const {data:brands}=await client.from("brands").select("name").order("name");
  const {data:materials}=await client.from("materials").select("name").order("name");
  $("#brand-options").replaceChildren(...(brands||[]).map(x=>new Option(x.name,x.name)));
  $("#material-options").replaceChildren(...(materials||[]).map(x=>new Option(x.name,x.name)));
  await loadAdminPrints();
}

function renderAdminList() {
  const list=$("#admin-filament-list");list.replaceChildren();
  if(!adminFilaments.length){list.textContent="Ainda não tens filamentos no inventário.";return;}
  adminFilaments.forEach(item=>{
    const row=document.createElement("div");row.className="admin-row";
    const check=document.createElement("input");check.type="checkbox";check.checked=selectedIds.has(item.id);check.setAttribute("aria-label","Selecionar "+item.color_name);
    check.addEventListener("change",()=>{check.checked?selectedIds.add(item.id):selectedIds.delete(item.id);});
    row.append(check);
    const color=getHexColor(item.color_reference);
    if(color){const sw=makeColorSwatch(item.color_reference);sw.style.height="44px";sw.style.width="44px";sw.style.borderRadius="8px";row.append(sw);}
    else{const img=makeImage(item.photo_url,item.color_name);if(img){img.className="";row.append(img);}else{const sw=makeColorSwatch(null);sw.style.height="44px";sw.style.width="44px";sw.style.borderRadius="8px";row.append(sw);}}
    const info=document.createElement("div");const title=document.createElement("strong");title.textContent=item.color_name;
    const sub=document.createElement("small");sub.textContent=[item.brands?.name,item.materials?.name,item.color_reference].filter(Boolean).join(" · ");
    info.append(title,sub);row.append(info);
    const stock=document.createElement("span");stock.className="stock";stock.textContent=`${item.weight_remaining} g / ${item.weight_total} g`;row.append(stock);
    const actions=document.createElement("div");actions.style.display="flex";actions.style.gap="7px";actions.style.alignItems="center";
    const publish=document.createElement("button");publish.type="button";publish.className="secondary-button";publish.textContent=item.is_public?"Ocultar":"Publicar";
    publish.addEventListener("click",()=>updateFilament(item.id,{is_public:!item.is_public}));
    const weight=document.createElement("button");weight.type="button";weight.className="secondary-button";weight.textContent="Alterar peso";
    weight.textContent="Gerir stock";
    weight.addEventListener("click",()=>{location.href="gestao.html";});
    const remove=document.createElement("button");remove.type="button";remove.className="secondary-button delete-button";remove.textContent="Arquivar";
    remove.addEventListener("click",()=>deleteFilament(item));
    actions.append(publish,weight,remove);row.append(actions);list.append(row);
  });
}

async function updateFilament(id,changes) {
  const {error}=await client.from("filaments").update(changes).eq("id",id);
  if(error){alert("Não foi possível guardar: "+error.message);return;}
  await loadAdminFilaments();await loadPublicCatalog();
}

async function deleteFilament(item) {
  if(["localhost","127.0.0.1","[::1]"].includes(location.hostname)){alert("Modo de teste local: nenhuma alteração enviada.");return;}
  if(!confirm(`Arquivar o filamento "${item.color_name}"? Será ocultado do catálogo e o histórico será preservado.`))return;
  const {error}=await client.rpc("cz_set_filament_archived",{p_filament_id:item.id,p_archived:true});
  if(error){alert("Não foi possível arquivar: "+error.message);return;}
  selectedIds.delete(item.id);
  await loadAdminFilaments();
  await loadPublicCatalog();
}


let adminPrints=[];
let printMaterials=[];
let editingPrintId=null;
let editingPrintPhotos=[];
let editingPrintMaterialIds=[];
let selectedCoverKey=null;
let previewObjectUrls=[];
function clearPreviewUrls(){previewObjectUrls.forEach(url=>URL.revokeObjectURL(url));previewObjectUrls=[];}
function getPhotoChoices(){
  const removed=new Set([...$("#print-existing-photos").querySelectorAll(".remove-print-photo:checked")].map(el=>el.value));
  return [...editingPrintPhotos.filter(p=>!removed.has(String(p.id))).map(p=>({key:"old-"+p.id,url:p.photo_url})),
    ...[...$("#print-photos").files].map((file,i)=>({key:"new-"+i,file}))];
}
function refreshPhotoChoices(){
  clearPreviewUrls();const choices=getPhotoChoices(),holder=$("#print-photo-choices");holder.replaceChildren();
  if(!choices.some(c=>c.key===selectedCoverKey))selectedCoverKey=choices[0]?.key||null;
  if(!choices.length){holder.textContent="Adiciona fotografias para escolheres a imagem principal.";return;}
  const title=document.createElement("strong");title.textContent="Escolhe a fotografia principal";holder.append(title);
  const gallery=document.createElement("div");gallery.className="print-photo-picker";
  choices.forEach((choice,i)=>{
    const label=document.createElement("label");label.className="print-photo-option";
    const img=document.createElement("img");img.alt="Fotografia "+(i+1);img.src=choice.file?URL.createObjectURL(choice.file):choice.url;
    if(choice.file)previewObjectUrls.push(img.src);
    const radio=document.createElement("input");radio.type="radio";radio.name="print-cover-choice";radio.checked=choice.key===selectedCoverKey;
    radio.addEventListener("change",()=>{selectedCoverKey=choice.key;$("#print-preview").hidden=true;});
    const text=document.createElement("span");text.textContent="Fotografia principal";label.append(img,radio,text);gallery.append(label);
  });holder.append(gallery);
}
function showPrintPreview(){
  const choices=getPhotoChoices(),area=$("#print-preview");area.replaceChildren();
  const title=document.createElement("h3");title.textContent="Pré-visualização privada — não publicada";area.append(title);
  const card=document.createElement("div");card.className="print-preview-card";
  const chosen=choices.find(c=>c.key===selectedCoverKey)||choices[0];
  if(chosen){const img=document.createElement("img");img.alt="Fotografia principal";img.src=chosen.file?URL.createObjectURL(chosen.file):chosen.url;if(chosen.file)previewObjectUrls.push(img.src);card.append(img);}
  const name=document.createElement("h3");name.textContent=$("#print-name").value.trim()||"Impressão sem nome";card.append(name);
  const price=document.createElement("p");const raw=$("#print-price").value;price.textContent=raw!==""&&Number.isFinite(Number(raw))?Number(raw).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})+" (referência)":"Preço sob consulta";card.append(price);
  [["Descrição","print-description"],["Informações úteis","print-useful-info"],["Observações","print-observations"]].forEach(([label,id])=>{const value=$("#"+id).value.trim();if(value){const p=document.createElement("p");const strong=document.createElement("strong");strong.textContent=label+": ";p.append(strong,document.createTextNode(value));card.append(p);}});
  const materials=[...$("#print-material-options").querySelectorAll('input[type="checkbox"]:checked')].map(input=>input.parentElement.textContent.trim());if(materials.length){const p=document.createElement("p");p.textContent="Materiais: "+materials.join(", ");card.append(p);}
  const state=document.createElement("p");state.textContent=$("#print-publish").checked?"Marcada para publicação ao guardar.":"Será guardada como oculta.";card.append(state);
  area.append(card);area.hidden=false;area.scrollIntoView({behavior:"smooth",block:"start"});
}
$("#print-preview-button")?.addEventListener("click",showPrintPreview);
$("#print-existing-photos")?.addEventListener("change",event=>{if(event.target.classList.contains("remove-print-photo")){refreshPhotoChoices();$("#print-preview").hidden=true;}});


function printDefaultOptions(select, values, selected=""){
  const choices=[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-PT"));
  select.replaceChildren(new Option("Sem predefinição",""),...choices.map(v=>new Option(v,v)));
  if(selected&&!choices.includes(selected))select.add(new Option(selected+" (anterior)",selected));
  select.value=selected;
}
function refreshPrintDefaults(color="",material=""){
  printDefaultOptions($("#print-default-color"),adminFilaments.map(f=>f.color_name),color);
  printDefaultOptions($("#print-default-material"),adminFilaments.filter(f=>color&&f.color_name===color).map(f=>f.materials?.name),material);
}
$("#print-default-color")?.addEventListener("change",()=>refreshPrintDefaults($("#print-default-color").value));
function resetPrintEditor(){
  editingPrintId=null;editingPrintPhotos=[];editingPrintMaterialIds=[];selectedCoverKey=null;
  clearPreviewUrls();$("#print-preview").hidden=true;
  $("#print-form").reset();
  refreshPrintDefaults();
  $("#print-form-heading").textContent="Adicionar impressão";
  $("#print-save-button").textContent="Guardar impressão";
  $("#print-cancel-edit").hidden=true;
  $("#print-existing-photos").hidden=true;
  $("#print-existing-photos").replaceChildren();
}

async function startPrintEdit(item){
  const message=$("#print-message");message.textContent="A carregar dados da impressão…";
  const [{data:photos,error:photoError},{data:links,error:linkError}]=await Promise.all([
    client.from("print_photos").select("id,photo_url,sort_order").eq("print_id",item.id).order("sort_order"),
    client.from("print_materials").select("material_id").eq("print_id",item.id)
  ]);
  if(photoError||linkError){message.textContent="Não foi possível carregar os dados para edição: "+(photoError||linkError).message;return;}
  editingPrintId=item.id;editingPrintPhotos=photos||[];selectedCoverKey=editingPrintPhotos.find(p=>p.photo_url===item.photo_url)?("old-"+editingPrintPhotos.find(p=>p.photo_url===item.photo_url).id):null;$("#print-preview").hidden=true;editingPrintMaterialIds=(links||[]).map(link=>Number(link.material_id));
  $("#print-form").reset();
  $("#print-name").value=item.name||"";
  $("#print-price").value=item.price??"";
  $("#print-description").value=item.description||"";
  $("#print-useful-info").value=item.useful_info||"";
  $("#print-observations").value=item.observations||"";
  refreshPrintDefaults(item.default_color||"",item.default_material||"");
  $("#print-publish").checked=!!item.is_public;
  $("#print-material-options").querySelectorAll('input[type="checkbox"]').forEach(input=>input.checked=editingPrintMaterialIds.includes(Number(input.value)));
  const holder=$("#print-existing-photos");holder.replaceChildren();
  if(editingPrintPhotos.length){
    const title=document.createElement("strong");title.textContent="Fotografias atuais — assinala as que pretendes remover";holder.append(title);
    const gallery=document.createElement("div");gallery.className="edit-print-photos";
    editingPrintPhotos.forEach(photo=>{
      const label=document.createElement("label");label.className="edit-print-photo";
      const img=makeImage(photo.photo_url,"Fotografia da impressão");if(img)label.append(img);
      const check=document.createElement("input");check.type="checkbox";check.value=String(photo.id);check.className="remove-print-photo";
      const caption=document.createElement("span");caption.textContent="Remover fotografia";label.append(check,caption);gallery.append(label);
    });holder.append(gallery);
  }else{const info=document.createElement("p");info.textContent="Esta impressão não tem fotografias adicionais associadas.";holder.append(info);}
  holder.hidden=false;
  refreshPhotoChoices();
  $("#print-form-heading").textContent="Editar impressão: "+item.name;
  $("#print-save-button").textContent="Guardar alterações";
  $("#print-cancel-edit").hidden=false;
  message.textContent="A editar uma impressão existente. As alterações só serão guardadas quando confirmares.";
  $("#print-form").scrollIntoView({behavior:"smooth",block:"start"});
}
$("#print-cancel-edit")?.addEventListener("click",()=>{resetPrintEditor();$("#print-message").textContent="Edição cancelada.";});
// v0.6.2: local-only administrative draft, deliberately not published.
function open3dDraft(item){
  if(!catalogDemo)return;
  const dialog=document.createElement("dialog");
  const heading=document.createElement("h3");heading.textContent="Configuração 3D — "+item.name;
  const note=document.createElement("p");note.textContent="Rascunho administrativo local neste navegador. Não publica nem envia ficheiros.";
  const key="cz-3d-admin-demo:v1:"+String(item.id);
  const select=document.createElement("select");
  for(const [value,label] of [["off","Desativado"],["view","Apenas visualização"],["custom","Visualização e personalização"]]){
    const option=document.createElement("option");option.value=value;option.textContent=label;select.append(option);
  }
  const status=document.createElement("p");status.setAttribute("role","status");
  const details=document.createElement("p");
  let draft={version:1,articleId:String(item.id),mode:"off",config:null};
  try{const saved=JSON.parse(localStorage.getItem(key)||"null");if(saved?.version===1&&saved.articleId===String(item.id)&&["off","view","custom"].includes(saved.mode))draft=saved;}catch{status.textContent="Não foi possível recuperar o rascunho.";}
  select.value=draft.mode;
  const refresh=()=>{details.textContent=draft.config?"Configuração JSON importada (ainda não validada com geometria).":"Sem configuração de peças importada.";};refresh();
  const label=document.createElement("label");label.append("Modo do artigo ",select);
  const input=document.createElement("input");input.type="file";input.accept=".json,application/json";
  const importLabel=document.createElement("label");importLabel.append("Importar configuração administrativa JSON ",input);
  input.onchange=async()=>{const file=input.files?.[0];if(!file)return;try{if(file.size>262144)throw Error();const config=JSON.parse(await file.text());if(!config||config.version!==1||!Array.isArray(config.parts)||config.parts.length>256)throw Error();draft.config=config;refresh();status.textContent="Configuração importada. Guarda o rascunho para a conservar.";}catch{status.textContent="Configuração inválida ou demasiado grande.";}finally{input.value="";}};
  const save=document.createElement("button");save.type="button";save.textContent="Guardar rascunho local";
  save.onclick=()=>{try{draft.mode=select.value;localStorage.setItem(key,JSON.stringify(draft));status.textContent="Rascunho administrativo guardado neste navegador.";}catch{status.textContent="Não foi possível guardar o rascunho.";}};
  const remove=document.createElement("button");remove.type="button";remove.textContent="Eliminar rascunho local";remove.onclick=()=>{try{localStorage.removeItem(key);draft={version:1,articleId:String(item.id),mode:"off",config:null};select.value="off";refresh();status.textContent="Rascunho eliminado.";}catch{status.textContent="Não foi possível eliminar o rascunho.";}};
  const close=document.createElement("button");close.type="button";close.textContent="Fechar";close.onclick=()=>dialog.close();
  dialog.append(heading,note,label,importLabel,details,save,remove,close,status);document.body.append(dialog);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
}

async function loadAdminPrints() {
  const list=$("#admin-print-list");if(!list)return;
  list.textContent="A carregar impressões…";
  const [{data:prints,error:pe},{data:materials,error:me}]=await Promise.all([
    client.from("prints").select("id,name,description,photo_url,price,useful_info,observations,default_color,default_material,is_public").order("created_at",{ascending:false}),
    client.from("materials").select("id,name").order("name")
  ]);
  if(pe){list.textContent="Não foi possível carregar as impressões: "+pe.message;return;}
  if(me){list.textContent="Não foi possível carregar os materiais: "+me.message;return;}
  adminPrints=prints||[];printMaterials=materials||[];
  refreshPrintDefaults($("#print-default-color").value,$("#print-default-material").value);
  const choices=$("#print-material-options");choices.replaceChildren();
  if(!printMaterials.length)choices.textContent="Ainda não existem materiais cadastrados.";
  printMaterials.forEach(material=>{const label=document.createElement("label");label.className="material-option";const check=document.createElement("input");check.type="checkbox";check.value=material.id;const span=document.createElement("span");span.textContent=material.name;label.append(check,span);choices.append(label);});
  list.replaceChildren();
  if(!adminPrints.length){list.textContent="Ainda não tens impressões. Usa o formulário acima para adicionar a primeira.";return;}
  adminPrints.forEach(item=>{
    const row=document.createElement("div");row.className="admin-print-row";
    const image=makeImage(item.photo_url,item.name);if(image){image.className="admin-print-thumb";row.append(image);}else{const placeholder=document.createElement("div");placeholder.className="admin-print-thumb admin-print-placeholder";placeholder.textContent="3D";row.append(placeholder);}
    const info=document.createElement("div");const title=document.createElement("strong");title.textContent=item.name;const meta=document.createElement("small");meta.textContent=[item.price!==null&&item.price!==undefined?Number(item.price).toLocaleString("pt-PT",{style:"currency",currency:"EUR"}):"Preço sob consulta",item.is_public?"Publicado":"Oculto"].join(" · ");info.append(title,meta);row.append(info);
    const actions=document.createElement("div");actions.className="admin-print-actions";
    const visibility=document.createElement("button");visibility.type="button";visibility.className="secondary-button";visibility.textContent=item.is_public?"Ocultar":"Publicar";visibility.addEventListener("click",()=>setPrintVisibility(item.id,!item.is_public));
    const remove=document.createElement("button");remove.type="button";remove.className="secondary-button delete-button";remove.textContent="Eliminar";remove.addEventListener("click",()=>deletePrint(item));
    const edit=document.createElement("button");edit.type="button";edit.className="secondary-button";edit.textContent="Editar";edit.addEventListener("click",()=>startPrintEdit(item));
    if(catalogDemo){const config3d=document.createElement("button");config3d.type="button";config3d.className="secondary-button";config3d.textContent="Configuração 3D";config3d.addEventListener("click",()=>open3dDraft(item));actions.append(config3d);}
    actions.append(edit,visibility,remove);row.append(actions);list.append(row);
  });
}
async function setPrintVisibility(id,isPublic){
  const {error}=await client.from("prints").update({is_public:isPublic}).eq("id",id);
  if(error){alert("Não foi possível alterar a publicação: "+error.message);return;}
  await loadAdminPrints();await loadPublicCatalog();
}
async function deletePrint(item){
  if(!confirm('Queres mesmo eliminar "'+item.name+'"? Esta ação não pode ser desfeita.'))return;
  const {error}=await client.from("prints").delete().eq("id",item.id);
  if(error){alert("Não foi possível eliminar a impressão: "+error.message);return;}
  await loadAdminPrints();await loadPublicCatalog();
}
// Alguns navegadores não identificam o MIME de fotografias válidas.
// Aceitar a extensão conhecida apenas quando o tipo MIME não está disponível.
function isSupportedImageFile(file){
  if(file.type)return ["image/jpeg","image/png","image/webp"].includes(file.type.toLowerCase());
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}
function imageUploadFile(file){
  if(file.type)return file;
  const ext=file.name.split(".").pop().toLowerCase();
  const mime=ext==="png"?"image/png":ext==="webp"?"image/webp":"image/jpeg";
  return new File([file],file.name,{type:mime,lastModified:file.lastModified});
}
$("#print-photos")?.addEventListener("change",event=>{
  const files=[...event.target.files];
  if(files.length>4){alert("Podes selecionar no máximo 4 fotografias.");event.target.value="";}
  else if(files.some(file=>!isSupportedImageFile(file))){alert("Todos os ficheiros têm de ser imagens.");event.target.value="";}
  refreshPhotoChoices();$("#print-preview").hidden=true;
});
$("#print-form")?.addEventListener("submit",async event=>{
  event.preventDefault();
  const message=$("#print-message"),save=$("#print-save-button");
  const wasEditing=editingPrintId!==null,printId=editingPrintId;
  message.textContent=wasEditing?"A guardar alterações…":"A guardar impressão…";
  save.disabled=true;
  try{
    const name=$("#print-name").value.trim();
    const priceValue=$("#print-price").value.trim();
    const price=priceValue===""?null:Number(priceValue);
    if(price!==null&&(!Number.isFinite(price)||price<0))throw new Error("Indica um preço válido.");
    const files=[...$("#print-photos").files];
    if(files.length>4||files.some(file=>!isSupportedImageFile(file)))throw new Error("Seleciona no máximo 4 ficheiros de imagem.");
    const removedIds=wasEditing?[...$("#print-existing-photos").querySelectorAll(".remove-print-photo:checked")].map(input=>input.value):[];
    const keptPhotos=wasEditing?editingPrintPhotos.filter(photo=>!removedIds.includes(String(photo.id))):[];
    if(keptPhotos.length+files.length>4)throw new Error("Podes ter no máximo 4 fotografias. Assinala as antigas que pretendes remover.");
    const defaultColor=$("#print-default-color").value,defaultMaterial=$("#print-default-material").value;
    const previous=adminPrints.find(p=>String(p.id)===String(printId));
    const unchanged=wasEditing&&defaultColor===(previous?.default_color||"")&&defaultMaterial===(previous?.default_material||"");
    if(!unchanged&&defaultMaterial&&!adminFilaments.some(f=>f.color_name===defaultColor&&f.materials?.name===defaultMaterial))throw new Error("Seleciona uma combinação válida de cor e material.");
    const payload={
      name,price,description:$("#print-description").value.trim()||null,
      useful_info:$("#print-useful-info").value.trim()||null,
      observations:$("#print-observations").value.trim()||null,
      default_color:$("#print-default-color").value.trim()||null,
      default_material:$("#print-default-material").value.trim()||null,
      is_public:$("#print-publish").checked
    };
    let id=printId;
    if(wasEditing){
      const {error}=await client.from("prints").update(payload).eq("id",id);
      if(error)throw error;
    }else{
      const {data:created,error}=await client.from("prints").insert(payload).select("id").single();
      if(error)throw error;
      id=created.id;
    }
    const materialIds=[...$("#print-material-options").querySelectorAll('input[type="checkbox"]:checked')].map(input=>Number(input.value));
    if(wasEditing){
      const oldIds=editingPrintMaterialIds;
      const toRemove=oldIds.filter(oldId=>!materialIds.includes(oldId));
      const toAdd=materialIds.filter(newId=>!oldIds.includes(newId));
      if(toRemove.length){
        const {error}=await client.from("print_materials").delete().eq("print_id",id).in("material_id",toRemove);
        if(error)throw error;
      }
      if(toAdd.length){
        const {error}=await client.from("print_materials").insert(toAdd.map(material_id=>({print_id:id,material_id})));
        if(error)throw error;
      }
    }else if(materialIds.length){
      const {error}=await client.from("print_materials").insert(materialIds.map(material_id=>({print_id:id,material_id})));
      if(error)throw error;
    }
    const uploaded=[];
    for(let i=0;i<files.length;i++){
      const file=files[i],safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"-");
      const path="prints/"+crypto.randomUUID()+"-"+safeName;
      const {error}=await client.storage.from("catalogo-fotos").upload(path,imageUploadFile(file),{upsert:false});
      if(error)throw error;
      const {data:urlData}=client.storage.from("catalogo-fotos").getPublicUrl(path);
      uploaded.push({print_id:id,photo_url:urlData.publicUrl,sort_order:keptPhotos.length+i});
    }
    if(uploaded.length){
      const {error}=await client.from("print_photos").insert(uploaded);
      if(error)throw error;
    }
    if(removedIds.length){
      const {error}=await client.from("print_photos").delete().eq("print_id",id).in("id",removedIds);
      if(error)throw error;
    }
    const allPhotos=[...keptPhotos,...uploaded];
    const chosenPhoto=selectedCoverKey?.startsWith("old-")?keptPhotos.find(p=>"old-"+p.id===selectedCoverKey):selectedCoverKey?.startsWith("new-")?uploaded[Number(selectedCoverKey.slice(4))]:null;
    if(wasEditing||allPhotos.length){
      const originalCover=wasEditing?adminPrints.find(item=>item.id===id)?.photo_url:null;
      const cover=chosenPhoto?.photo_url||allPhotos[0]?.photo_url||(wasEditing&&editingPrintPhotos.length===0?originalCover:null)||null;
      const {error}=await client.from("prints").update({photo_url:cover}).eq("id",id);
      if(error)throw error;
    }
    resetPrintEditor();
    message.textContent=wasEditing?"Alterações guardadas com sucesso.":"Impressão guardada com sucesso.";
    await loadAdminPrints();await loadPublicCatalog();
  }catch(error){
    console.error(error);
    message.textContent="Erro ao guardar: "+(error.message||"confirma os dados e as permissões.")+" Se a operação foi interrompida, verifica os dados antes de tentares novamente.";
  }finally{save.disabled=false;}
});

$("#login-form")?.addEventListener("submit",async event=>{
  event.preventDefault();$("#login-message").textContent="A entrar…";
  const {data,error}=await client.auth.signInWithPassword({email:$("#login-email").value,password:$("#login-password").value});
  if(error){$("#login-message").textContent="Não foi possível entrar. Confirma o email e a palavra-passe.";return;}
  $("#login-message").textContent="Sessão iniciada.";setAdminState(data.user);
});
$("#logout-button")?.addEventListener("click",async()=>{await client.auth.signOut();setAdminState(null);});
$("#color-reference")?.addEventListener("input", updateColorPreview);
updateColorPreview();
$("#filament-form")?.addEventListener("submit",async event=>{
  event.preventDefault();const message=$("#filament-message");message.textContent="A guardar…";
  try {
    const brandName=$("#new-brand").value.trim(),materialName=$("#new-material").value.trim();
    const [{data:brand,error:be},{data:material,error:me}]=await Promise.all([
      client.from("brands").upsert({name:brandName},{onConflict:"name"}).select("id").single(),
      client.from("materials").upsert({name:materialName},{onConflict:"name"}).select("id").single()
    ]);
    if(be)throw be;if(me)throw me;
    let photoUrl=null;const file=$("#filament-photo").files[0];
    if(file){
      if(!isSupportedImageFile(file))throw new Error("O ficheiro tem de ser uma imagem.");
      const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"-");
      const path=`filaments/${crypto.randomUUID()}-${safeName}`;
      const {error:uploadError}=await client.storage.from("catalogo-fotos").upload(path,file,{upsert:false});
      if(uploadError)throw uploadError;
      const {data:urlData}=client.storage.from("catalogo-fotos").getPublicUrl(path);photoUrl=urlData.publicUrl;
    }
    const total=Number($("#weight-total").value),remaining=Number($("#weight-remaining").value);
    if(!Number.isInteger(total)||!Number.isInteger(remaining)||total<1||remaining<0||remaining>total)throw new Error("Confirma os pesos: o restante deve estar entre zero e o peso inicial.");
    const {error}=await client.from("filaments").insert({brand_id:brand.id,material_id:material.id,color_name:$("#color-name").value.trim(),color_reference:$("#color-reference").value.trim()||null,photo_url:photoUrl,weight_total:total,weight_remaining:remaining,is_public:$("#publish-new").checked});
    if(error)throw error;
    $("#filament-form").reset();updateColorPreview();$("#weight-total").value=1000;$("#weight-remaining").value=1000;
    message.textContent="Filamento guardado com sucesso.";await loadAdminFilaments();await loadPublicCatalog();
  } catch(error){console.error(error);message.textContent="Erro ao guardar: "+error.message;}
});
async function bulkSetVisibility(isPublic) {
  const ids=[...selectedIds];if(!ids.length){alert("Seleciona primeiro pelo menos um filamento.");return;}
  const {error}=await client.from("filaments").update({is_public:isPublic}).in("id",ids);
  if(error){alert("Não foi possível atualizar: "+error.message);return;}
  await loadAdminFilaments();await loadPublicCatalog();
}
$("#bulk-show")?.addEventListener("click",()=>bulkSetVisibility(true));
$("#bulk-hide")?.addEventListener("click",()=>bulkSetVisibility(false));
searchInput?.addEventListener("input",renderFilaments);
materialFilter?.addEventListener("change",renderFilaments);
brandFilter?.addEventListener("change",renderFilaments);

// Abrir a área privada quando o utilizador carrega no respetivo link.
const adminSection = $("#admin");
function revealAdminSection() {
  if (!adminSection) return;
  adminSection.hidden = false;
  adminSection.scrollIntoView({ behavior: "smooth", block: "start" });
}
$(".admin-link")?.addEventListener("click", event => {
  event.preventDefault();
  revealAdminSection();
  if (window.location.hash !== "#admin") history.replaceState(null, "", "#admin");
});
if (window.location.hash === "#admin") revealAdminSection();

client.auth.getSession().then(({data})=>setAdminState(data.session?.user||null));
client.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>setAdminState(session?.user||null),0);});
loadPublicCatalog();
