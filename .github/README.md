# oSystems CRM

**oSystems CRM** é a distribuição da oSystems do [DeskcommCRM](https://github.com/melgarafael/DeskcommCRM)
(CRM omnichannel self-host: Inbox WhatsApp/Instagram, funis, agenda, agentes de IA). Este repositório é
um FORK que acompanha o projeto original todo dia, sem perder o que é nosso.

> Este arquivo (`.github/README.md`) é o que o GitHub mostra na página do fork. O `README.md` da raiz
> continua o do projeto original — assim o merge diário não conflita.

## O que o oSystems acrescenta
- **Layout Obsidian Glassmorphism** na Inbox e no painel de CRM: janela de vidro fosco sobre fundo
  ambiente (Quente, Escuro ou Aurora; "Padrão" = o visual de sempre, que é o inicial — cada atendente liga
  no botão "Fundo ambiente" do topo da Inbox ou no Ctrl/Cmd+K), cross-fade ao trocar de conversa, Nota interna em areia,
  Command Palette (Ctrl/Cmd+K) com fundo, painel do contato, sugestão de resposta e saltar para conversa.
  Código em `app/osystems/`, `components/osystems/`, `lib/osystems/`; regras em `.agent/rules/osystems-ui.md`.
- **Marca e aparência**: cores do tema editáveis com trava de contraste, densidade, fonte, cantos,
  barra lateral escura, neutros, logo SVG.
- **Inbox**: vários anexos de uma vez (resposta e nota), feedback de envio, PDF escaneado lido como imagem.
- **Agente**: trava contra afirmar ação que a ferramenta não fez, "digitando" na espera, agenda com
  e-mail do cliente no convite, e outros ajustes de atendimento.

## Ramos
| Ramo | Papel |
|---|---|
| `osystems/main` (padrão) | o produto oSystems = upstream + nossos commits |
| `main` | espelho fiel do `main` do upstream (só fast-forward) |
| `sync/upstream-AAAAMMDD` | merge diário do upstream, vira PR para `osystems/main` |

Detalhes: `docs/osystems/ramos.md`. Sincronização automática: `.github/workflows/osystems-sync.yml`.

## Nome do produto
O nome que o usuário vê ("oSystems CRM") vem da **marca da instalação** (Configurações › Marca ou
`APP_NAME` no `.env`), o caminho suportado pelo projeto original — identificadores internos (pacote,
containers, banco, rotas) continuam `deskcomm*` de propósito, para a instalação e o merge não quebrarem.

Licença: a do projeto original (MIT, ver `LICENSE`).
