import test from 'node:test';
import assert from 'node:assert/strict';
import { Leaderboard } from '../src/leaderboard.js';
import { clipFade } from '../public/videoclips.js';
import { voicePresets } from '../src/voice-presets.js';
import { parseFollowers } from '../src/follower-import.js';
import { invertTurns, rockPaperScissorsWinner, ticTacToeMoves, ticTacToeWinner } from '../public/leisure-rules.js';
import { validateSettings } from '../public/settings.js';
import { scenes } from '../public/chaos-catalog.js';

test('efeitos gráficos são independentes e o espelho antigo não é reativado', () => {
  const legacy=validateSettings({graphics:{cinematic:true,antialias:false,ambientOcclusion:false}});
  assert.deepEqual(legacy.issues,[]);
  assert.equal(legacy.value.graphics.reflections,false);
  assert.equal(legacy.value.graphics.ambientOcclusion,false);
  assert.equal(legacy.value.graphics.bloom,true);
  assert.equal(legacy.value.graphics.antialias,false);
  const custom=validateSettings({graphics:{cinematic:true,bloom:false,reflections:true}});
  assert.equal(custom.value.graphics.bloom,false);
  assert.equal(custom.value.graphics.reflections,true);
});

test('o top 7 ordena doações e usa interações no desempate da sessão', () => {
  const board = new Leaderboard();
  board.enterRoom('live-1');
  for (let i = 0; i < 8; i++) board.interact({ id: 'user-' + i, name: 'Seguidor ' + i });
  const gift = (id, points) => board.addGift({
    user: { userId: id, nickname: 'Doador ' + id },
    gift: { diamondCount: points }
  });
  gift('first', 100);
  gift('second', 40);
  gift('third', 40);
  board.interact({ id: 'third', name: 'Terceiro', avatar: 'https://tiktokcdn.com/avatar.png' });
  const ranks = board.liveTop();
  assert.equal(ranks.length, 7);
  assert.deepEqual(ranks.slice(0, 3).map(row => row.id), ['first', 'third', 'second']);
  assert.equal(ranks[1].avatar, 'https://tiktokcdn.com/avatar.png');
  board.enterRoom('live-1');
  assert.equal(board.liveTop().length, 7);
  board.enterRoom('live-2');
  assert.deepEqual(board.liveTop(), []);
  assert.equal(board.totals().points, 180);
});

test('videoclipe desvanece nas duas pontas, inclusive quando é curto', () => {
  assert.equal(clipFade(0, 10), 0);
  assert.equal(clipFade(.65, 10), .5);
  assert.equal(clipFade(4, 10), 1);
  assert.ok(Math.abs(clipFade(9.35, 10) - .5) < 1e-9);
  assert.equal(clipFade(10, 10), 0);
  assert.equal(clipFade(.3, .6), 1);
});

test('os presets incluem falas fixas e as vozes possíveis de cenas com elenco variável', () => {
  const keys = new Set(voicePresets.map(({ actor, text }) => actor + ':' + text));
  assert.equal(keys.size, voicePresets.length);
  assert.ok(keys.has('chrono:Software atualizado. Agora eu empilho na versão mais recente!'));
  assert.ok(keys.has('mimi:' + scenes.argument.lines[0]));
  assert.ok(keys.has('byte:' + scenes.argument.lines[0]));
  assert.ok(!keys.has('thief:' + scenes.argument.lines[0]));
});

test('importa seguidores do arquivo TikTok e ignora a lista de perfis seguidos', () => {
  const data = { Activity: {
    'Following List': { Following: [{ Username: 'ignorar' }] },
    'Follower List': { FansList: [{ UserName: 'Ana' }, { Username: '@ana' }, { Username: 'bruno' }] }
  } };
  assert.deepEqual(parseFollowers(JSON.stringify(data)).map(user => user.userId), ['import-ana', 'import-bruno']);
  assert.deepEqual(parseFollowers('Date: 2026-03-01\nUsername: @carla\n@diego').map(user => user.uniqueId), ['carla', 'diego']);
});
test('os jogos de intervalo mantêm regras e ordem das jogadas', () => {
  assert.equal(rockPaperScissorsWinner(0, 2), 0);
  assert.equal(rockPaperScissorsWinner(2, 0), 1);
  assert.equal(rockPaperScissorsWinner(1, 1), -1);
  const moves = ticTacToeMoves(() => .2);
  assert.ok(moves.length >= 5 && moves.length <= 9);
  for (const [i, move] of moves.entries()) {
    assert.equal(move.board.filter(Boolean).length, i + 1);
    assert.deepEqual(move.winning, ticTacToeWinner(move.board));
    if (i < moves.length - 1) assert.equal(move.winning, null);
  }
  assert.deepEqual(invertTurns([{ axis: 'x', layer: 1, direction: 1 }, { axis: 'y', layer: 0, direction: -1 }]),
    [{ axis: 'y', layer: 0, direction: 1 }, { axis: 'x', layer: 1, direction: -1 }]);
});
