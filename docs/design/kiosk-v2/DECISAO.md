# Decisão do juiz · Suaipe

> **Substituída.** O visual desta decisão não foi aprovado. O que está em uso é [`docs/design/vitrine`](../vitrine/README.md); esta pasta fica só como registro.

Anexos que fazem parte da decisão: `referencia.html` (abrir com `#atracao #boas #quiz #resultado #sucesso #pin #inatividade`; `?l=fr`, `?p=aeris|radio|nimbus|opaca`, `?m=0`, `?d=0.8`), `referencia.png`, `tokens.css`, `textos.ts` (5 idiomas), `icones.svg`, `_src/img` (fotos aparadas), `_src/archivo.woff2`, `_src/contraste.txt`. **Se texto e referência divergirem, vale este texto.**

## 1. Veredito
1. **Base: A · Vitrine clara.** Parede, trilho e balcão nas mesmas alturas; produto grande; preço de loja; sucesso que leva ao caixa. Foi a única proposta que se reorganizou em todos os tamanhos.
2. **Entra de C:** ângulo de 36° (é o da logo), os 8 ícones (família pronta) e o cadastro (único desenhado). **De B:** escala da pergunta (lê-se de longe) e a regra "a etiqueta decide a imagem, o gestor não" (não quebra com conteúdo novo). **De D:** PIN opaco com "Conferma" larga; depois, a ficha da equipe.
3. **Uma cor de apoio só: tangerina `#FF8B52`.** Tangerina diz "olhe, isto é seu"; azul diz "toque aqui". Ninguém toca em tangerina.
4. **Fica fora:** as 8 cores e a letra de B; botões que crescem; de C, a calha que mede o match, a carta em degrau e o vidro em degradê; amarelo; % de match na tela; manual, estrelas, "esclusivo", "VIP", "perfetto" e emoji; tradução da área da equipe.
5. **Nada do visual novo vai para loja antes de corrigir promessas e fotos** (passos 1 e 2). Depois, piloto em uma loja, com chave para voltar.

## 2. Pontos em disputa
| Ponto | Defesa (G) | Acusação (H) | Decisão | Motivo (o que verifiquei) |
|---|---|---|---|---|
| Nota das três | 79 / 73 / 77 | 77 / 70 / 76, com trava 50 | **H tem razão na trava** | `on-session-created` não monta manual. É texto, não desenho: sai no passo 1 |
| Foto enviada | "falta só aparar" | JPEG com fundo preto | **H** | `imageProcessing.ts:158` grava JPEG; `ProductCatalogTab.tsx:223` e `useProductCatalog.ts:227` usam. G só olhou as 10 embutidas |
| Tamanho do produto | crescer mais | já amplia 1,75x | **Altura máxima de 560 px** | Brevia tem 767 px úteis: ampliação de 1,46x em tela 2x. Aceitável no piloto; foto nova é a cura |
| Ângulo | 36° | 24° de A não é o da logo | **36°, um só** | Medi 35° e 38° nas pontas do S |
| SÌ quente | SÌ em coral | SÌ quente induz | **H** | Os dois sólidos, mesma forma e tamanho; NO noite, SÌ azul vivo: 3,74:1 entre si (em A, 1,92) |
| Botões que crescem | trazer | – | **Não** | Move o alvo sob o dedo e dá peso desigual |
| Área de toque diagonal | – | faixa morta em B | **H** | Toque = desenho; testei em 5 tamanhos: vão de 16 a 29 px, sem faixa morta |
| 98% / 45% | trocar por motivos | número artificial | **Sai do quiosque** | Com 3 tags só existem 98, 67 e 45, com piso e teto. Continua no banco |
| Zero motivos | não desenhado | frase sem fim | **Frase própria** | `noneMatched`, sem casas |
| Desconto e 24 h | mostrar | mostrar | **Mostrar** | Dado existe. Mas `Index.tsx` troca 0% por 5%: corrigir junto |
| Nome e texto reais | – | somem sob o preço | **H** | Nome partido no primeiro " – "; descrição com limite de linhas |
| Cor de apoio | coral ou tangerina | coral parece verão | **Tangerina** | Distância do vermelho de erro 25,8 contra 24,0; conversa com couro e cobre das fotos |
| Equipe em italiano | elogia D | outro projeto | **Continua em inglês** | ADR 006 já decidiu; há teste que exige |
| Gráfico de 7 dias | já corrigido | – | **G** | commit `3d6366f` |

