# Requisitos vinculativos 3D.34–42
34. Manter máximo quatro fotografias.
35. Storage 3D independente.
36. Processar 3MF localmente.
37. Nunca enviar 3MF original ao servidor.
38. Escolhas do visitante apenas em memória durante o pedido.
39. Sem persistência em DB, cookies, localStorage, sessionStorage, IndexedDB, analytics ou logs de conteúdo.
40. Validar escolhas no servidor e incluir descrição canónica no email.
41. Limpar escolhas após sucesso, abandono, mudança de artigo ou remoção explícita; manter em memória em caso de falha recuperável.
42. Visitante nunca altera configuração administrativa.
## Auditoria read-only print-request v5
Código ativo consultado: verifica Turnstile e hostname, valida campos e comprimento, consulta prints por id com service role, verifica nome, calcula preço e envia HTML escapado via Resend. Não há INSERT/UPDATE de pedidos nem registo explícito do corpo. Existem console.error(error) genéricos e erros de rede: substituir por códigos estáticos sem conteúdo. Não foi auditada retenção de logs da infraestrutura nem do Resend/Gmail. O email é a única persistência de negócio pretendida.
A consulta atual a prints não filtra is_public; corrigir na futura versão em ramo isolado e testar regressão. Não alterar produção.
## Contrato de integração
Payload opcional customization: {revision, choices:[{zoneId,filamentId}]}; IDs canónicos, sem nomes/cores fornecidos pelo cliente. Configuração ativa e catálogo consultados no servidor; validar artigo público, modo custom, revisão, zonas, bloqueios, materiais, grupos, disponibilidade, duplicados e limites. Gerar texto canónico separado das observações. Sem guardar payload ou resultado; sem eco em erros. Manter Turnstile e fluxo legado. Limitar tamanho do corpo antes de parse. Testar envio com mock de email e DB read-only; confirmar ausência de escrita e de logs de conteúdo. O email e fornecedor de email podem conservar o conteúdo, não prometer ausência de retenção externa.
