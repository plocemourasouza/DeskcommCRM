/**
 * oSystems — as pílulas de sugestão FIXAS das tags da conversa (Fase 66).
 *
 * A instrução §3.5 (Card 3) desenha oito sugestões rápidas sempre à mão. Elas
 * entram AO LADO das sugestões do produto (as etiquetas que a organização mais
 * usa), nunca no lugar: sem repetir o que o produto já sugere nem o que a
 * conversa já tem, e filtrando pelo que se digita (a mesma chave larga do
 * produto — sem caixa, sem acento). O clique passa pelo MESMO caminho da
 * sugestão do produto (`etiquetaParaGravar` reaproveita a grafia existente).
 */
import { chaveDeComparacaoDeEtiqueta } from "@/lib/contacts/etiquetas";

export const ETIQUETAS_FIXAS = [
  "devolução",
  "dúvida",
  "elogio",
  "orçamento",
  "pós-venda",
  "reclamação",
  "troca",
  "urgente",
] as const;

export function etiquetasFixasParaMostrar(args: {
  selecionadas: readonly string[];
  jaSugeridas: readonly string[];
  digitado: string;
  fixas?: readonly string[];
}): string[] {
  const fora = new Set([...args.selecionadas, ...args.jaSugeridas].map(chaveDeComparacaoDeEtiqueta));
  const k = chaveDeComparacaoDeEtiqueta(args.digitado);
  return (args.fixas ?? ETIQUETAS_FIXAS).filter((tag) => {
    const ck = chaveDeComparacaoDeEtiqueta(tag);
    if (fora.has(ck)) return false;
    return k === "" ? true : ck.includes(k);
  });
}
