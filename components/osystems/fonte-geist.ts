/**
 * oSystems — a fonte Geist do layout (instrução §1), servida pelo pacote `geist`
 * (arquivos locais via `next/font/local`: o build não depende de rede, como as
 * fontes da marca em `app/fontes-da-marca.ts`). Só declara a variável
 * `--font-geist-sans`; quem a usa é `app/osystems/osystems.css`, e só com o vidro
 * ligado — o resto do produto segue com a fonte da marca.
 */
import { GeistSans } from "geist/font/sans";

export const GEIST_DO_OSYS: string = GeistSans.variable;
