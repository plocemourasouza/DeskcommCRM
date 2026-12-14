/**
 * oSystems — o TOM do cartão do contato no painel de CRM (Fase 66).
 *
 * Com o vidro ligado, o cartão do contato é o único ponto CLARO da tela
 * (instrução §3.5) — "com opção de alternar para escuro". A escolha é por
 * navegador (como o fundo ambiente) e entra no `<html>` como
 * `data-osys-cartao="escuro"`; o CSS do cartão claro respeita o atributo.
 */
export const TONS_DO_CARTAO = ["claro", "escuro"] as const;
export type TomDoCartao = (typeof TONS_DO_CARTAO)[number];

export const TOM_DO_CARTAO_PADRAO: TomDoCartao = "claro";
export const CHAVE_DO_CARTAO = "osys:cartao";
export const ATRIBUTO_DO_CARTAO = "data-osys-cartao";

export function ehTomDoCartao(valor: unknown): valor is TomDoCartao {
  return typeof valor === "string" && (TONS_DO_CARTAO as readonly string[]).includes(valor);
}

export function lerTomDoCartao(armazenamento: Pick<Storage, "getItem"> | null): TomDoCartao {
  try {
    const valor = armazenamento?.getItem(CHAVE_DO_CARTAO);
    return ehTomDoCartao(valor) ? valor : TOM_DO_CARTAO_PADRAO;
  } catch {
    return TOM_DO_CARTAO_PADRAO;
  }
}

/** Escreve o tom no documento: só o escuro marca (o claro é o desenho de sempre). */
export function aplicarTomDoCartao(raiz: HTMLElement, tom: TomDoCartao): void {
  if (tom === "escuro") raiz.setAttribute(ATRIBUTO_DO_CARTAO, "escuro");
  else raiz.removeAttribute(ATRIBUTO_DO_CARTAO);
}
