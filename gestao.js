"use strict";
const localHost=["localhost","127.0.0.1","[::1]"].includes(location.hostname);
const demo=localHost&&new URLSearchParams(location.search).get("demo")==="1";
const readOnly=localHost&&!demo;
function demoClient(){
 const tables=Object.fromEntries(["cz_customers","cz_orders","cz_order_items","cz_deliveries","cz_delivery_items","cz_payments"].map(k=>[k,[]]));
 let next=1;
 const date=()=>new Date().toISOString().slice(0,10);
 const same=(a,b)=>String(a)===String(b);
 const insert=(table,p)=>{const r={id:next++,...(table==="cz_orders"?{archived:false,order_date:date(),status:"pending"}:{}),...p};tables[table].push(r);return r;};
 const session={user:{id:"demo-local"}};
 return {
 auth:{getSession:async()=>({data:{session}}),onAuthStateChange:()=>{},signOut:async()=>{}},
 from(table){
 if(!Object.hasOwn(tables,table))throw Error("Tabela indisponível na demonstração.");
 let filters=[],sort=null,limit=Infinity,mode="read",payload=null,single=false;
 const q={select(){return q},eq(k,v){filters.push(r=>same(r[k],v));return q},in(k,v){filters.push(r=>v.some(x=>same(x,r[k])));return q},not(k,op,v){filters.push(r=>!v.slice(1,-1).split(",").includes(r[k]));return q},order(k,o={}){sort=[k,o.ascending!==false];return q},limit(n){limit=n;return q},insert(p){mode="insert";payload=p;return q},update(p){mode="update";payload=p;return q},single(){single=true;return q},then(resolve,reject){
 return Promise.resolve().then(()=>{
 let rows=tables[table].filter(r=>filters.every(f=>f(r)));
 if(mode==="insert"){
 if(table==="cz_payments"){
 const o=tables.cz_orders.find(r=>same(r.id,payload.order_id));
 const total=tables.cz_order_items.filter(r=>same(r.order_id,payload.order_id)).reduce((n,r)=>n+Math.round(Number(r.unit_price)*100)*Number(r.quantity),0);
 const paid=tables.cz_payments.filter(r=>same(r.order_id,payload.order_id)).reduce((n,r)=>n+Math.round(Number(r.amount)*100),0);
 const amount=Number(payload.amount),tip=Number(payload.tip_amount??0),cents=Math.round(amount*100);
 if(!o||o.status==="cancelled"||!Number.isFinite(amount)||!Number.isFinite(tip)||amount<=0||tip<0||Math.abs(amount*100-cents)>1e-6||Math.abs(tip*100-Math.round(tip*100))>1e-6||cents>total-paid||(tip>0&&cents!==total-paid))throw Error("Pagamento ou gorjeta incompatível com o saldo.");
 payload={...payload,tip_amount:tip};
 }
 rows=[insert(table,payload)];
 }
 if(mode==="update")for(const r of rows){
 if(table==="cz_order_items"){const o=tables.cz_orders.find(o=>same(o.id,r.order_id));const delivered=tables.cz_delivery_items.filter(d=>same(d.order_item_id,r.id)).reduce((n,d)=>n+d.quantity,0);if(!o||["delivered","cancelled"].includes(o.status)||Number(payload.quantity??r.quantity)<delivered)throw Error("Alteração incompatível com as entregas.");}
 if(table==="cz_orders"&&payload.status==="cancelled"&&tables.cz_deliveries.some(d=>same(d.order_id,r.id)))throw Error("Encomenda com entregas.");
 Object.assign(r,payload);}
 if(sort)rows=[...rows].sort((a,b)=>(typeof a[sort[0]]==="number"?a[sort[0]]-b[sort[0]]:String(a[sort[0]]??"").localeCompare(String(b[sort[0]]??"")))*(sort[1]?1:-1));
 rows=rows.slice(0,limit).map(r=>({...r}));
 if(single&&rows.length!==1)throw Error("Registo indisponível.");
 return {data:single?rows[0]:rows,error:null};
 }).catch(error=>({data:null,error})).then(resolve,reject);
 }};return q;
 },
 async rpc(name,p){
 if(name==="cz_current_role")return {data:"operator"};
 if(name==="cz_create_order_complete"){const existing=tables.cz_orders.find(o=>o.request_id===p.p_request_id);if(existing)return {data:existing.id};const o=insert("cz_orders",{customer_id:p.p_customer_id,due_date:p.p_due_date,notes:p.p_notes,request_id:p.p_request_id});for(const i of p.p_items)insert("cz_order_items",{...i,order_id:o.id});return {data:o.id,error:null};}
 if(["cz_delete_commercial","cz_delete_commercial_record"].includes(name)){
 const entity=p.p_entity,id=p.p_id,match=r=>same(r.id,id),remove=(table,fn)=>{tables[table]=tables[table].filter(r=>!fn(r));};
 if(entity==="customer"||entity==="order"){const table=entity==="customer"?"cz_customers":"cz_orders";if(!tables[table].some(match))return {error:Error("Registo não encontrado.")};const orders=tables.cz_orders.filter(o=>entity==="customer"?same(o.customer_id,id):match(o));const hasOrder=r=>orders.some(o=>same(o.id,r.order_id));const deliveries=tables.cz_deliveries.filter(hasOrder);remove("cz_delivery_items",r=>deliveries.some(d=>same(d.id,r.delivery_id)));for(const t of ["cz_order_items","cz_deliveries","cz_payments"])remove(t,hasOrder);remove("cz_orders",r=>orders.some(o=>same(o.id,r.id)));if(entity==="customer")remove("cz_customers",match);}
 else if(entity==="item"){const i=tables.cz_order_items.find(match);if(!i||tables.cz_delivery_items.some(d=>same(d.order_item_id,id))||tables.cz_orders.some(o=>same(o.id,i.order_id)&&o.status==="delivered"))return {error:Error("Artigo indisponível ou com entregas.")};remove("cz_order_items",match);}
 else if(entity==="delivery"){const d=tables.cz_deliveries.find(match);if(!d)return {error:Error("Entrega não encontrada.")};remove("cz_delivery_items",r=>same(r.delivery_id,id));remove("cz_deliveries",match);const o=tables.cz_orders.find(o=>same(o.id,d.order_id));if(o?.status==="delivered"&&tables.cz_order_items.some(i=>same(i.order_id,o.id)&&i.quantity>tables.cz_delivery_items.filter(x=>same(x.order_item_id,i.id)).reduce((n,x)=>n+x.quantity,0)))o.status="ready";}
 else if(entity==="payment"){if(!tables.cz_payments.some(match))return {error:Error("Pagamento não encontrado.")};remove("cz_payments",match);}else return {error:Error("Registo inválido.")};
 return {data:null,error:null};
 }
 if(name!=="cz_register_delivery")return {error:Error("Operação indisponível na demonstração.")};
 const o=tables.cz_orders.find(r=>same(r.id,p.p_order_id));
 const existing=tables.cz_deliveries.find(r=>r.request_id===p.p_request_id);if(existing)return {data:existing.id};
 const items=tables.cz_order_items.filter(r=>same(r.order_id,p.p_order_id));
 const delivered=id=>tables.cz_delivery_items.filter(r=>same(r.order_item_id,id)).reduce((n,r)=>n+r.quantity,0);
 if(!o||o.status!=="ready"||o.archived||!p.p_items.length||new Set(p.p_items.map(r=>String(r.order_item_id))).size!==p.p_items.length||p.p_items.some(r=>{const i=items.find(i=>same(i.id,r.order_item_id));return !i||!Number.isInteger(r.quantity)||r.quantity<=0||r.quantity+delivered(i.id)>i.quantity;}))return {error:{code:"P0001",message:"Entrega inválida ou quantidade superior à pendente."}};
 const d=insert("cz_deliveries",{order_id:o.id,request_id:p.p_request_id,...Object.fromEntries(["delivery_date","delivery_method","tracking_number","received_by","notes"].map(k=>[k,p["p_"+k]]))});
 for(const r of p.p_items)insert("cz_delivery_items",{delivery_id:d.id,order_item_id:r.order_item_id,quantity:r.quantity});
 if(items.every(i=>delivered(i.id)>=i.quantity))o.status="delivered";
 return {data:d.id,error:null};
 }
 };
}
const db=demo?demoClient():window.supabase.createClient("https://zvcifolrildgandjfkzy.supabase.co","sb_publishable_MX6RLJjYE1GzTom9Ath_Uw_AXPPOqPK");
const $ = id => document.getElementById(id);
const fmt = (n,d=2) => n == null ? "Desconhecido" : Number(n).toLocaleString("pt-PT",{minimumFractionDigits:d,maximumFractionDigits:d});
const el = (tag,text,cls) => {const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
const states={archived:"Arquivado",unverified:"Por confirmar",out_of_stock:"Sem stock",low_stock:"Stock reduzido",available:"Disponível"};
const types={initial_adjustment:"Acerto inicial",purchase:"Compra",manual_adjustment:"Ajuste manual",production:"Produção",waste:"Desperdício"};
let rows=[],active=null,busy=false,epoch=0,authorizedUser=null;
let customerRecords=[],orderRecords=[],itemRecords=[];
function localDateKey(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
function prepareDates(){
 const today=localDateKey();
 for(const x of document.querySelectorAll('#operations input[type="date"]')){
  x.min="2000-01-01";x.max="2100-12-31";x.lang="pt-PT";
  if(x.name!=="due_date"){x.defaultValue=today;if(!x.value)x.value=today;}
  if(x.dataset.calendar){x.dispatchEvent(new Event("input"));continue;}
  x.dataset.calendar="1";
  const wrap=el("div",null,"cz-calendar-wrap"),field=document.createElement("input"),trigger=el("button","Calendário"),panel=el("div",null,"cz-calendar-panel");
  field.type="text";field.placeholder="DD/MM/AAAA";field.inputMode="numeric";field.autocomplete="off";field.setAttribute("aria-label","Data DD/MM/AAAA");
  trigger.type="button";trigger.setAttribute("aria-expanded","false");panel.hidden=true;
  x.after(wrap);wrap.append(field,trigger,panel);x.classList.add("cz-date-native");x.tabIndex=-1;
  let year,month;
  const sync=()=>{field.value=x.value?datePT(x.value):"";field.setCustomValidity("");};
  const close=()=>{panel.hidden=true;trigger.setAttribute("aria-expanded","false");};
  const choose=v=>{x.value=v;sync();x.dispatchEvent(new Event("input",{bubbles:true}));x.dispatchEvent(new Event("change",{bubbles:true}));close();trigger.focus();};
  const parse=()=>{const v=field.value.trim(),m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);const iso=m?m[3]+"-"+m[2]+"-"+m[1]:"";const d=iso?new Date(iso+"T12:00:00"):null;const valid=!!d&&!isNaN(d)&&d.getFullYear()===Number(m[3])&&d.getMonth()+1===Number(m[2])&&d.getDate()===Number(m[1])&&iso>=x.min&&iso<=x.max;
   x.value=valid?iso:"";field.setCustomValidity(valid||(!v&&!x.required)?"":"Introduz uma data válida no formato DD/MM/AAAA.");};
  field.required=x.required;field.addEventListener("input",parse);field.addEventListener("change",()=>{parse();if(!field.validationMessage)x.dispatchEvent(new Event("change",{bubbles:true}));});
  x.addEventListener("input",sync);x.addEventListener("change",sync);x.form?.addEventListener("reset",()=>queueMicrotask(()=>{sync();close();}));
  x.addEventListener("invalid",()=>{field.focus();});
  function draw(){
   panel.replaceChildren();const nav=el("div",null,"cz-calendar-nav"),prev=el("button","‹"),next=el("button","›"),ms=document.createElement("select"),ys=document.createElement("select");
   ms.setAttribute("aria-label","Mês");ys.setAttribute("aria-label","Ano");
   for(let i=0;i<12;i++)ms.add(new Option(new Date(2026,i,1).toLocaleDateString("pt-PT",{month:"long"}),String(i)));
   for(let i=2000;i<=2100;i++)ys.add(new Option(String(i),String(i)));
   ms.value=String(month);ys.value=String(year);ms.onchange=()=>{month=Number(ms.value);draw();};ys.onchange=()=>{year=Number(ys.value);draw();};
   const move=n=>{const d=new Date(year,month+n,1);year=d.getFullYear();month=d.getMonth();draw();};
   prev.type=next.type="button";prev.disabled=year===2000&&month===0;next.disabled=year===2100&&month===11;prev.onclick=()=>move(-1);next.onclick=()=>move(1);nav.append(prev,ms,ys,next);panel.append(nav);
   const grid=el("div",null,"cz-calendar-grid");for(const day of ["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"])grid.append(el("span",day));
   const offset=(new Date(year,month,1).getDay()+6)%7;for(let i=0;i<offset;i++)grid.append(el("span",""));
   for(let i=1;i<=new Date(year,month+1,0).getDate();i++){const iso=[year,String(month+1).padStart(2,"0"),String(i).padStart(2,"0")].join("-"),b=el("button",String(i));b.type="button";b.setAttribute("aria-label",datePT(iso));b.setAttribute("aria-pressed",String(x.value===iso));b.onclick=()=>choose(iso);grid.append(b);}
   panel.append(grid);const now=el("button","Hoje");now.type="button";now.onclick=()=>choose(localDateKey());panel.append(now);
   if(!x.required){const clear=el("button","Limpar");clear.type="button";clear.onclick=()=>choose("");panel.append(clear);}
  }
  trigger.onclick=()=>{if(!panel.hidden){close();return;}const d=new Date((x.value||localDateKey())+"T12:00:00");year=d.getFullYear();month=d.getMonth();draw();panel.hidden=false;trigger.setAttribute("aria-expanded","true");};
  document.addEventListener("click",e=>{if(!wrap.contains(e.target))close();});wrap.addEventListener("keydown",e=>{if(e.key==="Escape"){close();trigger.focus();}});
  sync();
 }
}

function clear(){completeRequest=null;$("complete-lines").replaceChildren();$("complete-items").hidden=false;profilePayments=[];profileDeliveries=[];$("customer-profile").hidden=true;$("customer-profile").replaceChildren();for(const id of Object.keys(searchRows)){searchRows[id]=[];searchRecords[id]=[];$("count-"+id).textContent="";}dailyRows=[];$("daily-metrics").replaceChildren();$("daily-list").replaceChildren();$("daily-note").textContent="";orderRecords=[];itemRecords=[];for(const [id,label,button,caption] of [["order-edit","Nova encomenda","order-save","Criar encomenda"],["item-edit","Novo artigo","item-save","Adicionar artigo"]]){$(id).replaceChildren(new Option(label,""));$(button).textContent=caption;}$("item-order").disabled=false;customerRecords=[];$("customer-edit").replaceChildren(new Option("Novo cliente",""));$("customer-save").textContent="Registar cliente";$("delivery-lines").textContent="Seleciona uma encomenda.";epoch++;authorizedUser=null;rows=[];$("operations").hidden=true;$("customers").replaceChildren();$("orders").replaceChildren();$("order-customer").replaceChildren();$("new-customer").reset();$("new-order").reset();$("new-item").reset();$("item-order").replaceChildren();$("order-items").replaceChildren();$("deliveries").replaceChildren();$("payments").replaceChildren();$("commercial-summary").replaceChildren();$("payment-order").replaceChildren();$("new-payment").reset();paymentDetails=null;paymentSequence++;$("payment-details")?.replaceChildren();$("status-order").replaceChildren();$("delivery-order").replaceChildren();$("order-status-form").reset();$("new-delivery").reset();prepareDates();$("commercial-write-status").textContent="";$("dashboard").hidden=true;$("inventory").replaceChildren();$("history").replaceChildren();$("metrics").replaceChildren();if($("operation").open)$("operation").close();active=null;}
async function load(){
 clear();
 const token=epoch;
 $("status").textContent="A atualizar gestão…";
 try{
 const {data:session,error:sessionError}=await db.auth.getSession();if(sessionError)throw sessionError;
 if(token!==epoch)return;
 if(!session.session){clear();$("logout").hidden=true;$("status").textContent="Inicia sessão na área privada do CamadaZen.";return;}
 const auth=await db.rpc("cz_current_role");if(token!==epoch)return;
 if(auth.error)throw auth.error;
 if(!["admin","operator"].includes(auth.data)){clear();$("logout").hidden=false;$("status").textContent="Acesso não autorizado.";return;}
 $("logout").hidden=false;
 authorizedUser=session.session.user.id;
 await loadCommercial(token);
 if(token!==epoch)return;
 if(auth.data==="operator"){$("dashboard").hidden=true;$("status").textContent=demo?"DEMONSTRAÇÃO LOCAL — dados fictícios, apagados ao recarregar a página.":readOnly?"Modo de teste local — apenas leitura.":"Área de operações.";return;}
 const [stock,history]=await Promise.all([db.from("cz_stock_overview").select("*").order("color_name"),db.from("cz_stock_movements").select("id,filament_id,movement_type,quantity_g,created_at,notes").order("created_at",{ascending:false}).limit(100)]);
 if(token!==epoch)return;if(stock.error)throw stock.error;if(history.error)throw history.error;
 authorizedUser=session.session.user.id; rows=stock.data||[];const live=rows.filter(r=>!r.is_archived);
 $("metrics").replaceChildren(...[["Referências",live.length],["Stock registado",fmt(live.reduce((a,r)=>a+Number(r.weight_remaining),0)/1000)+" kg"],["Por confirmar",live.filter(r=>!r.stock_verified).length],["Stock reduzido / esgotado",live.filter(r=>["low_stock","out_of_stock"].includes(r.stock_status)).length]].map(([k,v])=>{const e=el("div",k,"metric");e.append(el("strong",v));return e;}));
 $("history").replaceChildren(...(history.data||[]).map(m=>el("div",new Date(m.created_at).toLocaleString("pt-PT")+" · "+(rows.find(r=>r.filament_id===m.filament_id)?.color_name||"#"+m.filament_id)+" · "+(types[m.movement_type]||m.movement_type)+" · "+fmt(m.quantity_g)+" g"+(m.notes?" · "+m.notes:""),"movement")));
 if(!history.data?.length)$("history").textContent="Ainda não existem movimentos.";
 render();$("dashboard").hidden=false;$("status").textContent=readOnly?"Modo de teste local — apenas leitura.":"Inventário atualizado.";
 }catch(e){if(token!==epoch)return;clear();$("status").textContent="Não foi possível carregar a gestão: "+e.message;}
}
function render(){
 const q=$("search").value.trim().toLocaleLowerCase("pt-PT");
 $("inventory").replaceChildren(...rows.filter(r=>[r.brand_name,r.material_name,r.color_name].join(" ").toLocaleLowerCase("pt-PT").includes(q)).map(r=>{
 const a=el("article","");
 const ref=String(r.color_reference||"").trim();
 const valid=/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(ref);
 const swatch=el("div",valid?"":"Cor sem referência",valid?"swatch":"swatch unknown");
 if(valid){swatch.style.backgroundColor=ref;swatch.setAttribute("role","img");swatch.setAttribute("aria-label","Amostra de cor "+ref);swatch.title=ref;}
 a.append(swatch);
 a.append(el("h3",r.color_name),el("p",[r.brand_name,r.material_name].filter(Boolean).join(" · ")),el("p",fmt(r.weight_remaining)+" g · "+(states[r.stock_status]||r.stock_status),"state "+r.stock_status),el("p","Custo médio/kg: "+(r.average_cost_kg==null?"Desconhecido":fmt(r.average_cost_kg,4)+" €")));
 if(!r.is_archived){for(const [type,label] of r.stock_verified?[["purchase","Registar compra"],["adjust","Ajustar stock"]]:[["initial","Confirmar inventário"]]){const b=el("button",label);b.type="button";b.onclick=()=>openOperation(r,type,label);a.append(b);}}
 return a;}));
}
function openOperation(r,type,label){
 if(busy||!authorizedUser)return;active={r,type,request:crypto.randomUUID(),payload:null,user:authorizedUser};$("operation-form").reset();$("operation-title").textContent=label;$("selected").textContent=r.color_name+" · "+fmt(r.weight_remaining)+" g registados";
 $("weight").min=type==="purchase"?"0.01":"0";$("weight").value="";
 $("weight-label").firstChild.textContent=type==="purchase"?"Quantidade comprada (g)":"Peso físico medido (g)";
 $("cost-label").firstChild.textContent=type==="initial"?"Custo inicial (€/kg) — facultativo":"Custo de compra (€/kg)";
 $("cost-label").hidden=type==="adjust";$("cost").required=type==="purchase";$("notes-label").hidden=type==="initial";$("notes").required=type==="adjust";$("operation-status").textContent="";$("save").disabled=false;
 for(const id of ["weight","cost","notes"])$(id).disabled=false;
 $("operation").showModal();
}
$("operation-form").addEventListener("submit",async e=>{
 e.preventDefault();if(readOnly){$("operation-status").textContent="Modo de teste local: nenhuma alteração enviada.";return;}
 if(!active||busy||active.user!==authorizedUser)return;const op=active;const {r,type,request}=op;
 if(!op.payload){const weight=Number($("weight").value),cost=$("cost").value===""?null:Number($("cost").value),notes=$("notes").value.trim();
 const base={p_filament_id:r.filament_id,p_request_id:request};
 op.payload=type==="initial"?["cz_initial_stock_adjustment",{...base,p_measured_weight_g:weight,p_initial_cost_kg:cost}]:type==="purchase"?["cz_register_stock_purchase",{...base,p_quantity_g:weight,p_unit_cost_kg:cost,p_notes:notes||null}]:["cz_adjust_stock",{...base,p_measured_weight_g:weight,p_notes:notes}];}
 busy=true;$("save").disabled=true;$("cancel").disabled=true;for(const id of ["weight","cost","notes"])$(id).disabled=true;
 try{const result=await db.rpc(...op.payload);if(result.error)throw result.error;if(active===op){$("operation").close();active=null;await load();}}
 catch(err){if(active===op){$("operation-status").textContent="Não foi possível confirmar: "+err.message+". Se houve falha de ligação, repete o mesmo pedido. Antes de iniciar outro, verifica o histórico."; if(/^(22|23|P0001)/.test(err.code||"")){op.payload=null;op.request=crypto.randomUUID();for(const id of ["weight","cost","notes"])$(id).disabled=false;}}}
 finally{busy=false;$("save").disabled=false;$("cancel").disabled=false;}
});
$("operation").addEventListener("cancel",e=>{if(busy)e.preventDefault();});
$("cancel").onclick=()=>{if(!busy){$("operation").close();active=null;load();}};
$("search").oninput=render;$("refresh").onclick=()=>{if(!commercialBusy){persistDraft();load();}};$("retry").onclick=load;
$("logout").onclick=async()=>{clear();await db.auth.signOut();location.href="index.html#admin";};
db.auth.onAuthStateChange((event,session)=>{if(!session){clear();$("logout").hidden=true;$("status").textContent="Inicia sessão na área privada do CamadaZen.";}else if(event==="SIGNED_IN"&&session.user.id!==authorizedUser){clear();setTimeout(load,0);}});

const datePT=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||"")?v.split("-").reverse().join("/"):v||"";
let dailyRows=[];
function renderDailyList(){
 const filter=$("daily-filter").value;
 const list=dailyRows.filter(o=>filter==="all"?!["delivered","cancelled"].includes(o.status)&&!o.archived:filter==="pending"?["pending","confirmed"].includes(o.status)&&!o.archived:filter==="production"?o.status==="in_production"&&!o.archived:filter==="ready"?o.status==="ready"&&!o.archived:filter==="urgent"?o.urgent&&!o.overdue:filter==="overdue"?o.overdue:filter==="partial"?o.partial:filter==="outstanding"?o.balance>0:false);
 $("daily-list").replaceChildren(...list.map(o=>{const row=el("div",null,"movement record-row");row.append(el("span",orderReference(o)+" · "+o.customer+" · "+o.articleLabel+" · "+(o.due_date?"Prazo: "+datePT(o.due_date):"Sem prazo")+(filter==="outstanding"?" · Por receber: "+fmt(o.balance/100)+" €":"")));row.append(el("span",o.statusLabel,"order-state state-"+o.status));if(!o.archived&&!["delivered","cancelled"].includes(o.status)){const b=el("button","Atualizar estado");b.type="button";b.onclick=()=>{$("module-orders").open=true;$("status-order").value=String(o.id);$("status-order").onchange();revealEntry($("order-status-form"));};row.append(b);}return row;}));
 if(!list.length)$("daily-list").textContent="Nenhuma encomenda nesta seleção.";
}
$("daily-filter").onchange=renderDailyList;
$("status-order").onchange=()=>{const o=orderRecords.find(o=>String(o.id)===$("status-order").value);const f=$("order-status-form");if(o)f.elements.namedItem("status").value=o.status; $("status-order-preview").textContent=o?$("status-order").selectedOptions[0].textContent:"";};
function renderDaily(orders,items,payments,deliveries,names){
 const complete=orders.length<100,financial=complete&&items.length<100&&payments.length<100,partialKnown=deliveries.length<100;
 const today=new Date(),dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 const start=dateKey(today);today.setDate(today.getDate()+7);const end=dateKey(today);
 const labels={pending:"Pendente",confirmed:"Confirmada",in_production:"Em produção",ready:"Pronta"};
 dailyRows=orders.filter(o=>!o.archived&&!["delivered","cancelled"].includes(o.status)).map(o=>({...o,customer:names.get(String(o.customer_id))||"Cliente "+o.customer_id,statusLabel:labels[o.status]||o.status,urgent:!!o.due_date&&o.due_date<=end,overdue:!!o.due_date&&o.due_date<start,partial:partialKnown&&deliveries.some(d=>String(d.order_id)===String(o.id))})).sort((a,b)=>(a.due_date||"9999").localeCompare(b.due_date||"9999"));
 const openRows=dailyRows;
 const articleLabel=o=>items.filter(i=>String(i.order_id)===String(o.id)).map(i=>i.quantity+" × "+i.item_name).join("; ")||"Sem artigos na lista";
 for(const o of openRows)o.articleLabel=articleLabel(o);
 const outstanding=financial?orders.filter(o=>o.status!=="cancelled").reduce((sum,o)=>{const total=items.filter(i=>String(i.order_id)===String(o.id)).reduce((n,i)=>n+Math.round(Number(i.unit_price)*100)*Number(i.quantity),0);const paid=payments.filter(p=>String(p.order_id)===String(o.id)).reduce((n,p)=>n+Math.round(Number(p.amount)*100),0);return sum+Math.max(0,total-paid);},0):null;
 const count=fn=>complete?String(dailyRows.filter(fn).length):"—";
 const metrics=[["Pendentes / confirmadas",count(o=>["pending","confirmed"].includes(o.status))],["Em produção",count(o=>o.status==="in_production")],["Prontas para entrega",count(o=>o.status==="ready")],["Prazos próximos (7 dias)",count(o=>o.urgent&&!o.overdue)],["Prazos ultrapassados",count(o=>o.overdue)],["Com entregas registadas",partialKnown?count(o=>o.partial):"—"],["Por receber",outstanding===null?"—":fmt(outstanding/100)+" €"]];
 $("daily-metrics").replaceChildren(...metrics.map(([label,value])=>{const card=el("button",null,"daily-card");card.type="button";const key=["pending","production","ready","urgent","overdue","partial","outstanding"][metrics.findIndex(m=>m[0]===label)];card.disabled=value==="—";card.onclick=()=>{$("daily-filter").value=key;renderDailyList();$("daily-list").scrollIntoView({block:"start"});};const colors={"Pendentes / confirmadas":"amber","Em produção":"blue","Prontas para entrega":"green","Prazos ultrapassados":"red"};if(Number(value)>0&&colors[label])card.classList.add("daily-"+colors[label]);card.append(el("span",label),el("strong",value));return card;}));
 if(financial){for(const o of orders.filter(o=>o.status!=="cancelled")){const balance=Math.max(0,items.filter(i=>String(i.order_id)===String(o.id)).reduce((n,i)=>n+Math.round(Number(i.unit_price)*100)*Number(i.quantity),0)-payments.filter(p=>String(p.order_id)===String(o.id)).reduce((n,p)=>n+Math.round(Number(p.amount)*100),0));const row=dailyRows.find(r=>String(r.id)===String(o.id));if(row)row.balance=balance;else if(balance>0)dailyRows.push({...o,customer:names.get(String(o.customer_id))||"Cliente "+o.customer_id,statusLabel:o.status==="delivered"?"Entregue":labels[o.status]||o.status,articleLabel:articleLabel(o),balance});}}
 $("daily-note").textContent=(!complete||!financial||!partialKnown)?"Listas limitadas a 100 registos: indicadores incompletos ocultados; a lista abaixo pode ser parcial.":"Prazos calculados pela data local do dispositivo. Valores por receber incluem encomendas entregues e não canceladas.";
 renderDailyList();
}
const searchRows={customers:[],orders:[],"order-items":[]};
const normalizeSearch=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const searchRecords={customers:[],orders:[],"order-items":[]};
function orderReference(value){const o=typeof value==="object"?value:searchRecords.orders.find(r=>String(r.id)===String(value));const id=o?.id??value;const year=/^\d{4}-\d{2}-\d{2}$/.test(o?.order_date||"")?o.order_date.slice(0,4):null;return year?"ENC-"+year+"-"+String(id).padStart(4,"0"):"ENC-"+String(id).padStart(4,"0");}