## 3. Design system do quiosque
### Cor (contraste calculado por script)
| Token | Hex | Papel | Pares permitidos |
|---|---|---|---|
| noite | `#001E60` | todo texto principal, botão NO, fundo do PIN | branco 15,5 · céu 9,8 · tangerina 6,7 |
| azul | `#004BAB` | ação principal, trilho, cartão, link | branco 8,1 · céu 5,1 |
| azul-press | `#003B8E` | botão apertado; casa do trilho respondida com não | branco 10,4 |
| vivo | `#007CE9` | botão SÌ e borda de campo em foco | branco 4,15: **só texto ≥ 24 px em negrito** |
| céu | `#72DBF8` | parede | noite 9,8 · ardósia 4,7 |
| gesso / branco | `#F4F8FA` / `#FFFFFF` | parede do quiz / balcão, etiqueta, formulário | noite 14,5 / 15,5 |
| **tangerina** | `#FF8B52` | única cor de apoio | **só noite (6,7). Branco é proibido (2,3)** |
| ardósia | `#40557F` | texto secundário, nunca abaixo de 16 px | branco 7,4 · céu 4,7. Nunca sobre tangerina |
| linha / futuro | `#6F86AB` / `#1F63BC` | contorno de campo / casa ainda por vir | 3,7 no branco / número branco 5,9 |
| erro / ok | `#B3261E` / `#0B6B4F` | mensagem de campo / confirmação | branco 6,5 / 6,5; erro sobre `#FDECEA` 5,7 |

**Tangerina só pode aparecer em:** painel atrás do produto (atração, resultado); parede do sucesso; etiqueta de desconto; casa atual do trilho (inclusive a do produto em cena). Nunca em botão, link, SÌ/NO, erro, aviso ou ícone.
Os tokens vivem em `.kiosk`. **Proibido mexer no `:root` global**, que atende a equipe.

### Letra
Archivo variável (OFL), arquivo local `public/fonts`, `font-display: swap`; tirar o Google Fonts do quiosque. Título: largura 120%, peso 800, linha 1,0. Pergunta: 104%, 760, linha 1,06. Números: 75%, 800, algarismos tabulares. Corpo: 100%, 500 a 650, linha 1,35. Sem caixa alta, exceto NO e SÌ.

| px | R 1024×1366 | r 744 e 834 em pé | P 1366×1024 | p 1133×744 | T 390×844 |
|---|---|---|---|---|---|
| Título da atração | 112 | 82 | 100 | 78 | 50 |
| Título (outras telas) | 86 | 62 | 76 | 58 | 40 |
| Pergunta | 84 | 62 | 68 | 54 | 35 |
| Preço | 92 | 72 | 80 | 60 | 46 |
| NO/SÌ · ação principal | 58 · 44 | 46 · 36 | 50 · 38 | 40 · 32 | 32 · 24 |
| Apoio · corpo · nota | 34·26·20 | 27·22·18 | 30·23·19 | 25·20·17 | 20·17·16 |
| Margem · trilho · balcão | 56·124·300 | 40·100·250 | 56·104·192 | 40·80·128 | 20·72·190 |
| Altura: ação · NO/SÌ · campo | 136·156·84 | 112·124·72 | 120·128·80 | 88·88·64 | 76·92·58 |

Classes de tela: T até 599 px; r em pé de 600 a 999; R em pé a partir de 1000; p deitado até 860 px de altura; P deitado acima disso. **Mínimos: texto 16 px, alvo 48 px.**
**Texto longo:** `useFitText` estreita a letra de 120% até 85%; só depois reduz o corpo até 60%. Vale para títulos, pergunta e rótulo da ação. Roda após `fonts.ready`, troca de idioma e de tamanho; nunca durante o arrasto.

