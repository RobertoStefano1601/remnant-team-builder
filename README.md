# Pokémon Remnant · Team Builder

Um site simples para montar o time do Pokémon Remnant fora do jogo: escolher os Pokémon, distribuir os pontos nas árvores
(as mesmas do jogo, nó por nó), escolher natureza, habilidade e os 4 golpes, e exportar ou importar o time.

![prévia](docs/preview.jpg)

## Como usar

1. Entre com a senha.
2. Escolha as insígnias (ou "Liga vencida") e os pontos das lutas: isso decide quantos pontos cada Pokémon tem e o que abre.
   Para líder de ginásio: escolha "Líder do ginásio" de 1 a 8. O líder N abre na árvore o que pede até N insígnias
   e tem 1 ponto a mais do que o jogador que chega (com N-1 insígnias) tem sem grind, só com os pontos das insígnias
   (ginásio 1: 4 pontos, ginásio 8: 13).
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

## X1

A aba X1 (`js/x1.js`) põe o Pokémon escolhido na lista do time contra qualquer forma, megas incluídas, com uma
montagem pronta: 600 lutas, uma escrita, e uma turno a turno em que a pessoa escolhe os golpes. O adversário recebe os mesmos pontos
e insígnias de quem joga. A luta segue as contas de dano do jogo (peso, velocidade, MASTERY, classe e habilidade). As montagens ficam em `data/ranking.json`, que precisa ser refeito quando as árvores ou as
maestrias mudarem (se `trees` não bater com o do jogo, a aba avisa e não luta).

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

## Ao publicar

Trocar o número do `?v=` nos três arquivos de uma vez (o atual pelo seguinte), para o navegador não misturar um arquivo
antigo que ele guardou com os dados novos:

```bash
sed -i '' 's/?v=38"/?v=39"/g' index.html js/app.js js/battle.js
```

## Rodar no computador

```bash
python3 -m http.server 8000
```

e abrir http://localhost:8000.

## Sobre a senha

O site é estático (GitHub Pages): a senha só esconde a tela, não protege nada. Quem abrir o código consegue ver tudo.
