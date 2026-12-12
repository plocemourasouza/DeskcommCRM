/**
 * oSystems — "a Inbox está na tela?", como store de módulo.
 *
 * Quem publica é `useVidroDaInbox` (montado só pela Inbox); quem lê é o botão do
 * topo e a Command Palette, com `useSyncExternalStore`. Assim os componentes do
 * oSystems NÃO dependem de `next/navigation` (os testes da casca mockam esse
 * módulo sem `usePathname`), e a resposta é a mesma do vidro: o botão aparece
 * exatamente quando a tela que ele pinta está montada.
 */
let montadas = 0;
const ouvintes = new Set<() => void>();

function avisar(): void {
  for (const ouvir of ouvintes) ouvir();
}

/** Marca a Inbox como montada; devolve a função que desmarca (uso em `useEffect`). */
export function marcarInboxNaTela(): () => void {
  montadas += 1;
  avisar();
  let desfeito = false;
  return () => {
    if (desfeito) return;
    desfeito = true;
    montadas = Math.max(0, montadas - 1);
    avisar();
  };
}

export function inboxNaTela(): boolean {
  return montadas > 0;
}

export function assinarInboxNaTela(ouvir: () => void): () => void {
  ouvintes.add(ouvir);
  return () => {
    ouvintes.delete(ouvir);
  };
}

/** Servidor: a Inbox nunca "está na tela" antes da hidratação. */
export function inboxNaTelaNoServidor(): boolean {
  return false;
}