let profilePayments=[],profileDeliveries=[];
const tipCents=p=>Math.round(Number(p.tip_amount||0)*100);
const paymentLabel=p=>fmt(p.amount)+" €"+(tipCents(p)>0?" · Gorjeta: "+fmt(tipCents(p)/100)+" € · Total recebido: "+fmt((Math.round(Number(p.amount)*100)+tipCents(p))/100)+" €":"");
let paymentDetails=null,paymentSequence=0;
function openCustomerProfile(c){
 const panel=$("customer-profile");panel.replaceChildren();panel.hidden=false;
 panel.append(el("h3",c.name),el("p",[c.phone,c.email,c.address,c.notes].filter(Boolean).join(" · ")||"Sem contactos ou morada registados."));
 const actions=el("div",null,"record-row");
 const button=(parent,label,fn)=>{const b=el("button",label);b.type="button";b.onclick=fn;parent.append(b);};
 button(actions,"Editar ficha",()=>{$("customer-edit").value=String(c.id);$("customer-edit").onchange();$("new-customer").scrollIntoView({block:"start"});});
 button(actions,"Nova encomenda",()=>{$("module-orders").open=true;$("order-edit").value="";$("order-edit").onchange();$("order-customer").value=String(c.id);revealEntry($("new-order"));});
 button(actions,"Fechar ficha",()=>{panel.hidden=true;panel.replaceChildren();});panel.append(actions);
 const orders=searchRecords.orders.filter(o=>String(o.customer_id)===String(c.id));
 const ids=new Set(orders.map(o=>String(o.id)));
 const items=searchRecords["order-items"].filter(i=>ids.has(String(i.order_id)));
 const payments=profilePayments.filter(p=>ids.has(String(p.order_id)));
 const deliveries=profileDeliveries.filter(d=>ids.has(String(d.order_id)));
 const incomplete=[searchRecords.orders,searchRecords["order-items"],profilePayments,profileDeliveries].some(a=>a.length>=100);
 if(incomplete)panel.append(el("p","Histórico possivelmente incompleto: limite de 100 registos por lista."));
 else{const total=items.filter(i=>orders.some(o=>String(o.id)===String(i.order_id)&&o.status!=="cancelled")).reduce((n,i)=>n+Math.round(Number(i.unit_price)*100)*Number(i.quantity),0);const paid=payments.filter(p=>orders.some(o=>String(o.id)===String(p.order_id)&&o.status!=="cancelled")).reduce((n,p)=>n+Math.round(Number(p.amount)*100),0);panel.append(el("p","Total não cancelado: "+fmt(total/100)+" € · Pagamento: "+fmt(paid/100)+" € · Gorjetas: "+fmt(payments.reduce((n,p)=>n+tipCents(p),0)/100)+" € · Saldo: "+fmt((total-paid)/100)+" €"));}
 panel.append(el("h4","Encomendas e artigos"));
 const labels={pending:"Pendente",confirmed:"Confirmada",in_production:"Em produção",ready:"Pronta para entrega",delivered:"Entregue",cancelled:"Cancelada"};
 for(const o of orders){const row=el("div",null,"summary-card");row.append(el("strong",orderReference(o)+" · "+(labels[o.status]||o.status)),el("p",o.due_date?"Prazo: "+datePT(o.due_date):"Sem prazo"));
 for(const i of items.filter(i=>String(i.order_id)===String(o.id)))row.append(el("p",i.item_name+" · "+i.quantity+" × "+fmt(i.unit_price)+" €"));
 if(orderRecords.some(x=>String(x.id)===String(o.id)))button(row,"Editar encomenda",()=>{$("module-orders").open=true;$("order-edit").value=String(o.id);$("order-edit").onchange();revealEntry($("new-order"));});panel.append(row);}
 if(!orders.length)panel.append(el("p","Sem encomendas carregadas."));
 panel.append(el("h4","Entregas"));for(const d of deliveries)panel.append(el("p",[orderReference(d.order_id),datePT(d.delivery_date),d.delivery_method,d.tracking_number].filter(Boolean).join(" · "),"movement"));if(!deliveries.length)panel.append(el("p","Sem entregas carregadas."));
 panel.append(el("h4","Pagamentos"));for(const p of payments)panel.append(el("p",[orderReference(p.order_id),datePT(p.payment_date),paymentLabel(p),p.payment_method].filter(Boolean).join(" · "),"movement"));if(!payments.length)panel.append(el("p","Sem pagamentos carregados."));
 panel.scrollIntoView({block:"start"});
}

