// PDF escaneado (sem camada de texto) lido por IMAGEM, em `deriveMediaText`.
//
// Medido na instalação local em 09/12/2026: o extrator devolvia "sem texto",
// o worker tratava isso como erro comum, tentava 5 vezes e o evento morria —
// aviso crítico `event_dead` + `midia_nao_lida`, 10 vezes desde 20/10. Estes
// casos travam o desenho novo:
//   - só o `sem_texto` desce para a imagem; falha de verdade sobe como antes;
//   - a visão recebe a instrução de TRANSCREVER a página, não de descrever foto;
//   - recusa da visão (marcador) é repassada sem insistir nas outras páginas;
//   - sem leitura possível, o erro é o TERMINAL (`PdfSoImagemNaoLidoError`).

import { describe, expect, it, vi } from "vitest";

import { PdfExtractError } from "@/lib/ai/rag/extractors/pdf";
import {
  deriveMediaText,
  PdfSoImagemNaoLidoError,
  type DeriveDeps,
} from "@/lib/messaging/media/derive";
import { MARCADOR_NAO_LIDA } from "@/lib/messaging/media/derivable";

const PDF = Buffer.from("%PDF-1.4");
const semTexto = () =>
  new PdfExtractError("pdfjs-dist extracted no text (possibly image-only PDF)", undefined, "sem_texto");

function deps(over: Partial<DeriveDeps> = {}): DeriveDeps {
  return {
    transcriber: { transcribe: vi.fn(async () => "") },
    describeImage: vi.fn(async () => "RECIBO 4521 — Total R$ 1.234,56"),
    extractPdf: vi.fn(async () => {
      throw semTexto();
    }),
    pdfComoImagens: vi.fn(async () => ({
      paginas: [Buffer.from("p1")],
      mime: "image/jpeg",
      totalDePaginas: 1,
    })),
    ...over,
  };
}

describe("PDF sem texto selecionável → leitura por imagem", () => {
  it("lê a página pela visão, pedindo transcrição, e avisa ao agente que foi por imagem", async () => {
    const d = deps();
    const texto = await deriveMediaText("document", PDF, "application/pdf", d);

    expect(d.pdfComoImagens).toHaveBeenCalledWith(PDF);
    expect(d.describeImage).toHaveBeenCalledTimes(1);
    const [buf, mime, instrucao] = vi.mocked(d.describeImage).mock.calls[0]!;
    expect(buf.toString()).toBe("p1");
    expect(mime).toBe("image/jpeg");
    expect(instrucao, "a página tem de ir com a instrução de transcrever").toMatch(/Transcreva/);
    expect(instrucao).toMatch(/página 1 de 1/);

    expect(texto).toContain("conteúdo lido por imagem");
    expect(texto).toContain("RECIBO 4521 — Total R$ 1.234,56");
  });

  it("várias páginas: cada uma rotulada, e o cabeçalho diz quantas de quantas foram lidas", async () => {
    const d = deps({
      pdfComoImagens: vi.fn(async () => ({
        paginas: [Buffer.from("p1"), Buffer.from("p2")],
        mime: "image/jpeg",
        totalDePaginas: 7,
      })),
      describeImage: vi
        .fn()
        .mockResolvedValueOnce("texto da primeira")
        .mockResolvedValueOnce("texto da segunda"),
    });
    const texto = await deriveMediaText("document", PDF, "application/pdf", d);
    expect(texto).toContain("li as 2 primeiras de 7 páginas");
    expect(texto).toContain("Página 1: texto da primeira");
    expect(texto).toContain("Página 2: texto da segunda");
  });

  it("a visão recusou (marcador): repassa o marcador e não insiste nas outras páginas", async () => {
    const d = deps({
      pdfComoImagens: vi.fn(async () => ({
        paginas: [Buffer.from("p1"), Buffer.from("p2"), Buffer.from("p3")],
        mime: "image/jpeg",
        totalDePaginas: 3,
      })),
      describeImage: vi.fn(async () => MARCADOR_NAO_LIDA),
    });
    expect(await deriveMediaText("document", PDF, "application/pdf", d)).toBe(MARCADOR_NAO_LIDA);
    expect(d.describeImage).toHaveBeenCalledTimes(1);
  });

  it("sem como desenhar as páginas → erro TERMINAL, com o motivo legível", async () => {
    const d = deps({ pdfComoImagens: undefined });
    const erro = await deriveMediaText("document", PDF, "application/pdf", d).catch((e) => e);
    expect(erro).toBeInstanceOf(PdfSoImagemNaoLidoError);
    expect(erro.name).toBe("PdfSoImagemNaoLidoError");
    expect(erro.message).toMatch(/escaneado/);
  });

  it("o desenho das páginas falhou → erro TERMINAL com o detalhe da falha", async () => {
    const d = deps({
      pdfComoImagens: vi.fn(async () => {
        throw new Error("falta o binário @napi-rs/canvas");
      }),
    });
    const erro = await deriveMediaText("document", PDF, "application/pdf", d).catch((e) => e);
    expect(erro).toBeInstanceOf(PdfSoImagemNaoLidoError);
    expect(erro.message).toContain("@napi-rs/canvas");
    expect(d.describeImage).not.toHaveBeenCalled();
  });

  it("a visão leu e voltou vazia em todas as páginas → erro TERMINAL", async () => {
    const d = deps({ describeImage: vi.fn(async () => "   ") });
    await expect(deriveMediaText("document", PDF, "application/pdf", d)).rejects.toBeInstanceOf(
      PdfSoImagemNaoLidoError,
    );
  });

  it("falha que NÃO é 'sem texto' (arquivo corrompido) sobe como antes, sem ir para a imagem (controle)", async () => {
    const corrompido = new PdfExtractError("pdfjs-dist failed to extract text from the PDF");
    const d = deps({
      extractPdf: vi.fn(async () => {
        throw corrompido;
      }),
    });
    await expect(deriveMediaText("document", PDF, "application/pdf", d)).rejects.toBe(corrompido);
    expect(d.pdfComoImagens).not.toHaveBeenCalled();
    expect(d.describeImage).not.toHaveBeenCalled();
  });

  it("PDF COM texto continua lido pelo extrator, sem chamar a visão (controle)", async () => {
    const d = deps({ extractPdf: vi.fn(async () => "texto selecionável") });
    expect(await deriveMediaText("document", PDF, "application/pdf", d)).toBe("texto selecionável");
    expect(d.pdfComoImagens).not.toHaveBeenCalled();
    expect(d.describeImage).not.toHaveBeenCalled();
  });
});