### Forma, espaço e ícones
- **Peça** (metade do S): uma ponta em pílula, a outra cortada a 36° da vertical, canto 20 px. Sobra de cada lado = 0,363 × altura. Usos: ação principal, NO, SÌ (a mesma peça girada 180°), preço, desconto. CSS pronto em `tokens.css`.
- **Toque = desenho:** botão com `pointer-events:none`; as duas metades pintadas e o conteúdo com `auto`. NO e SÌ se sobrepõem 0,54 × altura, com vão visível.
- **Casa do trilho:** paralelogramo de 36°, vão de 10 px (5 no telefone). **Retos, sem corte:** campos (raio 14, contorno 3 px), cartão da pergunta (raio 32), ficha do sucesso (raio 24).
- **Espaço:** múltiplos de 4; grupos a 20, blocos a 36 ou mais. Sem sombra em interface; só a do produto na prateleira.
- **Ícones:** os 8 de `icones.svg` (`tag-<etiqueta>`), duas cores por variável. Etiqueta desconhecida: a peça lisa. Emoji: nenhum, nem o do cartão no banco (ignorar o campo).

### Movimento (só `transform` e `opacity`)
Produto pousa 520 ms; preço sobe 320 ms após 360; troca de carta 240 ms (não mudar); toque 120 ms. Um laço no app: produto da atração troca a cada 6 s. Saem confete, partículas, brilho e desfoque. **Reduce Motion:** tudo na posição final, atração parada, carta troca sem deslizar.

### Foto de produto
| Caso | Regra |
|---|---|
| Recortada (`.png`/`.webp`) | Apoiada na prateleira, `object-fit: contain`, painel tangerina atrás |
| Opaca (`.jpg`) | Moldura branca de 14 px, raio 24, mesma caixa; nunca corta |
| Vertical | Limitada pela altura: 62% da parede em pé, 80% deitado, máximo 560 px |
| Horizontal | Limitada pela largura: 53% em pé, 44% deitado, 47% no telefone |
| Ausente ou com erro | Ícone da primeira etiqueta, 300 px, azul sobre a parede. Nunca um buraco |

**Envio:** ler o canal alfa. Com transparência: aparar por alfa > 24, gravar **PNG** até 1600 px no lado maior. Sem transparência: JPEG até 1600 px, 0,85. A extensão do arquivo é o contrato com o quiosque. Manter as recusas de `imageProcessing.ts` e o limite de 5 MB.

## 4. Telas
Estrutura comum: parede (cresce) → trilho → balcão. Nada rola. Textos exatos em `textos.ts`.

**Atração.** Logo e nome; título em até 2 linhas; "8 domande, sì o no. Due minuti."; etiqueta branca "Alla fine, un codice sconto via email"; produto real; trilho com até 6 produtos ativos da loja (5 no telefone), o da vez em tangerina; ação "Tocca per iniziare"; 5 idiomas por extenso.
- Com menos de 3 produtos com foto, ou sem catálogo: trilho com os 8 ícones. **Nunca mostrar produto de demonstração.** Se todos os descontos forem 0, a etiqueta some.
- Sai: contagem de "swipe", "match perfetto", emoji, frases rotativas. Deitado: ação e idiomas (siglas) na mesma linha.

**Boas-vindas e consentimento.** Parede céu baixa com logo, idiomas em sigla, "A chi mandiamo il codice?"; formulário branco; trilho com 8 casas numeradas; balcão com "Inizia le domande", loja e uso do email.
- Rótulo fixo acima do campo; manter `placeholder` e `aria-label` atuais (os testes dependem). Nome e sobrenome lado a lado. Sob o email, 60 px reservados para erro, sugestão de domínio e bloqueio de 1 hora: **nada empurra o botão**.
- Consentimento: caixa nativa de 48 px, **desmarcada**, texto e "Leggi" na mesma linha, altura de toque 64. Tocar em Inizia sem marcar mostra o erro em vermelho ao lado da caixa. O botão nunca fica cinza sem explicação.
- Preservar toda a lógica de `WelcomeScreen`: normalização, sugestão, limite por hora, recusa sem loja, 6 toques na logo.
- Sai: "Conformità GDPR", "Niente spam", "Puoi cancellarti" (não existe link de descadastro), foguete.
- Deitado: coluna céu de 36% com título e produto; formulário à direita com campos e consentimento nos 400 px do topo (livres do teclado); sem trilho. Telefone: sem trilho.

**Tutorial.** Sai. No lugar: na primeira carta, um deslocamento único de 40 px (nenhum com Reduce Motion) e "Tocca una risposta o fai scorrere la carta".