function deleteButton(entity,id,label){
 const b=el("button","Eliminar","danger-action");b.type="button";b.onclick=()=>deleteCommercial(entity,id,label);return b;
}
async function deleteCommercial(entity,id,label){
 if(commercialBusy||!authorizedUser||$("operations").hidden)return;
 if(readOnly){alert("Modo de teste local: nenhuma alteração enviada.");return;}
 const cascade=entity==="customer"?" Serão também eliminadas as encomendas e os respetivos artigos, entregas e pagamentos.":entity==="order"?" Serão também eliminados os artigos, entregas e pagamentos associados.":"";
 if(!confirm("Eliminar definitivamente: "+label+"?"+cascade+" Esta operação é irreversível."))return;
 const token=epoch,user=authorizedUser;commercialBusy=true;
 const buttons=[...document.querySelectorAll("#operations button")];buttons.forEach(b=>b.disabled=true);
 try{const session=await db.auth.getSession();if(session.error||session.data.session?.user.id!==user||token!==epoch)throw Error("Sessão alterada.");
 const result=await db.rpc(["customer","order"].includes(entity)?"cz_delete_commercial":"cz_delete_commercial_record",{p_entity:entity,p_id:id});if(result.error)throw result.error;
 if(token!==epoch)return;await load();if(authorizedUser===user)alert(demo?"Registo fictício eliminado.":"Registo eliminado.");
 }catch(e){if(token===epoch)alert("Não foi possível confirmar a eliminação: "+e.message+". Verifica a lista antes de repetir.");}finally{commercialBusy=false;buttons.forEach(b=>b.disabled=false);}
}
function orderBadges(o){
 const box=el("div",null,"cz-order-badges");
 if(!o)return box;
 const labels={pending:"Pendente",confirmed:"Confirmada",in_production:"Em produção",ready:"Pronta",delivered:"Entregue",cancelled:"Cancelada"};
 box.append(el("span",labels[o.status]||o.status,"cz-status state-"+o.status));
 if(searchRecords["order-items"].length>=100||profilePayments.length>=100){box.append(el("span","Saldo por confirmar","cz-status state-unknown"));return box;}
 const items=searchRecords["order-items"].filter(i=>String(i.order_id)===String(o.id));
 const total=items.reduce((n,i)=>n+Math.round(Number(i.unit_price)*100)*Number(i.quantity),0);
 const paid=profilePayments.filter(p=>String(p.order_id)===String(o.id)).reduce((n,p)=>n+Math.round(Number(p.amount)*100),0);
 if(o.status==="cancelled"&&!paid)return box;
 const state=!items.length?"unknown":paid>=total?"paid":paid>0?"partial":"unpaid";
 box.append(el("span",({unknown:"Sem artigos",paid:"Paga",partial:"Parcialmente paga",unpaid:"Por pagar"})[state],"cz-status state-"+state));
 if(state==="partial"||state==="unpaid")box.append(el("small","Por receber: "+fmt((total-paid)/100)+" €"));
 return box;
}
function renderSearch(id,customerFilter=null){
 const terms=normalizeSearch($("search-"+id).value).trim().split(/\s+/).filter(Boolean);
 const all=searchRows[id], matches=all.map((r,index)=>({r,index})).filter(({r,index})=>terms.every(term=>normalizeSearch(r).includes(term))&&(!customerFilter||String(searchRecords[id][index]?.customer_id)===customerFilter));
 $(id).replaceChildren(...matches.map(({r,index})=>{
 const record=searchRecords[id][index],row=el("div",null,"movement record-row");row.append(el("span",r));
 if(!record)return row;
 const action=(label,fn)=>{const b=el("button",label);b.type="button";b.onclick=fn;row.append(b);};
 const edit=(select,module,form)=>{if(![...$(select).options].some(o=>o.value===String(record.id)))return;action("Editar",()=>{ $(module).open=true;$(select).value=String(record.id);$(select).onchange();revealEntry($(form));});};
 if(id==="customers"){action("Abrir ficha",()=>openCustomerProfile(record));edit("customer-edit","module-customers","new-customer");action("Nova encomenda",()=>{$("module-orders").open=true;$("order-edit").value="";$("order-edit").onchange();$("order-customer").value=String(record.id);revealEntry($("new-order"));});action("Ver encomendas",()=>{$("search-orders").value="";renderSearch("orders",String(record.id));$("orders").scrollIntoView({block:"start"});});}
 if(id==="orders"){row.append(orderBadges(record));edit("order-edit","module-orders","new-order");}
 if(id==="order-items")edit("item-edit","module-orders","new-item");
 row.append(deleteButton({customers:"customer",orders:"order","order-items":"item"}[id],record.id,r));
 return row;
 }));
 $("count-"+id).textContent=matches.length+" de "+all.length+" registos carregados";
 if(!matches.length)$(id).textContent=all.length?"Nenhum resultado encontrado.":"Ainda não existem registos.";
}
for(const id of Object.keys(searchRows))$("search-"+id).oninput=()=>renderSearch(id);
let catalogItems=[],catalogColors=[];
function selectValues(id,values,selected=""){
 const select=$(id);select.replaceChildren(new Option(id==="catalog-material"?"Selecionar material":"Selecionar cor",""),...Array.from(new Set([...values,selected].filter(Boolean))).sort((a,b)=>a.localeCompare(b,"pt")).map(v=>new Option(v,v)));select.value=selected;
}
function allowedColors(id){const item=catalogItems.find(i=>String(i.id)===String(id));return catalogColors.filter(c=>!item||item.materials.includes(c.material));}
function visualColors(select,rows){
 const historical=select.czHistorical;
 if(historical&&historical.color_name===select.value&&select.dataset.filamentId===String(historical.id)&&!rows.some(c=>String(c.id)===String(historical.id)))rows=[...rows,historical];
 let menu=select.parentElement.querySelector(".cz-color-menu");
 if(!menu){menu=el("details",null,"cz-color-menu");select.after(menu);}
 menu.replaceChildren();
 const summary=el("summary",null,"cz-color-summary"),panel=el("div",null,"cz-color-preview");
 const sample=c=>{const swatch=el("span",null,"cz-color-swatch");if(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c?.color_reference||""))swatch.style.backgroundColor=c.color_reference;return swatch;};
 if(!rows.some(c=>String(c.id)===select.dataset.filamentId&&c.color_name===select.value))select.dataset.filamentId="";
 const matches=rows.filter(c=>c.color_name===select.value);if(!select.dataset.filamentId&&matches.length===1&&!select.czHistorical)select.dataset.filamentId=String(matches[0].id);
 const selected=rows.filter(c=>String(c.id)===select.dataset.filamentId&&c.color_name===select.value);
 if(selected.length===1)summary.append(sample(selected[0]));
 summary.append(el("span",(selected.length===1?[selected[0].color_name,selected[0].brand].filter(Boolean).join(" · "):select.value)||(rows.length?"Escolher cor":"Escolhe primeiro o material")));
 menu.append(summary,panel);menu.open=false;
 const clear=el("button","A combinar","cz-color-choice");clear.type="button";clear.onclick=()=>{select.czHistorical=null;select.value="";select.dataset.filamentId="";select.dispatchEvent(new Event("change",{bubbles:true}));};panel.append(clear);
 for(const c of rows){
 const tile=el("button",null,"cz-color-choice");tile.type="button";tile.setAttribute("aria-pressed",String(String(c.id)===select.dataset.filamentId&&c.color_name===select.value));
 tile.append(sample(c),el("span",[c.color_name,c.brand].filter(Boolean).join(" · ")));
 tile.onclick=()=>{if(select.czHistorical&&String(c.id)!==String(select.czHistorical.id))select.czHistorical=null;select.value=c.color_name;select.dataset.filamentId=String(c.id);select.dispatchEvent(new Event("change",{bubbles:true}));select.dispatchEvent(new Event("input",{bubbles:true}));menu.open=false;menu.querySelector("summary").focus();};panel.append(tile);
 }
 if(!rows.length)panel.append(el("p","Sem cores disponíveis para esta seleção."));
 select.classList.add("cz-color-native");select.tabIndex=-1;
}
function updateMaterials(selected="",color=""){$("catalog-color").czHistorical=null;$("catalog-color").dataset.filamentId="";const rows=allowedColors($("catalog-item").value);selectValues("catalog-material",rows.map(c=>c.material),selected);const filtered=rows.filter(c=>c.material===$("catalog-material").value);selectValues("catalog-color",filtered.map(c=>c.color_name),color);visualColors($("catalog-color"),filtered);}
$("catalog-material").onchange=()=>updateMaterials($("catalog-material").value);
$("catalog-color").onchange=()=>visualColors($("catalog-color"),allowedColors($("catalog-item").value).filter(c=>c.material===$("catalog-material").value));
$("catalog-item").onchange=()=>{const item=catalogItems.find(i=>String(i.id)===$("catalog-item").value);const form=$("new-item");if(item){form.elements.namedItem("item_name").value=item.name;form.elements.namedItem("unit_price").value=item.price??"";}const rows=allowedColors($("catalog-item").value);const m=rows.some(c=>c.material===item?.default_material)?item.default_material:"";updateMaterials(m,rows.some(c=>c.material===m&&c.color_name===item?.default_color)?item.default_color:"");$("catalog-note").textContent=item?.price==null?"Indica o valor acordado.":"Preço de referência preenchido; podes ajustá-lo.";};
async function loadCatalogOptions(token){
 let prints,filaments,materials;
 if(demo){
 prints={data:[{id:10,name:"Artigo de teste",price:12.5,default_color:"Branco",default_material:"PLA"}]};
 materials={data:[{print_id:10,material_name:"PLA"},{print_id:10,material_name:"PETG"}]};
 filaments={data:[{id:1,color_name:"Branco",material:"PLA",color_reference:"#ffffff"},{id:2,color_name:"Branco",material:"PETG",color_reference:"#eeeeee"},{id:3,color_name:"Preto",material:"PLA",color_reference:"#222222"}]};
 }else{
 [prints,filaments,materials]=await Promise.all([db.from("catalog_prints").select("id,name,price,default_color,default_material").order("name"),db.from("catalog_filaments").select("id,material,color_name,color_reference,photo_url,brand,available").eq("available",true).order("color_name"),db.from("catalog_print_materials").select("print_id,material_name")]);
 }
 if(token!==epoch)return;
 catalogItems=(prints.data||[]).map(i=>({...i,materials:(materials.data||[]).filter(m=>String(m.print_id)===String(i.id)).map(m=>m.material_name)}));catalogColors=filaments.data||[];
 $("catalog-item").replaceChildren(new Option("Artigo personalizado",""),...catalogItems.map(i=>new Option(i.name+(i.price==null?" · Sob consulta":" · "+fmt(i.price)+" €"),String(i.id))));
 updateMaterials();resetComplete();$("order-save").textContent="Guardar encomenda completa";
 $("catalog-note").textContent=prints.error||filaments.error||materials.error?"Não foi possível carregar todo o catálogo. Tenta atualizar operações.":"Seleciona um artigo ou escreve uma descrição personalizada.";
}
async function loadCommercial(token){
 await loadCatalogOptions(token);if(token!==epoch)return;
 const [customers,orders,items,deliveries,payments]=await Promise.all([
 db.from("cz_customers").select("id,name,phone,email,address,notes,street,door_number,floor_unit,postal_code,city,country").order("name").limit(100),
 db.from("cz_orders").select("id,customer_id,status,order_date,due_date,notes,archived").order("id",{ascending:false}).limit(100),
 db.from("cz_order_items").select("id,order_id,item_name,quantity,unit_price,material_name,color_name,customization,filament_id").order("id",{ascending:false}).limit(100),
 db.from("cz_deliveries").select("id,order_id,delivery_date,delivery_method,tracking_number,received_by,notes").order("id",{ascending:false}).limit(100),
 db.from("cz_payments").select("id,order_id,amount,tip_amount,payment_date,payment_method,reference,notes").order("id",{ascending:false}).limit(100)
 ]);
 if(token!==epoch)return;
 if(customers.error||orders.error||items.error||deliveries.error||payments.error)throw (customers.error||orders.error||items.error||deliveries.error||payments.error);
 profilePayments=payments.data;profileDeliveries=deliveries.data;searchRecords["order-items"]=items.data;
 searchRecords.orders=orders.data;
 customerRecords=customers.data;
 $("customer-edit").replaceChildren(new Option("Novo cliente",""),...customerRecords.map(c=>new Option(c.name,String(c.id))));
 const names=new Map(customers.data.map(c=>[String(c.id),c.name]));
 orderRecords=orders.data.filter(o=>!o.archived&&!["delivered","cancelled"].includes(o.status));
 itemRecords=items.data.filter(i=>orderRecords.some(o=>String(o.id)===String(i.order_id)));
 $("order-edit").replaceChildren(new Option("Nova encomenda",""),...orderRecords.map(o=>new Option(orderReference(o)+" · "+(names.get(String(o.customer_id))||"Cliente "+o.customer_id),String(o.id))));
 $("item-edit").replaceChildren(new Option("Novo artigo",""),...itemRecords.map(i=>new Option(orderReference(i.order_id)+" · "+i.item_name,String(i.id))));
 $("order-customer").replaceChildren(new Option("Selecionar cliente",""),...customers.data.map(c=>new Option(c.name,String(c.id))));
 restoreDraft();
 searchRecords["customers"]=customers.data;
 searchRows["customers"]=customers.data.map(c=>[c.name,c.phone,c.email,c.address,c.notes].filter(Boolean).join(" · "));
 renderSearch("customers");
 searchRecords["orders"]=orders.data;
 searchRows["orders"]=orders.data.map(o=>orderReference(o)+" · "+(names.get(String(o.customer_id))||"Cliente "+o.customer_id)+" · "+({pending:"Pendente",confirmed:"Confirmada",in_production:"Em produção",ready:"Pronta",delivered:"Entregue",cancelled:"Cancelada"}[o.status]||o.status)+" · "+datePT(o.order_date)+(o.due_date?" · Prazo: "+datePT(o.due_date):"")+(o.notes?" · "+o.notes:""));
 renderSearch("orders");
 $("item-order").replaceChildren(new Option("Selecionar encomenda",""),...orderRecords.map(o=>new Option(orderReference(o)+" · "+(names.get(String(o.customer_id))||"Cliente "+o.customer_id),String(o.id))));
 searchRecords["order-items"]=items.data;
 searchRows["order-items"]=items.data.map(i=>orderReference(i.order_id)+" · "+i.item_name+" · "+i.quantity+" × "+fmt(i.unit_price)+" € · "+[i.material_name,i.color_name,i.customization].filter(Boolean).join(" · "));
 renderSearch("order-items");
 if(!items.data.length)$("order-items").textContent="Ainda não existem artigos.";
 for(const id of ["status-order","delivery-order"]) $(id).replaceChildren(new Option("Selecionar encomenda",""),...orderRecords.filter(o=>id!=="delivery-order"||o.status==="ready").map(o=>new Option(orderReference(o)+" · "+(names.get(String(o.customer_id))||"Cliente "+o.customer_id)+" · "+items.data.filter(i=>String(i.order_id)===String(o.id)).map(i=>i.quantity+" × "+i.item_name).join("; ")+" · "+({pending:"Pendente",confirmed:"Confirmada",in_production:"Em produção",ready:"Pronta"}[o.status]||o.status),String(o.id))));
 $("deliveries").replaceChildren(...deliveries.data.map(d=>{const label=[orderReference(d.order_id),datePT(d.delivery_date),d.delivery_method,d.tracking_number,d.received_by,d.notes].filter(Boolean).join(" · ");const row=el("div",null,"movement record-row");row.append(el("span",label),orderBadges(orders.data.find(o=>String(o.id)===String(d.order_id))),deleteButton("delivery",d.id,label));return row;}));
 if(!deliveries.data.length)$("deliveries").textContent="Ainda não existem entregas.";
 const paymentCandidates=await Promise.all(orders.data.filter(o=>o.status!=="cancelled").map(async o=>{
 const id=String(o.id);
 let lines=items.data.filter(i=>String(i.order_id)===id),receipts=payments.data.filter(p=>String(p.order_id)===id);
 if(items.data.length>=100||payments.data.length>=100){
 const [a,b]=await Promise.all([db.from("cz_order_items").select("quantity,unit_price").eq("order_id",id).limit(1000),db.from("cz_payments").select("amount").eq("order_id",id).limit(1000)]);
 if(a.error||b.error||a.data.length>=1000||b.data.length>=1000)return null;
 lines=a.data;receipts=b.data;
 }
 const balance=lines.reduce((n,i)=>n+Math.round(Number(i.unit_price)*100)*Number(i.quantity),0)-receipts.reduce((n,p)=>n+Math.round(Number(p.amount)*100),0);
 return balance>0?new Option(orderReference(o)+" · "+(names.get(String(o.customer_id))||"Cliente "+o.customer_id)+" · Por receber: "+fmt(balance/100)+" €",id):null;
 }));
 if(token!==epoch)return;
 $("payment-order").replaceChildren(new Option(paymentCandidates.some(Boolean)?"Selecionar encomenda":"Sem encomendas com saldo confirmado",""),...paymentCandidates.filter(Boolean));
 $("payments").replaceChildren(...payments.data.map(p=>{const label=[orderReference(p.order_id),paymentLabel(p),datePT(p.payment_date),p.payment_method,p.reference,p.notes].filter(Boolean).join(" · ");const row=el("div",null,"movement record-row");row.append(el("span",label),orderBadges(orders.data.find(o=>String(o.id)===String(p.order_id))),deleteButton("payment",p.id,label));return row;}));
 if(!payments.data.length)$("payments").textContent="Ainda não existem pagamentos.";
 renderDaily(orders.data,items.data,payments.data,deliveries.data,names);
 const summary=$("commercial-summary");
 summary.replaceChildren();
 if(items.data.length>=100||payments.data.length>=100){summary.textContent="Resumo indisponível: as listas podem estar incompletas.";}
 else if(!orders.data.length)summary.textContent="Ainda não existem encomendas para apresentar.";
 else for(const o of orders.data){
 const total=items.data.filter(i=>String(i.order_id)===String(o.id)).reduce((sum,i)=>sum+Math.round(Number(i.unit_price)*100)*Number(i.quantity),0);
 const paid=payments.data.filter(p=>String(p.order_id)===String(o.id)).reduce((sum,p)=>sum+Math.round(Number(p.amount)*100),0);
 const card=el("div",null,"summary-card");card.append(el("strong",orderReference(o)+" · "+(names.get(String(o.customer_id))||"Cliente "+o.customer_id)),el("p",({pending:"Pendente",confirmed:"Confirmada",in_production:"Em produção",ready:"Pronta para entrega",delivered:"Entregue",cancelled:"Cancelada"}[o.status]||o.status)));const metrics=el("div",null,"summary-values");for(const [label,value] of [["Artigos",total],["Pagamento",paid],["Gorjetas",payments.data.filter(p=>String(p.order_id)===String(o.id)).reduce((n,p)=>n+tipCents(p),0)],["Total recebido",paid+payments.data.filter(p=>String(p.order_id)===String(o.id)).reduce((n,p)=>n+tipCents(p),0)],["Saldo",total-paid]]){const cell=el("div");cell.append(el("span",label),el("strong",fmt(value/100)+" €"));metrics.append(cell);}card.append(orderBadges(o),metrics);summary.append(card);
 }
 if(!customers.data.length)$("customers").textContent="Ainda não existem clientes.";
 if(!orders.data.length)$("orders").textContent="Ainda não existem encomendas.";
 $("commercial-status").textContent="Até 100 registos por lista.";
 $("operations").hidden=false;
}
$("commercial-refresh").onclick=()=>{if(!commercialBusy){persistDraft();load();}};

