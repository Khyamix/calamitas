# Calamitas Online

Montador de decks e mesa online para dois jogadores do LCG **Calamitas** (versão 0.5).

- Abra o site, digite um apelido e salve um deck em **Montar deck** (há um deck padrão por nação).
- Em **Partida**, um jogador cria a partida e manda o código de 4 letras; o outro entra com o código.
- Turnos, energia, ações, movimento, combate e invasão são automáticos. Reações, Armadilhas e textos ainda não programados têm botões de efeito manual.

Os decks ficam salvos no navegador de cada um (login anônimo). Para levar um deck a outro computador, use **Copiar código** e **Importar código**.

Arquivos: `engine.js` (regras do jogo), `rules.js` (regras de montagem), `app.js` (decks), `battle.js` (partida), `firebase-shim.js` + `firebase-config.js` (banco Firebase), `firestore.rules` (regras de segurança do banco).
