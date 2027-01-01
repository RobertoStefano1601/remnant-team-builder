# Pokémon Remnant · Team Builder

Um site simples para montar o time do Pokémon Remnant fora do jogo: escolher os Pokémon, distribuir os pontos nas árvores
(as mesmas do jogo, nó por nó), escolher natureza, habilidade e os 4 golpes, e exportar ou importar o time.

![prévia](docs/preview.jpg)

## Como usar

1. Entre com a senha.
2. Escolha as insígnias (ou "Liga vencida") e os pontos das lutas: isso decide quantos pontos cada Pokémon tem e o que abre.
   Para líder de ginásio: escolha "Líder do ginásio" de 1 a 8. O líder N abre na árvore o que pede até N insígnias
   e tem 1 ponto a mais do que o jogador que chega (com N-1 insígnias) tem sem grind, só com os pontos das insígnias
   (ginásio 1: 4 pontos, ginásio 8: 11). "Elite Four" segue a mesma conta com as 8 insígnias: 12 pontos, com o topo das árvores
   fechado, porque ele só abre depois da Liga vencida.
3. Adicione até 6 Pokémon. Clique num nó da árvore para ver o que ele dá e abrir (1 ponto cada).
4. **Exportar time** gera um código (`RMN1.…`): mande para quem quiser. **Importar** aceita o código ou o `.json`.

O time fica salvo no navegador.

## Quem vence o líder

Embaixo do editor, o time inteiro contra os 6 adversários: a matriz de vitórias, quem passa sozinho (rota livre), as 15 duplas
(e os 20 trios, se nenhuma dupla vencer) e o selo do ginásio. Um adversário vence um membro quando a vitória do líder fica no
limite escolhido ou abaixo (40% por padrão); 80% ou mais é muralha.

## Teste de combate

Cada Pokémon luta 300 vezes, um contra um, contra um adversário fixo de cada classe, com as mesmas insígnias:
ARCANINE (SLAYER), BLASTOISE (WALL), MANECTRIC (RACER), AGGRON (TANK), CROBAT (SUPPORT) e GENGAR (ASSASSIN).
Os adversários abrem a árvore pela classe deles (`FOES` e `buildFoe` em `js/battle.js`). A luta usa o dano do jogo no level 50,
arredondado a cada passo como a calculadora, tipos, STAB, crítico, precisão, prioridade, velocidade, clima, os efeitos das classes
e das maestrias (as únicas, em `js/fight-data.js` e `js/battle.js`), o custo dos golpes fortes (OVERHEAT, STEEL BEAM...), os golpes de status mais comuns e a ability de cada um (a escolhida; os adversários usam a primeira da lista).
Conta itens (Leftovers, Black Sludge, Sitrus Berry, Life Orb, Focus Sash, Choice Band/Specs/Scarf, Assault Vest, Eviolite) e golpes
como Protect, Substitute, Taunt, Encore, Haze, Roar, Knock Off e Belly Drum. A IA joga no estilo Radical Red: derruba se dá,
faz setup quando aguenta mais dois golpes, usa Toxic + Protect + cura quando o tempo está a favor. É uma estimativa: sem trocas.

## Motor de batalha (Batalha e Analisar o time)

As duas abas usam o motor do próprio jogo (`data/battle.bin`, aberto por `js/gba.js` dentro de `js/fight-worker.js`). `js/arena.js`
prepara os Pokémon, joga as lutas e mede as vitórias; `js/fight.js` é a tela da aba Batalha; `js/x1.js` guarda os adversários
prontos (`data/ranking.json`). De `js/battle.js` só se usa a escolha de golpes, a tabela de tipos e os seis adversários da análise
(`FOES`, `buildFoe`); as contas de luta dele não são mais usadas.

## De onde vêm os dados