let commercialBusy=false;
async function saveCommercial(event,table,payload,updateId=null){
 event.preventDefault();
 const status=event.currentTarget.querySelector(".form-feedback")||$("commercial-write-status");
 if(readOnly){status.textContent="Modo de teste local: nenhuma alteração enviada.";return;}
 if(commercialBusy||!authorizedUser||$("operations").hidden)return;
 const user=authorizedUser, token=epoch, form=event.currentTarget;
 commercialBusy=true;
 const buttons=[...document.querySelectorAll("#operations button")];
 buttons.forEach(b=>b.disabled=true);
 try{
 const session=await db.auth.getSession();
 if(session.error||session.data.session?.user.id!==user||token!==epoch)throw new Error("Sessão alterada. Volta a iniciar sessão.");
 let result;
 if(updateId===null)result=await db.from(table).insert(payload);
 else {let query=db.from(table).update(payload).eq("id",updateId);if(table==="cz_orders")query=query.not("status","in","(delivered,cancelled)").eq("archived",false);result=await query.select("id").single();}
 if(result.error)throw result.error;
 if(token!==epoch)return;
 form.reset();
 await load();
 if(authorizedUser===user){finishEntry(form, demo?"Registo fictício confirmado.":"Registo confirmado.");}
 }catch(e){if(token===epoch)status.textContent="Não foi possível confirmar o registo: "+e.message+". Verifica a lista antes de repetir.";}
 finally{commercialBusy=false;buttons.forEach(b=>b.disabled=false);}
}
$("customer-edit").onchange=()=>{
 const id=$("customer-edit").value,form=$("new-customer"),c=customerRecords.find(r=>String(r.id)===id);
 form.reset();$("customer-edit").value=id;
 $("customer-save").textContent=c?"Guardar alterações":"Registar cliente";
 form.querySelector(".form-feedback").textContent="";
 if(!c)return;
 for(const [field,col] of Object.entries({name:"name",phone:"phone",email:"email",street:"street",door:"door_number",floor:"floor_unit",postal:"postal_code",city:"city",country:"country",notes:"notes"}))form.elements.namedItem(field).value=c[col]??"";
 if(c.address&&!c.street&&!c.door_number&&!c.floor_unit&&!c.postal_code&&!c.city){form.elements.namedItem("street").value=c.address;form.querySelector(".form-feedback").textContent="Morada antiga: confirma e separa os campos antes de guardar.";}
};
$("new-customer").onsubmit=e=>{
 const name=e.currentTarget.elements.namedItem("name").value.trim();
 if(!name){e.preventDefault();e.currentTarget.querySelector(".form-feedback").textContent="Indica o nome do cliente.";return;}
 const f=new FormData(e.currentTarget);
 const val=k=>String(f.get(k)||"").trim();
 const address=[ [val("street"),val("door")].filter(Boolean).join(", "),val("floor"),[val("postal"),val("city")].filter(Boolean).join(" "),val("country") ].filter(Boolean).join("\n");
 saveCommercial(e,"cz_customers",{name,address:address||null,street:val("street")||null,door_number:val("door")||null,floor_unit:val("floor")||null,postal_code:val("postal")||null,city:val("city")||null,country:val("country")||null,...Object.fromEntries(["phone","email","notes"].map(k=>[k,val(k)||null]))},$("customer-edit").value||null);
};
$("order-edit").onchange=()=>{
 const id=$("order-edit").value,form=$("new-order"),o=orderRecords.find(r=>String(r.id)===id);
 form.reset();$("order-edit").value=id;$("order-save").textContent=o?"Guardar alterações":"Guardar encomenda completa";$("complete-items").hidden=!!o;for(const x of $("complete-lines").querySelectorAll("input,select,textarea"))x.disabled=!!o;
 form.querySelector(".form-feedback").textContent="";
 showOrderStep(0);if(!o){if(!$("complete-lines").children.length)resetComplete();for(const row of $("complete-lines").children){const q=row.querySelector('[data-field="quantity"]');if(!q.value)q.value="1";}return;}
 if(![...$("order-customer").options].some(x=>x.value===String(o.customer_id)))$("order-customer").append(new Option("Cliente "+o.customer_id,String(o.customer_id)));
 form.elements.namedItem("customer").value=String(o.customer_id);
 form.elements.namedItem("due_date").value=o.due_date||"";
 form.elements.namedItem("due_date").dispatchEvent(new Event("input"));
 form.elements.namedItem("notes").value=o.notes||"";
};
$("item-edit").onchange=()=>{
 const id=$("item-edit").value,form=$("new-item"),i=itemRecords.find(r=>String(r.id)===id);
 form.reset();selectValues("catalog-color",catalogColors.map(c=>c.color_name));updateMaterials();$("item-edit").value=id;$("item-save").textContent=i?"Guardar alterações":"Adicionar artigo";
 $("item-order").disabled=!!i;form.querySelector(".form-feedback").textContent="";
 if(!i)return;
 $("item-order").value=String(i.order_id);
 for(const k of ["item_name","quantity","unit_price","customization"])form.elements.namedItem(k).value=i[k]??"";
 updateMaterials(i.material_name||"",i.color_name||"");
 $("catalog-color").dataset.filamentId=String(i.filament_id??"");
 if(i.filament_id&&!catalogColors.some(c=>String(c.id)===String(i.filament_id)))$("catalog-color").czHistorical={id:i.filament_id,color_name:i.color_name,material:i.material_name,brand:"Registo histórico"};
 $("catalog-color").onchange();
};
function finishEntry(form,message){const panel=form.closest(".entry-panel");if(panel)panel.open=false;const module=form.closest("details[id^='module-']");if(module)module.open=true;$("commercial-write-status").textContent=message;}
function revealEntry(form){const panel=form.closest(".entry-panel");if(panel)panel.open=true;form.scrollIntoView({block:"start"});}
for(const panel of document.querySelectorAll(".entry-panel"))panel.addEventListener("toggle",()=>{if(panel.open)for(const other of panel.closest("details[id^='module-']").querySelectorAll(".entry-panel"))if(other!==panel)other.open=false;});
let orderStep=0;
function showOrderStep(n){
 orderStep=n;const editing=!!$("order-edit").value;
 for(const panel of document.querySelectorAll("#new-order [data-step]"))panel.hidden=editing?[1,3].includes(Number(panel.dataset.step)):Number(panel.dataset.step)!==n;
 $("order-step-nav").hidden=editing;$("order-save").hidden=!editing&&n!==3;
 $("order-prev").hidden=n===0;$("order-next").hidden=n===3;
 $("order-step-label").textContent=["1 de 4 · Cliente","2 de 4 · Artigos","3 de 4 · Prazo e observações","4 de 4 · Confirmar"][n];
 if(n===3){const f=$("new-order").elements;const summary=$("order-review");summary.replaceChildren(el("p","Cliente: "+($("order-customer").selectedOptions[0]?.textContent||"")),el("p","Prazo: "+(datePT(f.namedItem("due_date").value)||"Sem prazo")));for(const row of $("complete-lines").children){const get=k=>row.querySelector('[data-field="'+k+'"]').value;summary.append(el("p",get("item_name")+" · "+get("material_name")+" · "+get("color_name")+" · "+get("quantity")+" × "+get("unit_price")+" €"));}summary.append(el("strong",$("complete-total").textContent));}
}
$("order-prev").onclick=()=>showOrderStep(Math.max(0,orderStep-1));
$("order-next").onclick=()=>{const panel=document.querySelector('#new-order [data-step="'+orderStep+'"]');for(const x of panel.querySelectorAll("input,select,textarea"))if(!x.reportValidity())return;showOrderStep(Math.min(3,orderStep+1));};
for(const module of document.querySelectorAll("#operations details[id^='module-']"))module.addEventListener("toggle",()=>{if(module.open)for(const other of document.querySelectorAll("#operations details[id^='module-']"))if(other!==module)other.open=false;});
let completeRequest=null;
function draftKey(){return authorizedUser&&!demo&&!readOnly?"cz-order-draft-v1:"+authorizedUser:null;}
function persistDraft(){
 const key=draftKey();if(!key||$("order-edit").value)return;
 const f=$("new-order").elements;
 const draft={step:orderStep,customer:$("order-customer").value,due:f.namedItem("due_date").value,notes:f.namedItem("notes").value,lines:[...$("complete-lines").children].map(row=>Object.fromEntries([...row.querySelectorAll("[data-field]")].map(x=>[x.dataset.field,x.value]).concat([["filament_id",row.querySelector('[data-field="color_name"]').dataset.filamentId||""]]))),request:completeRequest};
 try{sessionStorage.setItem(key,JSON.stringify(draft));}catch(e){if(completeRequest)throw Error("Não foi possível guardar a proteção de repetição no navegador.");}
}
function restoreDraft(){
 const key=draftKey();if(!key)return;
 try{const d=JSON.parse(sessionStorage.getItem(key)||"null");if(!d||!Array.isArray(d.lines)||!d.lines.length)return;
 const f=$("new-order").elements;$("order-customer").value=d.customer;f.namedItem("due_date").value=d.due||"";f.namedItem("due_date").dispatchEvent(new Event("input"));f.namedItem("notes").value=d.notes||"";
 $("complete-lines").replaceChildren();for(const line of d.lines.slice(0,100)){addCompleteLine();const row=$("complete-lines").lastElementChild;for(const k of ["catalog","item_name","material_name","color_name","quantity","unit_price","customization"]){const x=row.querySelector('[data-field="'+k+'"]');if(x.tagName==="SELECT"&&line[k]&&![...x.options].some(o=>o.value===line[k]))x.add(new Option(line[k],line[k]));x.value=line[k]??"";if(k==="material_name")x.onchange();if(k==="color_name"){x.dataset.filamentId=String(line.filament_id||"");x.onchange();}}}
 completeRequest=d.request||null;completeTotal();showOrderStep(0);
 if(completeRequest)$("new-order").querySelector(".form-feedback").textContent="Tentativa anterior por confirmar. Repete a gravação com os mesmos dados.";
 }catch(e){$("new-order").querySelector(".form-feedback").textContent="Não foi possível recuperar o rascunho.";}
}
$("new-order").addEventListener("input",()=>persistDraft());
$("new-order").addEventListener("change",()=>persistDraft());
function completeTotal(){let cents=0;for(const row of $("complete-lines").children)cents+=Math.round(Number(row.querySelector('[data-field="unit_price"]').value)*100)*Number(row.querySelector('[data-field="quantity"]').value);$("complete-total").textContent="Total: "+fmt(cents/100)+" €";}
function addCompleteLine(){
 const parent=$("complete-lines");if(parent.children.length>=100)return;
 const row=el("div",null,"complete-line");
 const field=(label,key,tag="input")=>{const l=el("label",label),x=el(tag);x.dataset.field=key;x.lang="pt-PT";x.spellcheck=["item_name","customization"].includes(key);l.append(x);row.append(l);return x;};
 const catalog=field("Artigo do catálogo","catalog","select"),name=field("Descrição","item_name"),color=field("Cor","color_name","select"),material=field("Material","material_name","select"),qty=field("Quantidade","quantity"),price=field("Preço unitário (€)","unit_price"),notes=field("Personalização","customization");
 const options=(select,values)=>select.replaceChildren(new Option("Selecionar",""),...Array.from(new Set(values.filter(Boolean))).sort().map(v=>new Option(v,v)));
 catalog.replaceChildren(new Option("Artigo personalizado",""),...catalogItems.map(i=>new Option(i.name,String(i.id))));
 const refresh=(m="",c="")=>{color.dataset.filamentId="";const rows=allowedColors(catalog.value);options(material,rows.map(x=>x.material));if([...material.options].some(o=>o.value===m))material.value=m;options(color,rows.filter(x=>x.material===material.value).map(x=>x.color_name));if([...color.options].some(o=>o.value===c))color.value=c;visualColors(color,rows.filter(x=>x.material===material.value));};
 color.parentElement.before(material.parentElement);
 refresh();material.onchange=()=>refresh(material.value);color.onchange=()=>visualColors(color,allowedColors(catalog.value).filter(x=>x.material===material.value));
 catalog.onchange=()=>{const i=catalogItems.find(x=>String(x.id)===catalog.value);if(i){name.value=i.name;price.value=i.price??"";}refresh(i?.default_material||"",i?.default_color||"");completeTotal();};
 name.required=true;qty.type="number";qty.min="1";qty.step="1";qty.defaultValue="1";qty.value="1";qty.required=true;price.type="number";price.min="0";price.step="0.01";price.required=true;
 row.oninput=completeTotal;const remove=el("button","Remover artigo","danger-action");remove.type="button";remove.onclick=()=>{if(parent.children.length>1){row.remove();completeTotal();persistDraft();}};row.append(remove);parent.append(row);completeTotal();
}
function resetComplete(){completeRequest=null;$("complete-lines").replaceChildren();addCompleteLine();showOrderStep(0);}
$("complete-add").onclick=()=>{addCompleteLine();persistDraft();};
async function saveComplete(e,customer_id,f){
 e.preventDefault();const status=e.currentTarget.querySelector(".form-feedback");
 if(readOnly){status.textContent="Modo de teste local: nenhuma alteração enviada.";return;}
 if(commercialBusy||!authorizedUser||$("operations").hidden)return;
 const items=[...$("complete-lines").children].map(row=>{const get=k=>row.querySelector('[data-field="'+k+'"]').value.trim();const fid=row.querySelector('[data-field="color_name"]').dataset.filamentId;return {item_name:get("item_name"),quantity:Number(get("quantity")),unit_price:Number(get("unit_price")),material_name:get("material_name")||null,color_name:get("color_name")||null,customization:get("customization")||null,...(fid?{filament_id:fid}:{})};});
 if(!items.length||items.some(i=>!i.item_name||!Number.isInteger(i.quantity)||i.quantity<1||!Number.isFinite(i.unit_price)||i.unit_price<0)){status.textContent="Verifica os artigos.";return;}
 const payload={p_customer_id:customer_id,p_items:items,p_due_date:f.get("due_date")||null,p_notes:String(f.get("notes")||"").trim()||null};
 if(completeRequest){try{const prior=JSON.parse(completeRequest.signature);if(prior.p_items.every(i=>!Object.hasOwn(i,"filament_id"))){const legacy={...payload,p_items:items.map(({filament_id,...i})=>i)};if(JSON.stringify(legacy)===completeRequest.signature)payload.p_items=legacy.p_items;}}catch{}}
 const signature=JSON.stringify(payload);if(completeRequest&&completeRequest.signature!==signature){status.textContent="Existe uma tentativa anterior por confirmar. Repõe os dados originais e repete, ou verifica a lista de encomendas antes de atualizar a página.";return;}
 completeRequest??={signature,id:crypto.randomUUID()};
 const token=epoch,user=authorizedUser;commercialBusy=true;const controls=[...$("new-order").querySelectorAll("input,select,textarea,button")];controls.forEach(b=>b.disabled=true);
 try{persistDraft();const session=await db.auth.getSession();if(session.error||session.data.session?.user.id!==user||token!==epoch)throw Error("Sessão alterada.");const result=await db.rpc("cz_create_order_complete",{...payload,p_request_id:completeRequest.id});if(result.error)throw result.error;if(token!==epoch)return;const key=draftKey();if(key)sessionStorage.removeItem(key);completeRequest=null;await load();if(authorizedUser===user)finishEntry($("new-order"),"Encomenda completa guardada.");}
 catch(err){if(token===epoch)status.textContent="Não foi possível confirmar: "+err.message+". Repete com os mesmos dados.";}finally{commercialBusy=false;controls.forEach(b=>b.disabled=false);}
}
$("new-order").onsubmit=e=>{
 const customer_id=e.currentTarget.elements.namedItem("customer").value;
 if(!/^\d+$/.test(customer_id)){e.preventDefault();return;}
 const f=new FormData(e.currentTarget);
 const id=$("order-edit").value||null;
 if(!id){if(orderStep!==3){e.preventDefault();return;}return saveComplete(e,customer_id,f);}
 saveCommercial(e,"cz_orders",{customer_id,due_date:f.get("due_date")||null,notes:String(f.get("notes")||"").trim()||null},id);
};

