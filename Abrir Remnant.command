#!/bin/zsh -l
# Dois cliques: abre o site no computador, salvando em pokemon-remnant/docs/remnant/jogo.xlsx
cd "$(dirname "$0")"
URL="http://localhost:8123/?jogo"
if curl -s localhost:8123/planilha/quando | grep -q quando; then open "$URL"; exit; fi
(sleep 1; open "$URL") &
echo "Deixe esta janela aberta enquanto usa o site. Para parar, feche a janela."
python3 tools/planilha.py 8123
