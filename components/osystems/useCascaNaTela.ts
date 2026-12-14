"use client";
import { useSyncExternalStore } from "react";

import { CASCA_DO_APP } from "@/lib/osystems/marcador";

/** `true` enquanto a casca do `/app` (onde o vidro vale) está montada — Fase 66. */
export function useCascaNaTela(): boolean {
  return useSyncExternalStore(CASCA_DO_APP.assinar, CASCA_DO_APP.ativo, CASCA_DO_APP.noServidor);
}
