/**
 * As primeiras páginas de um PDF como IMAGEM, para a visão ler o que o
 * extrator de texto não alcança: o PDF escaneado (foto de documento, recibo,
 * comprovante, laudo) não tem camada de texto, e o pdfjs devolve vazio.
 *
 * Medido na instalação local em 09/12: quatro PDFs assim no mesmo minuto, cada
 * um com 5 tentativas, `event_dead` crítico na Central e o agente sem saber o
 * que o cliente mandou — 10 casos iguais desde 20/10. O extrator estava certo
 * (não HÁ texto); o que faltava era outra forma de ler.
 *
 * ─── POR QUE UM PROCESSO FILHO ─────────────────────────────────────────────
 *
 * A mesma razão de `lib/ai/rag/extractors/pdf.ts` (leia o cabeçalho de lá): o
 * worker roda sob o `tsx`, e importar o pdfjs em processo custa centenas de MB
 * de heap num contêiner de 512 MB — já derrubou o worker 313 vezes numa VPS.
 * Renderizar página pesa mais que extrair texto, então aqui o filho é a ÚNICA
 * estratégia, também nos testes: o teste mede o caminho que a produção usa.
 *
 * O desenho usa o `@napi-rs/canvas` que o próprio pdfjs 6 já exige em Node
 * (optionalDependency dele, presente na imagem do worker — ver a mensagem de
 * DOMMatrix em `pdf.ts`). Nenhum binário novo (tesseract, poppler) entra na
 * imagem: quem LÊ a página é a visão que a organização já configurou.
 */

import { spawn } from "node:child_process";

import { urlDoPdfjs } from "@/lib/ai/rag/extractors/pdf";

export interface PaginasComoImagem {
  /** Uma imagem JPEG por página renderizada, na ordem. */
  paginas: Buffer[];
  mime: "image/jpeg";
  /** Quantas páginas o PDF tem — pode ser mais que `paginas.length`. */
  totalDePaginas: number;
}

export interface OpcoesDeRasterizacao {
  /** Teto de páginas renderizadas. Cada página é uma chamada paga de visão. */
  maxPaginas?: number;
  /** Largura alvo, em pixels, de cada página — legível para a visão sem pesar. */
  larguraPx?: number;
  heapMb?: number;
  timeoutMs?: number;
}

/**
 * 3 páginas: o derivado inteiro é cortado em 8.000 caracteres
 * (`lib/messaging/media/derive.ts`), e um recibo, um comprovante ou um laudo
 * cabem nisso. Um PDF de 40 páginas escaneadas não vira 40 chamadas de visão.
 */
export const MAX_PAGINAS_PADRAO = 3;
const LARGURA_PADRAO_PX = 1600;
/** Renderizar pesa mais que extrair texto (160 MB lá); ainda cabe nos 512 MB. */
const HEAP_DO_FILHO_MB = 256;
const TEMPO_MAXIMO_MS = 60_000;

export class PdfNaoRasterizadoError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "PdfNaoRasterizadoError";
  }
}

/**
 * O que o filho executa (JS puro: o filho é `node` sem `tsx`).
 *
 * Protocolo igual ao do extrator: PDF inteiro pela entrada padrão; UMA linha
 * JSON pela saída padrão, `{ ok: true, total, paginas: [base64…] }` ou
 * `{ ok: false, erro }`. Os avisos do pdfjs vão para o stderr.
 *
 * O fundo é pintado de branco antes do render: página escaneada com fundo
 * transparente vira preto no JPEG, e a visão não lê texto preto em fundo preto.
 */
const SCRIPT_DO_FILHO = `
import { readFileSync } from "node:fs";
const responder = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
try {
  const [url, maxTexto, larguraTexto] = process.argv.slice(1);
  const pdfjs = await import(url);
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(readFileSync(0)) });
  const doc = await tarefa.promise;
  const total = doc.numPages;
  const quantas = Math.min(total, Math.max(1, Number(maxTexto) || 1));
  const paginas = [];
  for (let n = 1; n <= quantas; n++) {
    const pagina = await doc.getPage(n);
    const natural = pagina.getViewport({ scale: 1 });
    // Largura alvo, com a altura limitada ao dobro dela: uma página "pôster"
    // não vira um canvas de dezenas de milhares de pixels dentro do heap.
    const alvo = Number(larguraTexto) || 1600;
    const escala = Math.min(3, alvo / natural.width, (2 * alvo) / natural.height);
    const viewport = pagina.getViewport({ scale: escala });
    const largura = Math.ceil(viewport.width);
    const altura = Math.ceil(viewport.height);
    const { canvas, context } = doc.canvasFactory.create(largura, altura);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, largura, altura);
    await pagina.render({ canvasContext: context, canvas, viewport }).promise;
    paginas.push(canvas.toBuffer("image/jpeg", 85).toString("base64"));
    doc.canvasFactory.destroy({ canvas, context });
    pagina.cleanup();
  }
  await tarefa.destroy();
  responder({ ok: true, total, paginas });
} catch (e) {
  responder({ ok: false, erro: String((e && e.message) || e) });
}
`;