**Quiz.** Parede gesso com diagonal céu que acompanha o dedo; "Domanda 5 di 8" à direita; cartão azul de até 800 px (940 deitado) com ícone e pergunta de até 4 linhas; próxima carta aparecendo 20 px embaixo.
- Trilho: respondidas com ícone e selo ✓ ou ✕; atual em tangerina; futuras vazias. Balcão: NO à esquerda, SÌ à direita, mesma área, sempre com palavra e sinal.
- Arrasto: manter limites atuais (85 px, ou 55 px rápido). Carimbo no canto que fica visível, só durante o arrasto; em repouso não existe no DOM.
- Deitado: ícone à esquerda, pergunta à direita, dica some. Sai "SCEGLI IL TUO DESTINO".

**Resultado.** "Marco, questo è per te."; marca e modelo no título; tipo no subtítulo; descrição com 5 linhas (3 em `p`, 2 em `T`); preço e, logo abaixo, desconto "−10% con il codice, per 24 ore" (ao lado, se deitado); produto na prateleira.
- Preço: elevar os centavos só se o texto casar com `moeda + número + 2 decimais`; senão, texto simples. **Não calcular preço final.** Desconto 0: some a etiqueta e a ação vira "Mandami la scheda".
- Trilho: "Perché hai detto sì a" + etiquetas do produto que a pessoa marcou (1 a 3). Nenhuma: `noneMatched`.
- Balcão: "Nella tua email: codice sconto, FAQ. Arriva a" + endereço. Video só com URL real; FAQ só se cadastrada (`product_settings`, depois `custom_products`). "Email sbagliata? Chiedi a un consulente." Manter os 5 toques no email que abrem o PIN.
- Estados: enviando (rótulo "…", botão travado), recusa (mensagem atual em vermelho acima do botão), sem resposta (vai ao sucesso como "Salvato").
- Sai: "PERFECT MATCH", %, "analisi", estrelas, manual, "Sconto VIP", confete.

**Sucesso.** Parede tangerina; "Fatto, Marco."; "La tua email è in arrivo a" + endereço; produto; ficha branca com 2 passos: "Chiedi a un consulente di mostrartelo." e "Apri l'email e mostra il codice in cassa entro 24 ore."; trilho com o que vai no email; "Fine, ricomincia"; nota de spam.
- Na fila sem conexão: "Salvato, Marco." e os textos atuais `queuedOnWay`/`queuedNote`, trocando "pacchetto" por "email".

**PIN e bloqueio.** Fundo noite opaco; teclas de 88 a 124 px; pontos; "Conferma il PIN" larga em céu; "Annulla". Um componente para os três usos. Não mudar regras, 4 a 12 dígitos, nem `aria-label`.

**Inatividade.** Folha branca embaixo sobre véu noite a 72%, sem desfoque; "Sei ancora lì?", número grande, "Continua" (principal), "Ricomincia dall'inizio". Tempos atuais (45/90/10 s). **Sem conexão:** faixa noite com texto branco de 20 px (16 no telefone). **Carregando:** a parede com "Un momento, prepariamo le domande", sem carta de baralho.

## 5. Ordem de realização
Todo passo exige typecheck, lint, test, build e Playwright verdes, mais o OK do dono para publicar.

