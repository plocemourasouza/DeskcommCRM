"use client";
import { useCallback, useRef } from "react";
import { useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { participanteDoJid } from "@/lib/grupos/mencao-no-envio";
import { CHAVE_DAS_MENCOES } from "@/lib/messaging/mencoes-de-grupo";
import { CHAVE_DO_RITMO_DE_CONVERSAS_NOVAS } from "@/hooks/inbox/useRitmoDeConversasNovas";
import { randomId } from "@/lib/random-id";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { uploadMedia } from "@/hooks/inbox/useUploadMedia";
import {
  envioDaBolhaLocal,
  esquecerBolhaLocal,
  registrarBolhaLocal,
  type PaginaDeMensagens,
} from "@/hooks/inbox/bolhasLocais";
import type { Message } from "@/lib/types/messaging";
import { TETO_DE_MIDIA_MS } from "@/lib/waha/teto-de-midia";

interface SendArgs {
  conversation_id: string;
  body?: string;
  media_url?: string;
  media_mime?: string;
  media_storage_path?: string;
  /**
   * O nome ORIGINAL do anexo (#4457). Sem ele o servidor só conhece o basename
   * aleatório do bucket, e é esse nome que o cliente veria no WhatsApp.
   */
  media_filename?: string;
  media_size_bytes?: number;
  type?: string;
  /**
   * Definição aprovada — o caminho de volta quando a janela de 24h fechou. A
   * rota já aceitava estes campos; só o front nunca os mandava, então não havia
   * como disparar um modelo pelo inbox.
   */
  template_name?: string;
  template_language?: string;
  template_values?: Record<string, string>;
  /** A mensagem citada — id da NOSSA linha; o handler traduz para o do canal. */
  reply_to_message_id?: string;
  /** Quem a mensagem menciona num grupo (#5879): o JID de cada participante. */
  mentions?: string[];
  metadata?: Record<string, unknown>;
  /**
   * Mídia ainda LOCAL: o hook sobe o arquivo e só então manda a mensagem. A
   * bolha aparece na hora, com a prévia do próprio arquivo, e o arquivo fica
   * guardado em memória para o "Tentar de novo" se algo falhar.
   */
  file?: File | Blob;
  filename?: string;
  /** Gravação do composer: o upload pede ao servidor a conversão para opus. */
  notaDeVoz?: boolean;
}

function tipoPelaMime(mime: string): string {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "document";
}

function soltarPrevia(url: string | null | undefined) {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
}

/**
 * Sobe o arquivo LOCAL (se houver) e monta o corpo do POST de sempre. O nome
 * ORIGINAL do anexo (#4457) vem da resposta do upload.
 */
async function corpoDoEnvio(input: SendArgs): Promise<Omit<SendArgs, "file" | "filename" | "notaDeVoz">> {
  const { file, filename, notaDeVoz, ...corpo } = input;
  if (!file) return corpo;
  const uploaded = await uploadMedia({ conversationId: input.conversation_id, file, filename, notaDeVoz });
  return {
    ...corpo,
    type: uploaded.kind,
    media_storage_path: uploaded.storage_path,
    media_filename: uploaded.media_filename ?? undefined,
    media_mime: uploaded.media_mime,
    media_size_bytes: uploaded.media_size_bytes,
  };
}

/**
 * A LEVA NÃO SE EMBARALHA AO ASSENTAR. O fio ordena por `sent_at`
 * (`mergeThreadItems`), e a mensagem real chega com o relógio do SERVIDOR — depois
 * do instante em que as bolhas seguintes da leva nasceram. Sem isto, o 1º arquivo
 * enviado pulava para depois do 2º ainda pendente. As bolhas ainda PENDENTES que
 * ficariam antes da real passam a valer logo depois dela, na ordem em que estão.
 */
function depoisDaReal(pages: PaginaDeMensagens[], real: Message): PaginaDeMensagens[] {
  const base = Date.parse(real.sent_at);
  if (Number.isNaN(base)) return pages;
  let passo = 0;
  return pages.map((page) => ({
    ...page,
    data: page.data.map((m) => {
      const pendente = m.metadata?._optimistic === true && m.status === "queued";
      if (!pendente || Date.parse(m.sent_at) > base) return m;
      passo += 1;
      return { ...m, sent_at: new Date(base + passo).toISOString() };
    }),
  }));
}

/** O motivo da bolha que nem chegou a sair: a anterior da MESMA leva falhou. */
const MOTIVO_DA_FILA_INTERROMPIDA = "Não saiu porque o arquivo anterior falhou.";

interface BolhaCriada {
  tempId: string;
  previa: string | null;
}

/**
 * O mesmo envio (mesma conversa, mesmo conteúdo) tem a mesma identidade. O
 * arquivo LOCAL entra pelo nome, tamanho, tipo e data: um `File` vira `{}` no
 * JSON, e dois anexos diferentes sem legenda teriam a mesma identidade.
 */
const identidadeDoEnvio = (input: SendArgs) => {
  const { file, ...resto } = input;
  if (!file) return JSON.stringify(resto);
  const arquivo = file instanceof File
    ? [file.name, file.size, file.type, file.lastModified]
    : ["", file.size, file.type, 0];
  return JSON.stringify({ ...resto, arquivo });
};

/**
 * Por quanto tempo o mesmo texto depois de um erro ainda é "tentar de novo".
 * Mais tarde que isto, "ok" ou "Bom dia!" é uma mensagem nova — e o recibo do
 * servidor vale 24h, então reaproveitar a chave calaria a mensagem nova.
 */
const REAPROVEITA_CHAVE_MS = 2 * 60 * 1000;

/**
 * Quanto o navegador espera um envio COM MÍDIA — acima do teto do servidor.
 *
 * O servidor espera o WAHA até `TETO_DE_MIDIA_MS` (vídeo de dezenas de MB, com
 * `convert`). Com o prazo padrão de escrita do `apiClient` (30s), a tela
 * desistia antes: um vídeo de ~40 MB saía, a bolha mostrava ✓, e o diálogo
 * "Enviar anexo" voltava com "Enviar" ativo. Clicar de novo subia o arquivo
 * outra vez (caminho novo no Storage, logo chave de idempotência nova) e o
 * cliente recebia o vídeo DUAS vezes — medido na prova de tela do #4422.
 *
 * Esperando mais que o servidor, a resposta (enviada ou falhou) sempre chega,
 * e o diálogo fica em "enviando" até lá. Os 30s de folga cobrem o que a rota faz
 * antes do envio ao WAHA (resolver o chat, até `TETO_PADRAO_MS`, e o banco).
 */
export const PRAZO_DO_ENVIO_DE_MIDIA_MS = TETO_DE_MIDIA_MS + 30_000;

export function useSendMessage() {
  const qc = useQueryClient();
  /**
   * A chave de idempotência de cada envio que FALHOU há pouco.
   *
   * Depois de um erro de rede o texto volta ao campo; se a pessoa toca Enviar
   * de novo com o mesmo texto, a chave é a mesma e o servidor devolve o recibo
   * do primeiro envio em vez de mandar duas vezes (o primeiro pode ter saído).
   * Texto editado é outra mensagem e ganha outra chave. Só em memória: nada do
   * atendimento fica guardado no aparelho.
   */
  const chaves = useRef(new Map<string, { chave: string; falhouEm: number }>());

  /**
   * Sobe o arquivo LOCAL (se houver) e manda a mensagem, com a chave de
   * idempotência do envio. O "Tentar de novo" da bolha reenvia o MESMO envio
   * (mesmos argumentos, mesmo arquivo) e por isso reaproveita a chave dentro do
   * prazo: se o primeiro POST chegou a sair, o servidor devolve o recibo dele.
   */
  const enviar = useCallback(async (input: SendArgs) => {
    const identidade = identidadeDoEnvio(input);
    const anterior = chaves.current.get(identidade);
    // Só a chave de um envio que FALHOU há pouco. A de um envio ainda em voo
    // não: o campo foi limpo no envio, então o mesmo texto de novo é a pessoa
    // escrevendo outra vez, e não o mesmo toque repetido.
    const idempotencyKey = anterior && Date.now() - anterior.falhouEm < REAPROVEITA_CHAVE_MS
      ? anterior.chave
      : randomId();
    chaves.current.delete(identidade);
    try {
      const corpo = await corpoDoEnvio(input);
      const comMidia = Boolean(corpo.media_storage_path || corpo.media_url);
      return await apiClient.post<{ data: Message }>("/api/v1/messages", corpo, {
        idempotencyKey,
        ...(comMidia ? { timeoutMs: PRAZO_DO_ENVIO_DE_MIDIA_MS } : {}),
      });
    } catch (err) {
      chaves.current.set(identidade, { chave: idempotencyKey, falhouEm: Date.now() });
      throw err;
    }
  }, []);

  /** Põe a bolha pendente no fio e registra o envio dela para o "Tentar de novo". */
  const criarBolha = useCallback(
    (args: SendArgs): BolhaCriada => {
      const queryKey = ["messages", args.conversation_id];
      const tempId = `temp-${randomId()}`;
      registrarBolhaLocal(tempId, args);
      const previa = args.file ? URL.createObjectURL(args.file) : null;
      const mime = args.file?.type || null;
      const tempMsg: Message = {
        id: tempId,
        organization_id: "",
        conversation_id: args.conversation_id,
        channel_session_id: "",
        contact_id: "",
        external_id: null,
        type: args.type ?? (mime ? tipoPelaMime(mime) : "text"),
        direction: "outbound",
        status: "queued",
        ack: null,
        error_code: null,
        error_message: null,
        body: args.body ?? null,
        media_url: previa ?? args.media_url ?? null,
        media_mime: mime ?? args.media_mime ?? null,
        media_size_bytes: args.file?.size ?? null,
        media_storage_path: null,
        reply_to_message_id: args.reply_to_message_id ?? null,
        sent_via: "user",
        sent_by_user_id: null,
        sent_at: new Date().toISOString(),
        delivered_at: null,
        read_at: null,
        metadata: {
          _optimistic: true,
          ...(args.file ? { _local_preview: true, _filename: args.filename ?? (args.file instanceof File ? args.file.name : null) } : {}),
          // #5879: a bolha provisória já troca `@<dígitos>` pela palavra do
          // dicionário, em vez de piscar o número cru até o servidor responder
          // com os nomes.
          ...(args.mentions?.length
            ? { [CHAVE_DAS_MENCOES]: args.mentions.map(participanteDoJid).filter((m) => m !== null) }
            : {}),
        },
        // Mensagem que acaba de sair não foi editada nem apagada — mas os
        // campos precisam existir: sem eles o otimista não é do mesmo tipo do
        // que volta do servidor, e a bolha passaria a renderizar dois formatos.
        edited_at: null,
        revoked_at: null,
        created_at: new Date().toISOString(),
        // Sem isto a regra de reenvio não sabe que a linha acabou de nascer.
        updated_at: new Date().toISOString(),
      };

      qc.setQueryData<InfiniteData<PaginaDeMensagens>>(queryKey, (old) => {
        // Sem página em cache ainda: a bolha CRIA a forma, senão não teria onde
        // aparecer — e uma falha perderia o arquivo sem "Tentar de novo".
        if (!old) return { pages: [{ data: [tempMsg] }], pageParams: [undefined] };
        const pages = [...old.pages];
        if (pages.length > 0) {
          // A primeira página contém as mensagens mais recentes. As páginas
          // seguintes são carregadas para trás no histórico.
          const newest = pages[0]!;
          pages[0] = {
            ...newest,
            data: [...newest.data, tempMsg],
          };
        }
        return { ...old, pages };
      });

      return { tempId, previa };
    },
    [qc],
  );

  /**
   * Troca a bolha pela mensagem real NO LUGAR dela. Numa leva de vários anexos
   * as seguintes ainda estão pendentes logo abaixo; acrescentar a real no fim
   * a faria pular para depois delas até a leva terminar.
   */
  const assentar = useCallback(
    (conversationId: string, bolha: BolhaCriada | undefined, real: Message) => {
      if (bolha) esquecerBolhaLocal(bolha.tempId);
      soltarPrevia(bolha?.previa);
      qc.setQueryData<InfiniteData<PaginaDeMensagens>>(["messages", conversationId], (old) => {
        if (!old || old.pages.length === 0) return old;
        // O Realtime pode ter buscado a mensagem real antes da resposta do
        // POST. Remover essa cópia antes de pôr a real evita duplicação.
        let trocou = false;
        const pages = old.pages.map((page) => ({
          ...page,
          data: page.data.flatMap((m) => {
            if (m.id === real.id) return [];
            if (m.id !== bolha?.tempId) return [m];
            trocou = true;
            return [real];
          }),
        }));
        if (!trocou) pages[0] = { ...pages[0]!, data: [...pages[0]!.data, real] };
        return { ...old, pages: depoisDaReal(pages, real) };
      });
    },
    [qc],
  );

  /**
   * A bolha NÃO some: vira `failed` e oferece "Tentar de novo". Sumir com ela
   * era perder o que a pessoa acabou de escrever ou anexar.
   */
  const falhar = useCallback(
    (conversationId: string, tempId: string, motivo: string | null) => {
      qc.setQueryData<InfiniteData<PaginaDeMensagens>>(["messages", conversationId], (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                data: page.data.map((m) =>
                  m.id === tempId ? { ...m, status: "failed", error_message: motivo } : m,
                ),
              })),
            }
          : old,
      );
    },
    [qc],
  );

  const mutation = useMutation({
    mutationFn: enviar,
    onMutate: async (args): Promise<Partial<BolhaCriada>> => {
      if (!args.file && (args.media_storage_path || args.media_url || args.type === "contact")) {
        return {};
      }
      const queryKey = ["messages", args.conversation_id];
      // Com a lista já em cache, um refetch em voo não pode sobrescrever a bolha.
      // SEM a lista (anexo enviado antes de ela carregar), a primeira leitura não
      // é cancelada: cancelá-la deixaria a conversa só com a bolha, sem histórico.
      // Ela chega depois e passa pela mescla de `bolhasLocais`, que guarda a bolha.
      if (qc.getQueryData(queryKey)) await qc.cancelQueries({ queryKey });
      return criarBolha(args);
    },
    onSuccess: (result, args, context) => {
      assentar(
        args.conversation_id,
        context?.tempId ? { tempId: context.tempId, previa: context.previa ?? null } : undefined,
        result.data,
      );
    },
    onError: (err, args, context) => {
      if (context?.tempId) {
        falhar(args.conversation_id, context.tempId, err instanceof Error ? err.message : null);
      }
      showApiError(err);
    },
    onSettled: (_data, err, args, context) => {
      // Refazer a lista tiraria do ar a bolha falha — o servidor nunca a viu.
      if (!(err && context?.tempId)) {
        qc.invalidateQueries({ queryKey: ["messages", args.conversation_id] });
      }
      qc.invalidateQueries({ queryKey: ["conversations"] });
      // #5893: um envio pode ter aberto conversa nova. Recontar na hora é o que
      // faz a faixa aparecer no mesmo dia (e no mesmo minuto) em que o número
      // passa do recomendado, em vez de só no próximo carregamento do inbox.
      qc.invalidateQueries({
        queryKey: [CHAVE_DO_RITMO_DE_CONVERSAS_NOVAS, args.conversation_id],
      });
    },
  });

  /**
   * Vários anexos de uma vez (#2526), com o mesmo feedback do envio único: todas
   * as bolhas entram no fio AGORA, na ordem escolhida, e saem UMA DE CADA VEZ —
   * a ordem em que chegam ao cliente é a da prévia. Quem chama decide a legenda
   * (só no primeiro).
   *
   * Uma falha INTERROMPE a leva: a bolha que falhou mostra o motivo, as
   * seguintes viram `failed` sem nunca terem subido — cada uma com o seu
   * arquivo guardado e o seu "Tentar de novo". Seguir mandando depois de uma
   * falha entregaria ao cliente o 3º arquivo sem o 2º, fora da ordem que o
   * atendente montou. Um aviso só: um toast por arquivo que nem tentou sair
   * repetiria a mesma notícia.
   *
   * Dispara e não devolve promessa, como o `mutate`: quem chama não espera a
   * leva — a janela fecha e as bolhas assumem o feedback.
   */
  const executarSequencia = useCallback(
    async (envios: SendArgs[]) => {
      const primeiro = envios[0];
      if (!primeiro) return;
      const queryKey = ["messages", primeiro.conversation_id];
      if (qc.getQueryData(queryKey)) await qc.cancelQueries({ queryKey });
      const bolhas = envios.map((args) => criarBolha(args));

      let falhou = false;
      for (const [indice, args] of envios.entries()) {
        const bolha = bolhas[indice]!;
        if (falhou) {
          falhar(args.conversation_id, bolha.tempId, MOTIVO_DA_FILA_INTERROMPIDA);
          continue;
        }
        try {
          const resultado = await enviar(args);
          assentar(args.conversation_id, bolha, resultado.data);
        } catch (err) {
          falhou = true;
          falhar(args.conversation_id, bolha.tempId, err instanceof Error ? err.message : null);
          showApiError(err);
        }
      }
      if (!falhou) qc.invalidateQueries({ queryKey });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    [qc, enviar, criarBolha, assentar, falhar],
  );
  const enviarEmSequencia = useCallback(
    (envios: SendArgs[]) => {
      void executarSequencia(envios);
    },
    [executarSequencia],
  );

  /** "Tentar de novo": tira a bolha falha e reenvia o MESMO envio (arquivo incluso). */
  const { mutate } = mutation;
  const retry = useCallback(
    (tempId: string) => {
      const args = envioDaBolhaLocal<SendArgs>(tempId);
      if (!args) return;
      esquecerBolhaLocal(tempId);
      qc.setQueryData<InfiniteData<PaginaDeMensagens>>(["messages", args.conversation_id], (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            data: page.data.filter((m) => {
              if (m.id !== tempId) return true;
              soltarPrevia(m.media_url);
              return false;
            }),
          })),
        };
      });
      mutate(args);
    },
    [qc, mutate],
  );

  return { ...mutation, retry, enviarEmSequencia };
}
