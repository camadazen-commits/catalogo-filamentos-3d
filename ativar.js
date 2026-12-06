"use strict";
(async()=>{
 const status=document.getElementById("activation-status"),form=document.getElementById("activation-form"),home=document.getElementById("activation-home");
 const fragment=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
 const type=fragment.get("type"),access=fragment.get("access_token"),refresh=fragment.get("refresh_token");
 history.replaceState(null,"",location.pathname);
 if(location.protocol!=="https:"||location.hostname!=="camadazen.com"){status.textContent="A ativação real só está disponível no site oficial HTTPS.";return;}
 const recovery=document.getElementById("recovery-form");
 const requestRecovery=()=>{
 recovery.hidden=false;
 recovery.addEventListener("submit",async e=>{
 e.preventDefault();const button=recovery.querySelector("button"),message=document.getElementById("recovery-status");
 button.disabled=true;
 try{
 const client=window.supabase.createClient("https://zvcifolrildgandjfkzy.supabase.co","sb_publishable_MX6RLJjYE1GzTom9Ath_Uw_AXPPOqPK",{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:"implicit"}});
 const {error}=await client.auth.resetPasswordForEmail(recovery.elements.email.value.trim(),{redirectTo:"https://camadazen.com/ativar.html"});
 message.textContent=error?"Não foi possível concluir o pedido. Aguarda alguns minutos ou contacta o administrador.":"Se o endereço estiver elegível, receberás um email. Verifica também o spam.";
 }catch{message.textContent="Não foi possível concluir o pedido. Tenta mais tarde.";}finally{button.disabled=false;}
 });
 };
 if(fragment.has("error")||query.has("error")||!["invite","recovery"].includes(type)||!access||!refresh){status.textContent="Link inválido, expirado ou incompleto. Solicita um novo email de ativação ou recuperação.";requestRecovery();return;}
 try{
 const db=window.supabase.createClient("https://zvcifolrildgandjfkzy.supabase.co","sb_publishable_MX6RLJjYE1GzTom9Ath_Uw_AXPPOqPK",{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await db.auth.setSession({access_token:access,refresh_token:refresh});
 if(error||!data.session)throw Error("session");
 const verified=await db.auth.getUser();
 if(verified.error||verified.data.user?.id!==data.session.user.id)throw Error("user");
 const userId=data.session.user.id;
 status.textContent="Link validado. Escolhe a tua palavra-passe.";form.hidden=false;
 form.addEventListener("submit",async e=>{
 e.preventDefault();const password=form.elements.password.value,confirmation=form.elements.confirmation.value,button=form.querySelector("button");
 if(password.length<12||password!==confirmation){status.textContent="As palavras-passe devem coincidir e ter pelo menos 12 caracteres.";return;}
 button.disabled=true;
 try{
 const current=await db.auth.getUser();if(current.error||current.data.user?.id!==userId)throw Error("session");
 const result=await db.auth.updateUser({password});if(result.error){status.textContent="Não foi possível guardar a palavra-passe. Verifica os requisitos ou solicita um novo link.";return;}
 form.reset();form.hidden=true;status.textContent="Palavra-passe guardada. Já podes iniciar sessão no CamadaZen.";home.hidden=false;
 await db.auth.signOut({scope:"local"});
 }catch{status.textContent="Não foi possível concluir a operação. Solicita um novo link se necessário.";}finally{button.disabled=false;}
 });
 }catch{status.textContent="Não foi possível validar o link. Solicita um novo email.";requestRecovery();}
})();