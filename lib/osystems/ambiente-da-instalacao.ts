/**
 * oSystems — o fundo padrão da INSTALAÇÃO, lido no SERVIDOR (Fase 66).
 *
 * `OSYS_AMBIENTE_PADRAO` = `padrao` | `quente` | `escuro` | `aurora`. Lido em
 * runtime (o layout raiz já é dinâmico: `await headers()`), então a imagem
 * pré-construída obedece ao `.env` de cada instalação sem rebuild. Sem a
 * variável (ou com valor estranho) vale o de fábrica: o vidro `quente`.
 */
import { padraoDaInstalacao, type Ambiente } from "./ambiente";

export function ambientePadraoDaInstalacao(valor = process.env.OSYS_AMBIENTE_PADRAO): Ambiente {
  return padraoDaInstalacao(valor);
}
