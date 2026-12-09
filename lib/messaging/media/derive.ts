/**
 * Derivação textual de mídia (Onda 3, camada UNIVERSAL). Puro: as capacidades
 * (transcrição, visão, extração de pdf) são injetadas — o worker as monta com as
 * credenciais BYOK da org. O resultado é texto que qualquer modelo de chat lê.
 */
import { MARCADOR_NAO_LIDA } from "@/lib/messaging/media/derivable";
import type { TranscriptionProvider } from "@/lib/messaging/media/transcription";

const MAX_DERIVED_CHARS = 8000;

export interface DeriveDeps {
  transcriber: TranscriptionProvider;
  /**
   * `instrucao` troca o pedido feito à visão. Ausente = a descrição curta de
   * foto; a página de PDF escaneado pede TRANSCRIÇÃO, não descrição.
   */
  describeImage(buffer: Buffer, mime: string, instrucao?: string): Promise<string>;
  extractPdf(buffer: Buffer): Promise<string>;
  /**
   * PDF sem camada de texto (escaneado): as primeiras páginas como imagem, para
   * a visão ler. Ausente = esse PDF não tem leitura alternativa.
   */
  pdfComoImagens?: (
    buffer: Buffer,
  ) => Promise<{ paginas: Buffer[]; mime: string; totalDePaginas: number }>;
  /** Onda 3.1: derivação de vídeo (ffmpeg → áudio+frames). Ausente = vídeo não derivado. */
  deriveVideo?: (buffer: Buffer, mime: string) => Promise<string>;
}

/**
 * O PDF não tem texto selecionável E a leitura por imagem também não deu.
 *
 * É TERMINAL de propósito: o arquivo não muda entre uma tentativa e outra, e
 * repetir 5 vezes a mesma leitura impossível era o que matava o evento e abria
 * o aviso crítico "Uma tarefa automática parou de tentar" — sem que houvesse
 * nada a consertar no sistema. O worker grava `failed` + o motivo, entrega ao
 * agente o marcador de mídia não lida e devolve `ok` ao dreno.
 */
export class PdfSoImagemNaoLidoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfSoImagemNaoLidoError";
  }
}

/** O começo do derivado: o agente precisa saber que leu por imagem, e que pode haver erro. */
export function cabecalhoDoPdfLidoPorImagem(lidas: number, total: number): string {
  const alcance = lidas < total ? ` (li as ${lidas} primeiras de ${total} páginas)` : "";
  return (
    `[PDF sem texto selecionável — provavelmente escaneado; conteúdo lido por imagem${alcance}, ` +
    `pode haver erro de leitura em números e nomes]`
  );
}

export function instrucaoDaPaginaDoPdf(pagina: number, total: number): string {
  return (
    `Esta é a página ${pagina} de ${total} de um documento PDF escaneado que um cliente enviou. ` +
    `Transcreva em português o texto legível, mantendo exatamente números, datas, valores e nomes. ` +
    `Se houver elementos sem texto relevantes (carimbo, assinatura, foto, tabela), descreva-os em uma frase. ` +
    `Não invente o que não estiver legível: marque como [ilegível].`
  );
}

/**
 * `sem_texto` vem marcado na origem (`PdfExtractError.motivo`, em
 * `lib/ai/rag/extractors/pdf.ts`). Lido pela forma, sem importar a classe:
 * este módulo é puro e o extrator traz `node:child_process` junto.
 */
function ehPdfSemTexto(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { name?: unknown }).name === "PdfExtractError" &&
    (err as { motivo?: unknown }).motivo === "sem_texto"
  );
}

async function derivarPdf(buffer: Buffer, deps: DeriveDeps): Promise<string> {
  try {
    return await deps.extractPdf(buffer);
  } catch (err) {
    // Só o PDF SEM TEXTO desce para a imagem. Arquivo corrompido, binário
    // faltando, tempo esgotado: o erro sobe como antes e o dreno decide.
    if (!ehPdfSemTexto(err)) throw err;
  }
  return lerPdfPorImagem(buffer, deps);
}

async function lerPdfPorImagem(buffer: Buffer, deps: DeriveDeps): Promise<string> {
  if (!deps.pdfComoImagens) {
    throw new PdfSoImagemNaoLidoError(
      "o PDF não tem texto selecionável (é escaneado ou só imagem) e esta instalação não tem como lê-lo como imagem",
    );
  }
  let desenho: Awaited<ReturnType<NonNullable<DeriveDeps["pdfComoImagens"]>>>;
  try {
    desenho = await deps.pdfComoImagens(buffer);
  } catch (err) {
    const detalhe = err instanceof Error ? err.message : String(err);
    throw new PdfSoImagemNaoLidoError(
      `o PDF não tem texto selecionável (é escaneado ou só imagem) e não consegui transformar as páginas em imagem: ${detalhe}`,
    );
  }

  const partes: string[] = [];
  for (const [i, pagina] of desenho.paginas.entries()) {
    const n = i + 1;
    const lido = (
      await deps.describeImage(pagina, desenho.mime, instrucaoDaPaginaDoPdf(n, desenho.totalDePaginas))
    ).trim();
    // A visão RECUSOU (modelo sem visão, teto de gasto, provedor ausente): ela
    // mesma já abriu o aviso na Central e devolveu o marcador. Repassar o
    // marcador sozinho é o que faz o agente dizer "não consegui abrir" em vez
    // de inventar — e não chamar a visão de novo para as páginas seguintes.
    if (lido === MARCADOR_NAO_LIDA) return MARCADOR_NAO_LIDA;
    if (lido) partes.push(desenho.paginas.length > 1 ? `Página ${n}: ${lido}` : lido);
  }
  if (partes.length === 0) {
    throw new PdfSoImagemNaoLidoError(
      "o PDF não tem texto selecionável (é escaneado ou só imagem) e a leitura das páginas como imagem voltou vazia",
    );
  }
  return [cabecalhoDoPdfLidoPorImagem(desenho.paginas.length, desenho.totalDePaginas), ...partes].join("\n");
}

export async function deriveMediaText(
  kind: string,
  buffer: Buffer,
  mime: string,
  deps: DeriveDeps,
): Promise<string> {
  const base = mime.split(";")[0]!.trim().toLowerCase();
  let text = "";
  if (kind === "audio") {
    text = await deps.transcriber.transcribe(buffer, mime);
  } else if (kind === "document" && base === "application/pdf") {
    text = await derivarPdf(buffer, deps);
  } else if (kind === "image") {
    text = await deps.describeImage(buffer, mime);
  } else if (kind === "video" && deps.deriveVideo) {
    text = await deps.deriveVideo(buffer, mime);
  }
  // sticker/document-não-pdf (e vídeo sem deriveVideo): sem derivado.
  return (text ?? "").slice(0, MAX_DERIVED_CHARS);
}
