import { validateCustomization } from "../_shared/validate-customization.mjs";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://camadazen.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;",
  })[char] || char);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return reply({ error: "Método não permitido." }, 405);
  }

  try {
    const apiKey = Deno.env.get("RESEND_API_KEY");
    const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");

    if (!apiKey || !turnstileSecret) {
      console.error("Configuração de Resend ou Turnstile em falta.");
      return reply({ error: "Serviço temporariamente indisponível." }, 500);
    }

    let data: Record<string, unknown>;
    try {
      const reader = req.body?.getReader();
      if (!reader) return reply({error:"Pedido inválido."},400);
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 65536) {
          await reader.cancel();
          return reply({error:"Pedido demasiado grande."},413);
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
      const parsed: unknown = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return reply({ error: "Pedido inválido." }, 400);
      }
      data = parsed as Record<string, unknown>;
    } catch {
      return reply({ error: "JSON inválido." }, 400);
    }

    const token = typeof data.turnstileToken === "string"
      ? data.turnstileToken : "";

    if (!token || token.length > 2048) {
      return reply({ error: "Verificação de segurança obrigatória." }, 403);
    }

    const verificationBody = new URLSearchParams({
      secret: turnstileSecret,
      response: token,
    });

    const ip = req.headers.get("CF-Connecting-IP");
    if (ip) verificationBody.set("remoteip", ip);

    let verification: Response;
    try {
      verification = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: verificationBody,
          signal: AbortSignal.timeout(8000),
        }
      );
    } catch (error) {
      console.error("TURNSTILE_NETWORK");
      return reply({
        error: "Não foi possível verificar a segurança. Tenta novamente.",
      }, 503);
    }

    if (!verification.ok) {
      console.error("Turnstile Siteverify HTTP:", verification.status);
      return reply({
        error: "Não foi possível verificar a segurança. Tenta novamente.",
      }, 503);
    }

    const verificationResult: unknown = await verification.json();

    if (!verificationResult || typeof verificationResult !== "object") {
      return reply({ error: "Verificação de segurança inválida." }, 403);
    }

    const result = verificationResult as {
      success?: boolean;
      hostname?: string;
    };

    if (result.success !== true || result.hostname !== "camadazen.com") {
      return reply({
        error: "Verificação de segurança inválida ou expirada. Tenta novamente.",
      }, 403);
    }

    const name = String(data.name || "").trim();
    const email = String(data.email || "").trim();
    const phone = String(data.phone || "").trim();
    const printName = String(data.printName || "").trim();
    const printId = Number(data.printId);
    const material = String(data.material || "").trim();
    const quantity = Number(data.quantity);
    const message = String(data.message || "").trim();

if (!name || !email || !printName || !material ||
    !Number.isSafeInteger(printId) || printId <= 0 ||
    !Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
      return reply({
        error: "Confirma os campos obrigatórios e a quantidade.",
      }, 400);
    }

    if (name.length > 120 || email.length > 254 ||
        phone.length > 60 || printName.length > 200 ||
        material.length > 120 || message.length > 3000 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return reply({
        error: "Algum dos dados é inválido ou demasiado longo.",
      }, 400);
    }
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Configuração do Supabase em falta.");
  return reply({ error: "Serviço temporariamente indisponível." }, 500);
}

const priceResponse = await fetch(
  `${supabaseUrl}/rest/v1/prints?id=eq.${printId}&is_public=eq.true&select=id,name,price`,
  {
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
  }
);

if (!priceResponse.ok) {
  console.error("Erro ao consultar a impressão:", priceResponse.status);
  return reply({ error: "Não foi possível consultar a impressão." }, 500);
}

const prints = await priceResponse.json();

if (!Array.isArray(prints) || prints.length !== 1) {
  return reply({ error: "Impressão não encontrada." }, 404);
}

const print = prints[0];

if (print.name !== printName) {
  return reply({ error: "Dados da impressão inválidos." }, 400);
}

const unitPrice = print.price == null || print.price === ""
  ? null
  : Number(print.price);

if (unitPrice !== null &&
    (!Number.isFinite(unitPrice) || unitPrice < 0)) {
  return reply({ error: "Valor da impressão inválido." }, 500);
}

const formatPrice = (value: number) =>
  new Intl.NumberFormat("pt-PT", {
    style: "currency",
    currency: "EUR",
  }).format(value);

const unitPriceText = unitPrice === null
  ? "Não definido"
  : formatPrice(unitPrice);

const totalPriceText = unitPrice === null
  ? "Não definido"
  : formatPrice(unitPrice * quantity);
    let customizationText = "";
    if (Object.hasOwn(data, "customization")) {
      const headers = {apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`};
      const pubResponse = await fetch(`${supabaseUrl}/rest/v1/cz_3d_publications?print_id=eq.${printId}&active=eq.true&select=print_id,revision,mode,active,public_config`, {headers});
      const catResponse = await fetch(`${supabaseUrl}/rest/v1/cz_3d_catalog_filaments?select=id,material,color_name,brand,available`, {headers});
      if (!pubResponse.ok || !catResponse.ok) return reply({error:"Personalização temporariamente indisponível."},503);
      const pubs = await pubResponse.json();
      const catalog = await catResponse.json();
      if (!Array.isArray(pubs) || pubs.length !== 1) return reply({error:"Personalização desatualizada."},409);
      try {
        const choices = validateCustomization(data.customization,pubs[0],catalog,printId);
        customizationText = choices.map(c => `${c.label}: ${c.material} — ${c.color} (${c.brand}, #${c.filamentId})`).join("; ");
      } catch {
        return reply({error:"Personalização inválida ou desatualizada."},409);
      }
    }
    const fields = [
      ["Peça", printName],
      ["Nome", name],
      ["Email", email],
      ["Telefone", phone || "Não indicado"],
      ["Material pretendido", material],
      ["Quantidade", String(quantity)],
      ["Valor unitário de referência", unitPriceText],
      ["Total de referência", totalPriceText],
      ...(customizationText ? [["Personalização 3D validada", customizationText]] : []),
      ["Mensagem", message || "Sem mensagem adicional"],
    ];

    const html = fields.map(([label, value]) =>
      `<p><strong>${label}:</strong> ${escapeHtml(value)}</p>`
    ).join("");

    const safeSubjectName = printName.replace(
      /[\r\n\u0000-\u001F\u007F]/g, " "
    );

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Catálogo 3D <onboarding@resend.dev>",
        to: ["camadazen@gmail.com"],
        reply_to: email,
        subject: `Pedido de impressão 3D: ${safeSubjectName}`,
        html,
      }),
    });

    if (!response.ok) {
      console.error("Erro Resend HTTP:", response.status);
      return reply({
        error: "Não foi possível enviar o pedido. Tenta novamente mais tarde.",
      }, 502);
    }

    return reply({
      success: true,
      message: "Pedido enviado com sucesso.",
    });
  } catch (error) {
    console.error("REQUEST_FAILED");
    return reply({
      error: "Não foi possível processar o pedido.",
    }, 500);
  }
});