| # | Passo | Publica | Aceite mensurável |
|---|---|---|---|
| 1 | **Verdade, no visual atual.** Tirar manual, estrelas, %, VIP, esclusivo, GDPR/cancelar, emoji; vídeo/FAQ condicionais; `!= null` no desconto; ação com contraste AA; cartão que não cobre botões em 1133×744 | 4 lojas | Busca nos 5 idiomas por manual/esclusiv/VIP/perfe/GDPR = 0 no quiosque; teste unitário com desconto 0, 5 e nulo; texto ≥ 4,5:1 nas 5 telas |
| 2 | **Fotos.** Envio que preserva transparência; aparar as 10 embutidas; moldura para opacas | 4 lojas | PNG transparente entra e sai com alfa 0 nos cantos; JPEG continua JPEG; `imageProcessing` testado nos dois; dono reenviou as de fundo preto |
| 3 | **Base.** `.kiosk`, Archivo local, `Peca`, `Trilho`, `Palco`, `TagIcon`, `useFitText`; extrair a lógica do cadastro para `useWelcomeForm`; chave `VITE_KIOSK_V2_STORES` (lista de lojas) e `localStorage wb_ui=2` para testes | desligada | Com a chave desligada, telas iguais pixel a pixel; zero pedido a Google Fonts com ela ligada; fonte no precache |
| 4 | **Resultado e sucesso** | desligada | 8 tamanhos × 5 idiomas; nome longo; foto opaca, ausente, vertical, horizontal; 0 a 3 motivos; descrição e preço com sobreposição 0 |
| 5 | **Quiz** (sai o tutorial) | desligada | `elementFromPoint` em 10%, 50% e 90% da altura: todo pixel pintado responde ao próprio botão; 8 respostas a 450 ms; carimbo ausente em repouso |
| 6 | **Atração e boas-vindas** | desligada | Campos e consentimento visíveis com viewport reduzido pelo teclado; botão desloca 0 px quando surge erro; consentimento nasce desmarcado |
| 7 | **PIN, bloqueio, inatividade, espera, sem conexão** | desligada | Suítes de resiliência e caos verdes com a chave ligada **e** desligada |
| 8 | **Piloto** em 1 loja, 2 semanas; depois as 4; só então apagar o visual antigo | 1 → 4 | Teste em iPad real antes. Continuar se `claimed/quiz_started` não cair mais de 10% contra as 2 semanas anteriores da mesma loja, com volume parecido; olhar também a taxa de "sim". Voltar atrás: tirar a loja da chave e republicar |

**Obrigatório:** 1 a 8. `kiosk-layout.spec.ts` hoje só olha o centro dos botões: passar a testar bordas no passo 1.
**Depois:** email no mesmo visual e sem % (deploy manual da função); ícone, splash e imagem de compartilhamento; vibração e som.
**Área da equipe:** projeto separado, após o passo 8. Fica **em inglês**. Ordem: (a) aviso claro de código vencido, com um prazo só para todos os iPads, hoje guardado em cada aparelho; (b) ficha do código de D (vale? até quando? quanto?); (c) tokens de D em `.staff`, com 36° e etiqueta do código em tangerina no lugar do amarelo; "atenção" passa a `#7A5600` sobre `#FFF2C7` (5,9:1) para não se confundir. Resto de D: só sob pedido.
**Proibido:** publicar o visual novo antes de 1 e 2; trocar quiosque e equipe na mesma entrega; somar cores ou ângulos das outras propostas; branco sobre tangerina; toque reto sob desenho diagonal; mexer no algoritmo, no funil, no `submitClaim` ou na fila offline; aprovar pela imagem sem ver francês, foto opaca e 744 px.

## 6. Decisões do dono
1. **Tirar a % também do email?** Recomendo sim: é o mesmo número com piso e teto.
2. **De onde vêm as estrelas dos produtos?** Sem fonte comprovável, recomendo não voltar a mostrar.
3. **O consultor pode deixar experimentar o produto?** Se sim, "mostrartelo" vira "fartelo provare", que vende mais. Até confirmar, fica "mostrartelo".
4. **O código vale mesmo 24 horas no caixa das 4 lojas?** Recomendo uma regra única; a tela passa a dizer isso.
5. **Loja e data do piloto.** Recomendo Milano, fora de Natal e saldos.
6. **Fotos.** Recomendo refazer com fundo transparente e objeto de 1200 px ou mais, começando pelas de fundo preto.

## Nota da referência pela régua de E: **82 ± 6**, sem trava
A1 7 · A2 6 · A3 6 | B1 6 · B2 5 · B3 6 | C1 5 · C2 4 · C3 4 | D1 6 · D2 6 · D3 4 · D4 2 | E1 4 · E2 4 | F1 4 · F2 3. **Soma 82.** É nota minha para trabalho meu: ler como "entre 76 e 82".
Perde por: céu e laranja com letra larga ainda lembram outras redes de varejo; rádio e fone grande ficam em 26% e 29% da altura; foto da Brevia ampliada; vazio no formulário deitado; "5 de 8" dito no texto e no trilho; tradução sem revisão de nativo. **Não testei:** iPad, WebKit, teclado real, EN/PT/ES na tela, pessoas em loja.
