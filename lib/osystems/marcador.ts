/**
 * oSystems — "esta peça está na tela?", como store de módulo (Fase 66).
 *
 * O mesmo desenho de `inbox-na-tela.ts`, reaproveitável: quem monta marca e
 * devolve a função que desmarca (uso em `useEffect`); quem lê assina com
 * `useSyncExternalStore`. Sem `next/navigation`: os testes da casca mockam esse
 * módulo, e a resposta é a da peça montada, não a da rota.
 */
export interface Marcador {
  marcar: () => () => void;
  ativo: () => boolean;
  assinar: (ouvir: () => void) => () => void;
  noServidor: () => boolean;
}

export function criarMarcador(): Marcador {
  let montadas = 0;
  const ouvintes = new Set<() => void>();
  const avisar = () => {
    for (const ouvir of ouvintes) ouvir();
  };
  return {
    marcar() {
      montadas += 1;
      avisar();
      let desfeito = false;
      return () => {
        if (desfeito) return;
        desfeito = true;
        montadas = Math.max(0, montadas - 1);
        avisar();
      };
    },
    ativo: () => montadas > 0,
    assinar(ouvir) {
      ouvintes.add(ouvir);
      return () => {
        ouvintes.delete(ouvir);
      };
    },
    noServidor: () => false,
  };
}

/** A casca do `/app` (onde o vidro vale) está montada — publicado por `useVidroDoApp`. */
export const CASCA_DO_APP = criarMarcador();
