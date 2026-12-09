// @vitest-environment node
//
// A leitura de PDF escaneado depende de DUAS coisas que só existem de verdade
// fora do dublê, e por isso aqui nada é dublado:
//
// 1. O extrator, no caminho do WORKER (`processo-a-parte`, o único sob o
//    `tsx`), marcar o PDF sem texto como `sem_texto`. Até esta mudança só o
//    caminho `em-processo` marcava — e o worker nunca passa por ele. Com o
//    motivo errado, a leitura por imagem em `derive.ts` nunca era acionada.
//
// 2. As páginas virarem JPEG de verdade num processo filho (pdfjs +
//    @napi-rs/canvas), o mesmo caminho que a produção usa.
//
// `tests/fixtures/sample-escaneado.pdf`: uma página sem camada de texto, só uma
// imagem JPEG (DCTDecode) com "RECIBO 4521 / Total R$ 1.234,56" desenhado —
// a forma de um documento escaneado. 12 KB, gerada para este teste.

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { extractPdfText } from "@/lib/ai/rag/extractors/pdf";
import { pdfComoImagens, PdfNaoRasterizadoError } from "@/lib/messaging/media/pdf-paginas-como-imagem";

const fixture = (nome: string) => readFileSync(join(process.cwd(), "tests/fixtures", nome));
const ehJpeg = (b: Buffer) => b.subarray(0, 3).toString("hex") === "ffd8ff";

describe("PDF escaneado: o extrator do worker diz `sem_texto`", () => {
  it.each(["sample-escaneado.pdf", "sample-sem-texto.pdf"])(
    "%s pelo caminho do worker (processo-a-parte) sai com motivo `sem_texto`",
    async (nome) => {
      const erro = await extractPdfText(fixture(nome), { estrategia: "processo-a-parte" }).catch((e) => e);
      expect(erro?.name).toBe("PdfExtractError");
      expect(erro?.motivo, "sem o motivo a leitura por imagem nunca é acionada no worker").toBe("sem_texto");
    },
    30_000,
  );

  it("o caminho em processo dá o MESMO motivo (controle de paridade)", async () => {
    const erro = await extractPdfText(fixture("sample-escaneado.pdf"), { estrategia: "em-processo" }).catch(
      (e) => e,
    );
    expect(erro?.motivo).toBe("sem_texto");
  }, 30_000);
});

describe("pdfComoImagens", () => {
  it("desenha a página escaneada como JPEG legível, num processo filho", async () => {
    const r = await pdfComoImagens(fixture("sample-escaneado.pdf"));
    expect(r.mime).toBe("image/jpeg");
    expect(r.totalDePaginas).toBe(1);
    expect(r.paginas).toHaveLength(1);
    expect(ehJpeg(r.paginas[0]!), "não saiu JPEG").toBe(true);
    // Uma página em branco em JPEG tem ~poucos KB; com o texto desenhado, mais.
    expect(r.paginas[0]!.length).toBeGreaterThan(5_000);
  }, 30_000);

  it("respeita o teto de páginas e informa o total do PDF", async () => {
    const r = await pdfComoImagens(fixture("sample-multipagina.pdf"), { maxPaginas: 1 });
    expect(r.paginas).toHaveLength(1);
    expect(r.totalDePaginas).toBe(2);
  }, 30_000);

  it("arquivo que não é PDF falha com `PdfNaoRasterizadoError`, sem derrubar quem chamou", async () => {
    await expect(pdfComoImagens(fixture("sample-corrompido.pdf"))).rejects.toBeInstanceOf(
      PdfNaoRasterizadoError,
    );
  }, 30_000);

  it("heap pequeno demais mata o FILHO e vira erro comum (o worker não morre)", async () => {
    await expect(
      pdfComoImagens(fixture("sample-escaneado.pdf"), { heapMb: 4 }),
    ).rejects.toBeInstanceOf(PdfNaoRasterizadoError);
  }, 30_000);
});
