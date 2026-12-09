---
impacto: capacidade_nova
secao: corrigido
titulo: PDF escaneado que o cliente envia passa a ser lido como imagem
---

Quando o cliente manda um PDF sem texto selecionável (documento escaneado, foto de recibo ou comprovante salva como PDF), o agente agora lê as três primeiras páginas como imagem, com o mesmo modelo de visão que já lê as fotos, e sabe que a leitura foi por imagem. Antes, esse PDF era tentado cinco vezes, o agente ficava sem o conteúdo e a Central abria o aviso crítico "Uma tarefa automática parou de tentar". Se a organização não tem modelo com visão, ou a página não pôde ser desenhada, o sistema desiste na primeira vez, o agente responde avisando que não conseguiu abrir o arquivo e a Central mostra um aviso de documento não lido com o motivo — sem o aviso crítico. Cada página lida conta como uma leitura de imagem no gasto com IA. Nada a fazer na atualização.
