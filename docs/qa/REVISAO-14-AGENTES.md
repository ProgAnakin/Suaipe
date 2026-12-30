# Revisão de 27 de dezembro de 2026 — o app inteiro, por 14 agentes

Cinco agentes procuraram falhas de funcionamento, dois exercitaram cada controle do painel do gerente, cinco tentaram invadir o app,
um retirou código morto e um último, juiz e mentor, reavaliou tudo depois das correções.

**Regras do ataque:** tudo aconteceu em cópias descartáveis — o esquema real em PostgreSQL vazio, o código real das funções, o quiosque real
num navegador. Na produção só houve leitura de configuração: nenhum ataque, nenhum dado de cliente lido.

**Como ler:** *corrigido* quer dizer que o erro foi reproduzido e deixou de acontecer. Quase tudo tem um teste automático que falha sem a correção; o juiz desfez
as correções uma a uma para conferir, e as exceções estão em [Sem teste automático](#sem-teste-automático). O que ficou aberto está em
[Riscos que continuam](#riscos-que-continuam), não escondido no meio da lista.

## Segurança: cinco tentativas de invasão

| O que foi tentado | Resultado |
|---|---|
| **Chaves e segredos** em todos os arquivos, em todo o histórico e no pacote que vai ao navegador | Nenhum segredo privado. Só a chave pública, que é pública por desenho |
| Colar uma chave secreta **entre aspas** no painel do Vercel | Passava pela guarda e iria para o navegador. **Corrigido**; e agora um teste impede que uma chave privada entre no repositório |
| Inundar o banco com a chave pública | Duas gravações por segundo faziam as lojas **perderem leads** (o quiosque entendia "recusado"). **Corrigido**: agora entende "mais tarde" e guarda o lead no iPad |
| Usar o remetente da loja para escrever a estranhos | O nome digitado podia carregar um link ou uma mensagem. **Corrigido** o conteúdo; o volume continua possível (ver riscos) |
| Funcionário mal-intencionado | Podia assinar o histórico com o nome de um colega e com outra data, e desfazer um código já usado. **Corrigido** no banco |
| Último gerente se despromover | Ficava sem ninguém que devolvesse o papel. **Corrigido** |
| Colar um texto enorme no campo de e-mail | Travava o iPad por mais de 3 segundos. **Corrigido** (6 milésimos) |
| Copiar os leads para a planilha com uma conta qualquer | A função só verificava o login, não o papel. **Corrigido** |
| Ler leads de outra loja, escrever no catálogo, virar gerente, pular o PIN, injetar código nas páginas, embutir o site em outro | **Aguentou** |

## Painel do gerente: o que mentia

O defeito mais comum era o mesmo em toda parte: quando o banco recusa uma gravação por falta de permissão, ele **não devolve erro** — só diz
que mudou zero linhas. O painel mostrava "salvo". Agora toda gravação confere as linhas.

- **Produtos:** desconto, foto, vídeo, FAQ, ocultar, arquivar e apagar apareciam como feitos sem ter sido. O modelo CSV apagava os preços próprios
  da loja. "Desfazer" depois de trocar de loja agia na loja errada. "Enviar para outra loja" apagava o que o destino tinha. Um produto sem link
  de compra não podia ser editado.
- **Perguntas do quiz:** esconder, ordenar e as ações em massa diziam "feito" sem gravar.
- **Guias de treinamento:** com uma falha de rede o guia abria vazio, e salvar apagava o texto; uma resposta lenta punha o texto de um produto em outro.
- **Sessões:** a busca não achava "nome sobrenome"; a resposta de uma busca antiga cobria a nova; um código já usado respondia "0 rows".
  O prazo de validade ajustável saiu: era só daquele aparelho, e o e-mail sempre prometeu 24 horas.
- **E-mail:** uma leitura que falhava deixava salvar um modelo vazio por cima do bom.
- **Histórico:** cartas editadas apareciam como "pausadas"; só as últimas 200 mudanças existiam para a busca e para o CSV.
- **Entrada e saída:** quem não tem papel via o painel inteiro com zeros, agora lê "sem acesso"; sair sem internet deixava a sessão aberta no iPad;
  recuperar a senha era impossível para quem usa o segundo fator (todos).
- **Loja do aparelho:** olhar outra loja no painel mudava a loja do quiosque daquele iPad, e os clientes seguintes iam para a loja errada.

## O quiosque, os números e a publicação

- **Oito gestos rápidos acabavam numa tela vazia** e o cliente se perdia (visual que está nas lojas). O dedo que pousava numa carta já de saída
  respondia de novo e pulava uma pergunta. Corrigido e testado; não é defeito das mudanças recentes, já existia.
- Corrigir o e-mail, ou desmarcar o consentimento, enquanto o quiosque verificava o endereço era ignorado: o lead saía com o endereço antigo.
- Leads eram dados como recusados, em vez de guardados no iPad, quando o Supabase respondia "cota excedida", quando a memória do iPad estava cheia e
  quando o relógio do iPad estava adiantado.
- Trocar a loja enquanto os dados carregavam mostrava os preços da loja anterior.
- "Recomeçar" com um toque demorado deixava na tela o nome e o e-mail da pessoa anterior.
- Sem o banco de dados, as perguntas saíam em italiano para todos. "Tente em 1 horas" era a frase de sempre, nas cinco línguas.
- **O aviso de privacidade** não dizia tudo o que se guarda e se copia, e prometia uma limpeza periódica que ninguém faz sozinho. O e-mail afirmava "dados
  criptografados" e trazia um código de barras que nenhum caixa lê. Os textos agora dizem só o que é verdade; **falta a leitura de um jurista**.
- **Números do painel:** as contas de /stats foram refeitas por fora com 2.350 leads em três fusos, e bateram uma a uma. Os erros estavam em volta: leituras que
  falhavam e viravam zero, respostas lentas da loja anterior, e um CSV que gravava "Today" no lugar da data.

- **Versão nova nunca chegava a um iPad que fica aberto**; e reabrir uma vez não bastava, eram precisas duas. Agora o quiosque procura a cada
  15 minutos e troca sozinho na tela de atração, nunca durante uma visita.
- Uma variável esquecida no Vercel publicava uma **tela em branco**; agora a publicação para com uma mensagem.
- Depois de voltar a uma versão anterior, a área da equipe podia ficar quebrada naquele iPad. Corrigido.
- Cada iPad baixava 5,5 MB que nunca mostra: de 8,1 para 2,8 MB.
- **E-mail:** o código não cabia na tela de nenhum telefone; uma leitura falhada do catálogo mandava desconto e preço errados; no fim da primeira hora
  o cliente fazia o quiz e o e-mail prometido não saía.

## Código morto

Cerca de 1.200 linhas e 7 dependências a menos, em dez passos separados, cada um com a prova de que ninguém usava o que saiu: um segundo sistema de
avisos que nunca aparecia, componentes de uma biblioteca de interface que a app não usa, cores, animações e funções órfãs, e desenhos repetidos em dois
arquivos. O que uma ferramenta chama de "morto" mas é montado em tempo de execução ficou.

## Verificações

Rodadas na versão com as correções do juiz: 457 testes de unidade; 147 de navegador no visual das lojas (e 141 no visual novo, antes do acréscimo dos últimos testes);
235 verificações do banco, três vezes, com 66 migrações aplicadas a um banco vazio; instalação do zero, tipos, lint e build; 0 vulnerabilidades conhecidas nas
dependências de produção. A busca de chaves percorreu as 2.638 versões de arquivos de texto dos 651 commits do repositório.

### Sem teste automático

O bloqueio da correção de e-mail durante o envio; a recuperação de senha com o segundo fator (só o link vencido tem teste); o tamanho do código no e-mail visto no telefone;
o e-mail nos programas de verdade (Gmail, Outlook, Apple Mail).

## Riscos que continuam

1. **Volume de e-mails.** Com a chave pública (que qualquer site expõe) um programa ainda pode criar leads com endereços alheios, até o limite geral de 120 por
   minuto. O texto já não pode ser escolhido, mas o remetente da loja perderia reputação. A defesa é uma prova de que há uma pessoa (por exemplo
   Cloudflare Turnstile); é uma decisão do dono, porque acrescenta um terceiro ao quiosque.
2. **Segundo fator só na interface.** O banco sabe exigi-lo (`app_config.require_mfa`), mas o interruptor está desligado. Com a senha de um gerente
   em mãos, alguém poderia falar direto com o banco. Ligar depois de confirmar que toda a equipe entra com o código.
3. **PIN da equipe:** use seis dígitos ou mais e troque-o **nos dois lugares** ([`runbook.md`](../runbook.md) §3).
4. **O caixa não está ligado ao sistema:** a validade e o uso do código são conferidos por uma pessoa.
5. **iPad de verdade.** Os testes usam o motor do Safari e o simulador da Apple. Falta o aparelho físico, com a loja aberta.
6. **O e-mail diz que o código vale para o produto recomendado "ou qualquer outro"** e não diz a porcentagem. É a regra de hoje, mas o desconto é escolhido por
   produto: o dono precisa decidir se é isso mesmo que quer.
7. Os contatos ficam guardados até alguém os apagar; a cópia na planilha não é apagada pelo app.
8. O funil pode ser falsificado por um programa (300 eventos por minuto, para todas as lojas). Nenhum contato se perde.
9. Fotos enviadas pelo gerente não ficam guardadas para um reinício sem internet; aparece a imagem do tema no lugar.

## Parecer do juiz

**Publicar com condições.** O resultado é melhor e mais seguro do que o que está no ar, sem nada crítico ou alto em aberto. O juiz encontrou cinco erros que as
próprias correções tinham criado ou resolvido pela metade; todos foram corrigidos e testados:

- com wifi ruim, quem corrigia o nome durante a verificação lia "tente em uma hora" sem ter jogado;
- a busca por uma versão nova não acontecia numa loja movimentada (0 vezes em 8 horas simuladas; agora, 31);
- trocar de loja sem conseguir ler a nova mantinha os preços da antiga;
- "Enviar para outra loja" ainda trocava 10 % por 5 % no destino;
- um teste de navegador estava errado.

**Ordem de publicação:** 1. a migração `20261227000001`, colada no SQL Editor (nunca `db push`); 2. o site; 3. `on-session-created`, com uma visita de teste
logo a seguir; 4. `relay-to-sheets`. `verify-pin` não mudou. As funções estão hoje com "Verify JWT" ligado: manter. Depois, em cada iPad, abrir, esperar um minuto, fechar e abrir.

**Conselhos do mentor, por valor:** fechar o ciclo no caixa (quantos códigos viram venda); ligar o segundo fator no banco; escolher um prazo para apagar contatos e cumpri-lo;
um dia numa loja com o visual novo e, se ganhar, apagar o antigo; um aviso diário para uma pessoa só. **Não** juntar tudo isso numa publicação só, nem criar app nativo,
novos papéis ou recomendação por IA antes de medir vendas.