$("new-item").onsubmit=e=>{
 const f=new FormData(e.currentTarget),order_id=$("item-order").value,item_name=String(f.get("item_name")).trim(),quantity=Number(f.get("quantity")),unit_price=Number(f.get("unit_price"));
 if(!/^\d+$/.test(order_id)||!item_name||!Number.isInteger(quantity)||quantity<1||!Number.isFinite(unit_price)||unit_price<0){e.preventDefault();$("commercial-write-status").textContent="Verifica os dados do artigo.";return;}
 const id=$("item-edit").value||null;
 saveCommercial(e,"cz_order_items",{...(id?{}:{order_id}),filament_id:$("catalog-color").dataset.filamentId||null,item_name,quantity,unit_price,...Object.fromEntries(["material_name","color_name","customization"].map(k=>[k,String(f.get(k)||"").trim()||null]))},id);
};

$("order-status-form").onsubmit=e=>{
 const f=new FormData(e.currentTarget),id=String(f.get("order")),status=String(f.get("status"));
 if(!/^\d+$/.test(id)||!["pending","confirmed","in_production","ready","cancelled"].includes(status)){e.preventDefault();return;}
 saveCommercial(e,"cz_orders",{status,updated_at:new Date().toISOString()},id);
};
let deliveryLoad=0, deliveryRetry=null;
$("delivery-order").onchange=async()=>{
 const order=$("delivery-order").value, token=epoch, seq=++deliveryLoad, box=$("delivery-lines");
 box.textContent=order?"A carregar artigos…":"Seleciona uma encomenda.";
 if(!order)return;
 try{
 const items=await db.from("cz_order_items").select("id,item_name,quantity").eq("order_id",order).order("id").limit(1000);
 if(items.error)throw items.error;
 if(items.data.length>=1000)throw Error("Demasiados artigos para esta consulta.");
 const ids=items.data.map(i=>i.id);
 const lines=ids.length?await db.from("cz_delivery_items").select("order_item_id,quantity").in("order_item_id",ids).limit(1000):{data:[]};
 if(lines.error)throw lines.error;
 if(lines.data.length>=1000)throw Error("Histórico demasiado extenso para calcular pendentes.");
 if(token!==epoch||seq!==deliveryLoad)return;
 box.replaceChildren();
 for(const i of items.data){
 const done=lines.data.filter(l=>String(l.order_item_id)===String(i.id)).reduce((n,l)=>n+Number(l.quantity),0);
 const pending=Math.max(0,Number(i.quantity)-done);
 const label=el("label",i.item_name+" · Encomendadas: "+i.quantity+" · Entregues: "+done+" · Pendentes: "+pending);
 const input=document.createElement("input");input.type="number";input.min="0";input.max=String(pending);input.step="1";input.value="0";input.dataset.item=String(i.id);input.disabled=!pending;label.append(input);box.append(label);
 }
 if(!ids.length)box.textContent="Esta encomenda ainda não tem artigos.";
 }catch(e){if(token===epoch&&seq===deliveryLoad)box.textContent="Não foi possível consultar artigos: "+e.message;}
};
$("new-delivery").onsubmit=async e=>{
 e.preventDefault();
 const form=e.currentTarget,status=form.querySelector(".form-feedback"),f=new FormData(form);
 const items=[...$("delivery-lines").querySelectorAll("input[data-item]")].filter(i=>Number(i.value)>0).map(i=>({order_item_id:i.dataset.item,quantity:Number(i.value)}));
 if(!orderRecords.some(o=>String(o.id)===String(f.get("order"))&&o.status==="ready")){status.textContent="A encomenda tem de estar pronta para entrega.";return;}
 if(!items.length){status.textContent="Indica pelo menos uma quantidade a entregar.";return;}
 if(!form.reportValidity())return;
 if(readOnly){status.textContent="Modo de teste local: nenhuma alteração enviada.";return;}
 if(commercialBusy||!authorizedUser||$("operations").hidden)return;
 const payload={p_order_id:String(f.get("order")),p_delivery_date:String(f.get("delivery_date")),p_items:items,...Object.fromEntries(["delivery_method","tracking_number","received_by","notes"].map(k=>["p_"+k,String(f.get(k)||"").trim()||null]))};
 const user=authorizedUser,token=epoch,key=JSON.stringify(payload);
 if(deliveryRetry&&deliveryRetry.user===user&&deliveryRetry.key!==key){status.textContent="Existe um pedido anterior por confirmar. Repete os mesmos dados antes de criar outra entrega.";return;}
 const request=deliveryRetry?.user===user?deliveryRetry.id:crypto.randomUUID();
 deliveryRetry={user,key,id:request};
 commercialBusy=true;
 const buttons=[...document.querySelectorAll("#operations button")];buttons.forEach(b=>b.disabled=true);
 try{
 const session=await db.auth.getSession();
 if(session.error||session.data.session?.user.id!==user||token!==epoch)throw Error("Sessão alterada.");
 const result=await db.rpc("cz_register_delivery",{...payload,p_request_id:request});
 if(result.error){if(result.error.code==="P0001"||result.error.code==="22P02")deliveryRetry=null;throw result.error;}
 deliveryRetry=null;
 if(token!==epoch)return;
 await load();
 if(authorizedUser===user)finishEntry(form,demo?"Entrega fictícia confirmada.":"Entrega confirmada.");
 }catch(err){if(token===epoch)status.textContent="Entrega não confirmada: "+err.message+" Verifica o histórico antes de repetir.";}
 finally{commercialBusy=false;buttons.forEach(b=>b.disabled=false);}
};
const paymentForm=$("new-payment");
const paymentBox=el("div",null,"summary-card");paymentBox.id="payment-details";paymentBox.setAttribute("aria-live","polite");paymentForm.prepend(paymentBox);paymentBox.style.gridColumn="1/-1";paymentBox.hidden=true;
const amountInput=paymentForm.elements.namedItem("amount");
function renderPaymentBalance(){
 const preview=$("payment-balance-preview");if(!preview||!paymentDetails)return;
 const cents=Math.max(0,Math.round(Number(amountInput.value)*100)||0);
 const tip=Math.max(0,cents-paymentDetails.balance);
 preview.textContent="Pagamento da encomenda: "+fmt(Math.min(cents,paymentDetails.balance)/100)+" € · Gorjeta: "+fmt(tip/100)+" € · Saldo após pagamento: "+fmt(Math.max(0,paymentDetails.balance-cents)/100)+" €";
}
amountInput.addEventListener("input",renderPaymentBalance);
$("payment-order").onchange=async()=>{
 const id=$("payment-order").value,seq=++paymentSequence,token=epoch;
 paymentDetails=null;paymentBox.hidden=!id;amountInput.value="";amountInput.removeAttribute("max");paymentBox.textContent=id?"A consultar valores…":"Seleciona uma encomenda.";
 if(!id)return;
 try{
 const [items,payments]=await Promise.all([db.from("cz_order_items").select("item_name,quantity,unit_price").eq("order_id",id).limit(1000),db.from("cz_payments").select("amount,tip_amount,payment_date,payment_method").eq("order_id",id).limit(1000)]);
 if(seq!==paymentSequence||token!==epoch)return;
 if(items.error||payments.error||items.data.length>=1000||payments.data.length>=1000)throw Error("Não foi possível confirmar os valores completos.");
 const total=items.data.reduce((n,i)=>n+Math.round(Number(i.unit_price)*100)*Number(i.quantity),0);
 const paid=payments.data.reduce((n,p)=>n+Math.round(Number(p.amount)*100),0);
 const balance=Math.max(0,total-paid);
 paymentDetails={id,balance};
 paymentBox.replaceChildren(el("strong","Artigos da encomenda"),...items.data.map(i=>el("p",i.quantity+" × "+i.item_name+" · "+fmt(i.unit_price)+" € / un. · "+fmt(Math.round(Number(i.unit_price)*100)*Number(i.quantity)/100)+" €")));
 paymentBox.append(el("p","Total: "+fmt(total/100)+" €"),el("p","Pagamento: "+fmt(paid/100)+" €"),el("p","Gorjetas: "+fmt(payments.data.reduce((n,p)=>n+tipCents(p),0)/100)+" €"),el("p","Total recebido: "+fmt((paid+payments.data.reduce((n,p)=>n+tipCents(p),0))/100)+" €"),el("strong","Por receber: "+fmt(balance/100)+" €"));
 for(const p of payments.data)paymentBox.append(el("p",datePT(p.payment_date)+" · "+paymentLabel(p)+" · "+(p.payment_method||"")));
 const settle=el("button","Liquidar total");settle.type="button";settle.disabled=balance<=0;settle.onclick=()=>{amountInput.value=(balance/100).toFixed(2);renderPaymentBalance();};paymentBox.append(settle);
 const preview=el("p","");preview.id="payment-balance-preview";paymentBox.append(preview);renderPaymentBalance();
 }catch(e){if(seq===paymentSequence&&token===epoch)paymentBox.textContent=e.message;}
};
$("new-payment").onsubmit=e=>{
 const f=new FormData(e.currentTarget),order_id=String(f.get("order")),amount=Number(f.get("amount")),payment_date=String(f.get("payment_date"));
 if(!/^\d+$/.test(order_id)||!Number.isFinite(amount)||amount<=0||!/^\d{4}-\d{2}-\d{2}$/.test(payment_date)){e.preventDefault();$("commercial-write-status").textContent="Verifica os dados do pagamento.";return;}
 if(!paymentDetails||paymentDetails.id!==order_id||paymentDetails.balance<=0||Math.abs(amount*100-Math.round(amount*100))>0.000001){e.preventDefault();$("commercial-write-status").textContent="Confirma o saldo da encomenda antes de registar o pagamento.";return;}
 const cents=Math.round(amount*100),tip=Math.max(0,cents-paymentDetails.balance);
 if(tip>0&&!window.confirm("Confirmas a gorjeta de "+fmt(tip/100)+" €?")){e.preventDefault();return;}
 saveCommercial(e,"cz_payments",{order_id,amount:Math.min(cents,paymentDetails.balance)/100,...(tip>0?{tip_amount:tip/100}:{}),payment_date,...Object.fromEntries(["payment_method","reference","notes"].map(k=>[k,String(f.get(k)||"").trim()||null]))});
};

if(demo){$("logout").textContent="Sair da demonstração";$("logout").onclick=()=>location.href="gestao.html";}load();

for(const link of document.querySelectorAll(".quick-nav a"))link.addEventListener("click",()=>{const target=document.getElementById(link.hash.slice(1));if(target?.tagName==="DETAILS")target.open=true;});

prepareDates();
