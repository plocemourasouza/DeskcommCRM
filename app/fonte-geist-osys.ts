/**
 * oSystems — a fonte Geist do layout (instrução §1). Arquivo PRÓPRIO do fork.
 *
 * Mora em `app/` e o arquivo em `app/fonts/` (SIL OFL 1.1 — `app/fonts/OFL-Geist.txt`)
 * pela mesma regra das fontes da marca (`app/fontes-da-marca.ts`): toda chamada de
 * `localFont` aponta para `app/fonts/` e tem a licença ao lado
 * (`tests/unit/fontes-da-marca-carregamento.test.ts`). O build não depende de rede.
 *
 * `preload: false` DE PROPÓSITO: declarar a família só cria o `@font-face`; o
 * navegador baixa o arquivo apenas quando algum texto a usa — e quem a usa é
 * `app/osystems/osystems.css`, só com o vidro ligado. Com preload, toda página
 * baixaria a Geist (o e2e `marca-aparencia` (8) mede que só a fonte escolhida é baixada).
 */
import localFont from "next/font/local";

const geist = localFont({
  src: "./fonts/geist-variable.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
  preload: false,
});

export const GEIST_DO_OSYS: string = geist.variable;
