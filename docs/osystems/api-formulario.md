# oSystems CRM: API do formulário do site

`POST /api/v1/webhooks/site/formulario` recebe o formulário de contato/agendamento do site.
Com os dados, o CRM:

1. cria ou atualiza o **contato** e abre o **negócio** no funil da fonte (o mesmo caminho de
   Configurações › Webhooks › Captação: histórico em "Leads recebidos", regras de automação,
   autorização da IA);
2. abre a **conversa** no número de WhatsApp conectado e grava a demanda como **nota interna**,
   que a equipe e o agente de IA leem;
3. se veio `data_hora`, confere a agenda e **reserva** o horário com a mesma ferramenta do agente
   (`crm_find_and_book_appointment`), ou devolve 3 sugestões reais;
4. com horário reservado, manda a **confirmação por e-mail** (modelo oSystems, com o horário e como
   remarcar) e por **WhatsApp** (texto curto pelo número conectado);
5. registra tudo na **timeline** do negócio e na nota interna da conversa.

Código: `app/api/v1/webhooks/site/formulario/route.ts`, `lib/osystems/site/formulario.ts`,
`lib/osystems/site/processar.ts`. Testes: `tests/unit/osystems-site-formulario.test.ts` e
`tests/e2e/osystems-site.spec.ts` (fora do CI; o cabeçalho da spec explica como rodar).

## Configuração

| O quê | Onde |
|---|---|
| Fonte do site (a CHAVE) | Configurações › Webhooks › nova fonte de captação (funil e etapa de entrada). A chave é o código da URL da fonte (`/api/v1/webhooks/in/<chave>`). **Sem assinatura** (o site não guarda segredo). Ligue **"reaproveitar card aberto"**: quem reenvia (horário ocupado → escolhe a sugestão) continua no mesmo negócio. |
| Origens permitidas (CORS) | `OSYS_SITE_ORIGENS` no `.env` da instalação, separadas por vírgula. Ex.: `http://localhost:4321,https://www.osystems.com.br` |
| Tipo de atendimento da agenda | `OSYS_SITE_TIPO_DE_AGENDA` (slug; padrão `levantamento-de-informacoes`) |
| Fuso do `data_hora` com instante | `OSYS_SITE_FUSO` (padrão `America/Sao_Paulo`) |
| E-mail | conta Resend da organização (Configurações › E-mail) ou o transporte da instalação (SMTP/Resend). Sem nenhum: `avisos.email = "nao_configurado"`. |
| WhatsApp | o número conectado da organização (WAHA). Sem número: `avisos.whatsapp = "nao_configurado"`. |

A chave fica no HTML do site, então **não é segredo**: identifica a fonte. Quem segura abuso é
CORS, limite de taxa, a armadilha anti-robô e a idempotência.

## Requisição

Cabeçalhos:

| Cabeçalho | Obrigatório | |
|---|---|---|
| `Content-Type: application/json` | sim | |
| `X-Osys-Chave: <chave da fonte>` | sim | 401 se ausente, errada ou fonte desativada |
| `Idempotency-Key: <uuid>` | recomendado | mesma chave + mesmo corpo em 24 h = mesma resposta, sem repetir nada; corpo diferente = 409 |
| `Origin` | o navegador manda | fora de `OSYS_SITE_ORIGENS` = 403 |

Corpo (JSON estrito: campo desconhecido = 422):

| Campo | Tipo | Regra |
|---|---|---|
| `nome` | string | 2 a 120 |
| `empresa` | string | opcional, até 160 |
| `telefone` | string | celular/fixo BR com DDD, qualquer máscara; vira E.164 (`+55DDNNNNNNNNN`) |
| `email` | string | e-mail válido (vira minúsculas) |
| `descricao` | string | 5 a 4000 |
| `data_hora` | string | opcional. `AAAA-MM-DDTHH:mm` = hora local da agenda (o que o `<input type="datetime-local">` manda); ou instante ISO com fuso (`...Z`, `...-03:00`) |
| `consentimento` | `true` | obrigatório (LGPD) |
| `origem` | string | de onde veio (página/campanha), até 200 |
| `utm` | objeto | opcional, `{utm_source: "..."}` |
| `website` | string | ARMADILHA: deixe vazio e escondido. Preenchido = 201 de fachada e nada acontece |

## Resposta

`201` (ou o mesmo corpo num replay idempotente, com `Idempotent-Replayed: true`):

```json
{
  "data": {
    "protocolo": "OSY-20261213-1A2B3C4D",
    "status": "agendado",
    "horario_confirmado": {
      "inicio": "2026-12-16T13:00:00.000Z",
      "fim": "2026-12-16T13:30:00.000Z",
      "quando": "terça-feira 16/12 às 10:00",
      "fuso": "America/Sao_Paulo"
    },
    "sugestoes": [],
    "mensagem": "Agendado para terça-feira 16/12 às 10:00. Enviamos a confirmação por e-mail e WhatsApp.",
    "avisos": { "email": "enviado", "whatsapp": "enviado" }
  }
}
```

`status`:

| status | quando | `horario_confirmado` | `sugestoes` |
|---|---|---|---|
| `recebido` | sem `data_hora` | `null` | `[]` |
| `agendado` | horário livre e reservado | o horário | `[]` |
| `pendente` | horário separado, mas o tipo exige aprovação da equipe; ou o horário pedido não serve e a agenda não tem NENHUMA alternativa nos próximos 14 dias (sem jornada publicada, lotada): o pedido fica registrado e a equipe confirma pela conversa | o horário (ou `null`) | `[]` |
| `horario_indisponivel` | o horário pedido não está livre (ou já passou) e há alternativas | `null` | 1 a 3 horários livres reais (`inicio` serve de `data_hora` no reenvio) |

`avisos.email` / `avisos.whatsapp`: `enviado`, `falhou`, `nao_configurado` ou `nao_aplicavel` (sem horário
reservado não há confirmação).

Erros (`{"error": {"code", "message", "details?"}}`): 400 JSON ou `Idempotency-Key` inválidos · 401 chave ·
403 origem · 409 `idempotency_conflict` / `idempotency_in_progress` · 413 corpo > 32 KB · 422 campos
(`details` por campo) ou captação recusada · 429 limite (10/min por IP, 60/min por chave; `Retry-After: 60`).

## Exemplo `curl`

```bash
curl -i -X POST "http://100.76.26.4:3081/api/v1/webhooks/site/formulario" \
  -H "Content-Type: application/json" \
  -H "X-Osys-Chave: $CHAVE_DA_FONTE" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{
    "nome": "Paulo Teste",
    "empresa": "oSystems",
    "telefone": "(55) 99999-0000",
    "email": "paulo@exemplo.com",
    "descricao": "Quero conhecer o CRM.",
    "data_hora": "2026-12-16T10:00",
    "consentimento": true,
    "origem": "site/contato"
  }'
```

`100.76.26.4:3081` é a porta PÚBLICA de validação pela Tailscale: um repasse com lista fechada que
só deixa passar esta rota e as do chat no site (o resto do CRM responde 404 ali). Publicado, troque
pelo endereço https do CRM (Cloudflare Tunnel, `docker-compose.cloudflared.yml`) e ponha o domínio
do site em `OSYS_SITE_ORIGENS`.