interface RespostaDoFilho {
  ok: boolean;
  total?: number;
  paginas?: string[];
  erro?: string;
}

/**
 * Renderiza as primeiras páginas do PDF como JPEG, num processo filho.
 * Lança `PdfNaoRasterizadoError` quando não dá — arquivo ilegível, binário do
 * canvas ausente, heap ou tempo estourados. Nunca devolve lista vazia.
 */
export async function pdfComoImagens(
  buffer: Buffer,
  opcoes: OpcoesDeRasterizacao = {},
): Promise<PaginasComoImagem> {
  const maxPaginas = opcoes.maxPaginas ?? MAX_PAGINAS_PADRAO;
  const larguraPx = opcoes.larguraPx ?? LARGURA_PADRAO_PX;
  const heapMb = opcoes.heapMb ?? HEAP_DO_FILHO_MB;
  const timeoutMs = opcoes.timeoutMs ?? TEMPO_MAXIMO_MS;

  let url: string;
  try {
    url = urlDoPdfjs();
  } catch (err) {
    throw new PdfNaoRasterizadoError(
      `não encontrei o leitor de PDF nesta instalação: ${err instanceof Error ? err.message : String(err)}`,
      err,
    );
  }

  // NODE_OPTIONS fora do filho: é por ali que um `--import tsx` voltaria.
  const env = { ...process.env };
  delete env.NODE_OPTIONS;

  const saida = await new Promise<{ codigo: number | null; sinal: NodeJS.Signals | null; stdout: string; stderr: string }>(
    (resolve, reject) => {
      const filho = spawn(
        process.execPath,
        [
          `--max-old-space-size=${heapMb}`,
          "--input-type=module",
          "--eval",
          SCRIPT_DO_FILHO,
          url,
          String(maxPaginas),
          String(larguraPx),
        ],
        { env, stdio: ["pipe", "pipe", "pipe"] },
      );
      let stdout = "";
      let stderr = "";
      let expirou = false;
      const relogio = setTimeout(() => {
        expirou = true;
        filho.kill("SIGKILL");
      }, timeoutMs);
      filho.stdout.on("data", (c: Buffer) => {
        stdout += c.toString("utf8");
      });
      filho.stderr.on("data", (c: Buffer) => {
        stderr += c.toString("utf8");
      });
      filho.on("error", (err) => {
        clearTimeout(relogio);
        reject(new PdfNaoRasterizadoError(`não consegui abrir o processo que desenha as páginas: ${err.message}`, err));
      });
      filho.on("close", (codigo, sinal) => {
        clearTimeout(relogio);
        if (expirou) {
          reject(new PdfNaoRasterizadoError(`desenhar as páginas do PDF excedeu ${timeoutMs} ms e foi interrompido`));
          return;
        }
        resolve({ codigo, sinal, stdout, stderr });
      });
      filho.stdin.on("error", () => {});
      filho.stdin.end(buffer);
    },
  );

  const linha = saida.stdout.trim().split("\n").pop() ?? "";
  let resposta: RespostaDoFilho | null = null;
  try {
    resposta = linha ? (JSON.parse(linha) as RespostaDoFilho) : null;
  } catch {
    resposta = null;
  }
  if (!resposta) {
    const causa = saida.stderr.trim().split("\n").filter(Boolean).slice(-3).join(" | ");
    const como = saida.sinal ? `sinal ${saida.sinal}` : `código ${saida.codigo}`;
    throw new PdfNaoRasterizadoError(
      `o processo que desenha as páginas terminou sem responder (${como}, teto de heap ${heapMb} MB)` +
        (causa ? `: ${causa}` : ""),
    );
  }
  if (!resposta.ok) {
    throw new PdfNaoRasterizadoError(`não consegui desenhar as páginas do PDF: ${resposta.erro ?? "erro desconhecido"}`);
  }
  const paginas = (resposta.paginas ?? []).map((b64) => Buffer.from(b64, "base64"));
  if (paginas.length === 0) {
    throw new PdfNaoRasterizadoError("o PDF não tem nenhuma página para desenhar");
  }
  return { paginas, mime: "image/jpeg", totalDePaginas: resposta.total ?? paginas.length };
}