- `data/arvores.xlsx`: a planilha das árvores (golpes de cada pacote, maestrias, caminho natural, golpes dos nós de status).
  **O site lê esta planilha toda vez que abre.** Para rebalancear, é só trocar este arquivo pela planilha nova
  (a mesma de `docs/remnant/arvores.xlsx` do jogo) e subir.
- `data/engine.json`: o resto, tirado do jogo: o desenho de cada árvore, as evoluções e as insígnias que pedem,
  status base, habilidades, golpes e TMs. Só precisa ser refeito se essas regras mudarem no jogo:

```bash
python3 tools/generate.py ../pokemon-remnant     # caminho do repositório do jogo
python3 tools/unique.py ../pokemon-remnant       # sempre depois: os textos e os números das maestrias
```

As contas dos status são as de `src/remnant_tree.c` (level 50, IV 31, sem EV), portadas em `js/engine.js`.

## Aba Selvagens

`js/wild.js` monta quem aparece em cada lugar (fica guardado no navegador) e exporta um texto para pôr no jogo. Os lugares, as
chances e o que há hoje vêm de `data/wild.json`; refazer quando os selvagens ou os mapas mudarem no jogo:

```bash
python3 tools/wild.py ../pokemon-remnant
```

## Ao publicar

Trocar o número do `?v=` em todos os arquivos de uma vez (o atual pelo seguinte), para o navegador não misturar um arquivo
antigo que ele guardou com os dados novos:

```bash
sed -i '' 's/?v=50"/?v=51"/g' index.html js/*.js
```

## Rodar no computador

```bash
python3 -m http.server 8000
```

e abrir http://localhost:8000.

## Sobre a senha

O site é estático (GitHub Pages): a senha só esconde a tela, não protege nada. Quem abrir o código consegue ver tudo.

### Tudo numa planilha do projeto

Dois cliques em `Abrir Remnant.command` (ou `python3 tools/planilha.py`) abrem o site no computador salvando em
`pokemon-remnant/docs/remnant/jogo.xlsx`: Selvagens, Pontos de árvore, Itens e TMs e Treinadores. O que muda no site vai para ela
sozinho; o que muda nela no Excel (coluna "Novo") entra no site quando a janela volta à frente. Com ela aberta no Excel o site
espera para salvar. `jogo_antes.xlsx` é a cópia de antes da última mudança feita fora do site. No site publicado não há planilha:
lá fica no navegador, com Exportar e Importar.

### Itens e TMs, Treinadores

Em cada lugar, "Difícil de obter" guarda o item, TM ou Mega Stone que fica atrás de uma HM (`HMS` em `js/items.js`, com o momento em
que cada uma sai no jogo; a mesma lista em `tools/planilha.py`). Sem HM escolhida, vale a que combinar com o lugar.

`js/items.js` e `js/trainers.js` mudam o que está no jogo e exportam só as mudanças. Tudo vem de `data/game.json`; refazer quando
os itens, as lojas ou os treinadores mudarem no jogo (a planilha é a de `remnant-ranking/equilibrio/tms_planilha.py`):

```
python3 tools/game.py ../pokemon-remnant ../pokemon-remnant/docs/remnant/tms.xlsx
```

A planilha só é precisa quando a lista de TMs muda; sem ela, as contas de cada TM ficam as que já estão em `data/game.json`.

Os líderes de ginásio da aba Batalha (`data/leaders.json`), sempre que o time ou a árvore de um líder mudar no jogo:

```
python3 tools/leaders.py ../pokemon-remnant
```

As três abas de montar o jogo só aparecem para quem entra com a senha do dono, que é outra. Quem já entrou com a senha comum troca
abrindo o site com `?jogo` no fim do endereço. Como a outra, ela só esconde a tela: os dados ficam públicos no repositório.

### Músicas

A aba Músicas também só aparece com a senha do dono. `js/musicas.js` toca as prévias de `musicas/` na ordem de `data/musicas.json`
e guarda os votos no navegador. Como o resto, os arquivos ficam públicos no repositório.
