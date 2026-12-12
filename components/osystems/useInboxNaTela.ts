"use client";
import { useSyncExternalStore } from "react";

import { assinarInboxNaTela, inboxNaTela, inboxNaTelaNoServidor } from "@/lib/osystems/inbox-na-tela";

/** A Inbox está montada agora? (publicado por `useVidroDaInbox`). */
export function useInboxNaTela(): boolean {
  return useSyncExternalStore(assinarInboxNaTela, inboxNaTela, inboxNaTelaNoServidor);
}
