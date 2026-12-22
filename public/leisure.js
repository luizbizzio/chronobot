import { label } from './mode.js';
import * as THREE from '/vendor/three.module.js';
import { cube } from './factory.js';
import { resetPose, setFace } from './show.js';
import { ticTacToeMoves, rockPaperScissorsWinner, invertTurns } from './leisure-rules.js';
import { playGiftChime } from './speech.js';

const gameNames = { rps: 'Pedra, papel e tesoura', tic: 'Jogo da velha', rubik: 'Cubo mágico' };
const emojis = ['🪨', '📄', '✂️'];
const reaction = ['Calma, foi aquecimento.', 'Cadê o VAR da esteira?', 'O papel veio com garantia.'];
const axes = ['x', 'y', 'z'];
const step = .119;
const colors = ['#f6f3e2', '#ffd33e', '#38ca6e', '#448bff', '#ff5b62', '#ffa147'];

function makeCube(scene) {
  const holder = new THREE.Group();
  scene.add(holder);
  const pivot = new THREE.Group();
  holder.add(pivot);
  const dark = new THREE.MeshStandardMaterial({ color: '#24252c' });
  const stickers = colors.map(color => new THREE.MeshBasicMaterial({ color }));
  const body = new THREE.BoxGeometry(step * .91, step * .91, step * .91);
  const sticker = new THREE.PlaneGeometry(step * .72, step * .72);
  const cubies = [];
  for (const x of [-1,0,1]) for (const y of [-1,0,1]) for (const z of [-1,0,1]) {
    const object = new THREE.Mesh(body, dark);
    holder.add(object);
    const origin = new THREE.Vector3(x, y, z).multiplyScalar(step);
    for (const [index, axis] of axes.entries()) {
      const direction = Math.sign(origin[axis]);
      if (!direction) continue;
      const face = new THREE.Mesh(sticker, stickers[index * 2 + Number(direction > 0)]);
      face.position[axis] = direction * (step * .46);
      if (axis === 'x') face.rotation.y = direction * Math.PI / 2;
      if (axis === 'y') face.rotation.x = -direction * Math.PI / 2;
      if (axis === 'z' && direction < 0) face.rotation.y = Math.PI;
      object.add(face);
    }
    cubies.push({ object, origin });
  }
  let moving, active, completed;
  function finish() {
    if (!active) return;
    pivot.rotation[active.axis] = active.direction * Math.PI / 2;
    for (const object of moving) {
      holder.attach(object);
      object.position.set(...object.position.toArray().map(value => Math.round(value / step) * step));
    }
    pivot.rotation.set(0, 0, 0);
    completed = active;
    active = null;
  }
  return {
    holder,
    reset() {
      finish();
      completed = null;
      for (const { object, origin } of cubies) {
        object.position.copy(origin);
        object.quaternion.identity();
      }
    },
    turn(move, progress) {
      if (completed === move) return;
      if (active !== move) {
        finish();
        moving = cubies.map(cubie => cubie.object).filter(object => Math.round(object.position[move.axis] / step) === move.layer);
        for (const object of moving) pivot.attach(object);
        active = move;
      }
      pivot.rotation[move.axis] = move.direction * Math.PI / 2 * progress;
      if (progress >= 1) finish();
    },
    finish
  };
}

function makeBoard(scene, left, right) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 480, height: 480 });
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 1.46),
    new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  board.position.copy(left).lerp(right, .5);
  board.position.y = 1.12;
  board.position.z += .47;
  board.rotation.x = -.18;
  scene.add(board);
  return {
    board,
    draw(title, subtitle, state) {
      ctx.fillStyle = '#122632';
      ctx.fillRect(0,0,480,480);
      ctx.strokeStyle = '#4f8490';
      ctx.lineWidth = 6;
      ctx.strokeRect(5,5,470,470);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#bceeea';
      ctx.font = '700 34px system-ui';
      ctx.fillText(label(title),240,60,420);
      ctx.fillStyle = '#fff1c7';
      ctx.font = '700 32px system-ui';
      ctx.fillText(label(subtitle),240, state ? 444 : 275,420);
      if (state) {
        for (const edge of [184, 296]) {
          ctx.fillStyle = '#52717d';
          ctx.fillRect(edge,80,4,336);
          ctx.fillRect(72,edge + 8,336,4);
        }
        ctx.font = '700 72px system-ui';
        state.board.forEach((mark, i) => {
          ctx.fillStyle = state.winning?.includes(i) ? '#ffdc78' : mark === 'X' ? '#78f3ff' : '#b8f084';
          ctx.fillText(mark,128 + (i % 3) * 112,163 + Math.floor(i / 3) * 112);
        });
      }
      map.needsUpdate = true;
    }
  };
}

export function createLeisure(scene, assistants, random = Math.random) {
  const { board, draw } = makeBoard(scene, ...assistants.map(robot => robot.group.position));
  const toy = makeCube(scene);
  const plinth = cube(scene, new THREE.MeshStandardMaterial({ color: '#334b55' }),
    board.position.x, .18, board.position.z - .18, 1.24, .36, .65);
  board.visible = plinth.visible = toy.holder.visible = false;
  const ease = THREE.MathUtils.smoothstep;
  const yaws = assistants.map(robot => robot.group.rotation.y);
  let current, last;
  const recentGames=[];

  function stop() {
    if (!current) return;
    for (const robot of current.actors) {
      resetPose(robot);
      setFace(robot, null);
      robot.group.rotation.y = yaws[assistants.indexOf(robot)];
      robot.state = 'IDLE';
    }
    toy.finish();
    board.visible = plinth.visible = toy.holder.visible = false;
    current = null;
  }

  function start(poll,selected) {
    const available=Object.keys(gameNames).filter(id=>id!==last);
    const weights=available.map(id=>1/(1+recentGames.filter(game=>game===id).length**2));
    let lottery=random()*weights.reduce((sum,weight)=>sum+weight,0), choice=available.at(-1);
    for(let i=0;i<available.length;i++){lottery-=weights[i];if(lottery<0){choice=available[i];break;}}
    const id = selected && Object.hasOwn(gameNames,selected) ? selected : poll ? 'rps' : choice;
    last = id;
    recentGames.push(id);if(recentGames.length>8)recentGames.shift();
    const actors = id === 'rubik' ? [assistants[Math.floor(random() * assistants.length)]] : assistants;
    const game = current = { id, definition: { name: gameNames[id] }, actors, frames: actors, priority: 59, front: .13,
      time: 0, beat: -1, duration: 12, manual:Boolean(selected), pollId:poll?.id, focus:(id === 'rubik' ? toy.holder : board).position };
    if (id === 'rps') {
      game.rounds = Array.from({ length: 3 }, () => [Math.floor(random() * 3), Math.floor(random() * 3)]);
      if (poll) game.rounds[0][1]=poll.move;
      game.scores = [0, 0];
      game.duration = 12.3;
    } else if (id === 'tic') {
      game.moves = ticTacToeMoves(random);
      game.duration = 1.7 + game.moves.length * 1.06 + 2.4;
    } else {
      const scramble = Array.from({ length: 6 }, (_, i) => ({
        axis: axes[i % 3], layer: Math.floor(random() * 3) - 1, direction: random() < .5 ? -1 : 1
      }));
      toy.reset();
      toy.holder.position.copy(actors[0].group.position).add(new THREE.Vector3(0, 1.05, .55));
      toy.holder.rotation.set(.34, .55, .08);
      for (const turn of scramble) toy.turn(turn, 1);
      toy.holder.visible = true;
      game.turns = invertTurns(scramble);
      game.duration = 11.5;
    }
    board.visible = plinth.visible = id !== 'rubik';
    if (board.visible) draw(gameNames[id], poll ? 'O chat joga pelo Bip' : id === 'tic' ? 'Byte × Bip' : 'Melhor de três',
      id === 'tic' ? { board: [] } : null);
  }

  function update(dt) {
    if (!current) return false;
    const game = current;
    game.time += dt;
    if (game.time >= game.duration) { stop(); return false; }
    const time = game.time;
    for (const [i, robot] of game.actors.entries()) {
      resetPose(robot);
      robot.group.rotation.y = game.id === 'rubik' ? .07 : i ? -.39 : .39;
      robot.state = 'INTERACTING';
      robot.head.rotation.x = game.id === 'rubik' ? .27 : .07 + .07 * Math.sin(time * 3 + i);
      const { arm, elbow } = robot.limbs[i % 2];
      arm.rotation.x = -.48;
      elbow.rotation.x = -.45;
    }
    if (game.id === 'rps') {
      const round = Math.min(2, Math.floor(time / 3.65));
      const local = time - round * 3.65;
      const shown = local >= 1.35;
      const picks = game.rounds[round];
      const winner = rockPaperScissorsWinner(...picks);
      const count = Math.sin(local*Math.PI/.45)**2*(1-ease(local,1.2,1.35));
      const reveal = ease(local,1.3,1.49)*(1-ease(local,2,2.45));
      const payoff = ease(local,2,2.25)*(1-ease(local,3.0,3.4));
      for (const [i,robot] of game.actors.entries()) {
        const {arm,elbow} = robot.limbs[i%2];
        arm.rotation.x -= count*.52+reveal*.8;
        elbow.rotation.x -= count*.63;
        robot.head.rotation.y = (i ? -.37 : .37)*(1-reveal);
        robot.body.position.y = (winner===i ? .13*Math.sin(local*12)**2 : -.048)*payoff;
        robot.head.rotation.z = (winner===i ? .24 : -.23)*payoff;
        setFace(robot, local>2.12 ? winner===i ? ':D' : winner<0 ? '-_-' : 'T_T' : shown ? emojis[picks[i]] : null);
      }
      if (shown && game.beat !== round) {
        game.beat = round;
        if (winner >= 0) game.scores[winner]++;
        playGiftChime(winner<0 ? 'slip' : 'laser',.28);
        draw('Byte ' + game.scores[0] + ' × ' + game.scores[1] + ' Bip',
          winner < 0 ? 'Empate. Culpa do Wi-Fi.' : reaction[round]);
      }
    } else if (game.id === 'tic') {
      const index = Math.min(game.moves.length - 1, Math.floor((time - 1.7) / 1.06));
      const placement = time - 1.7 - index*1.06;
      if (index>=0) {
        const move=game.moves[index];
        const active=move.mark==='X' ? 0 : 1;
        const point=ease(placement,0,.16)*(1-ease(placement,.38,.79));
        for (const [i,robot] of game.actors.entries()) {
          robot.head.rotation.y=(i ? -.3 : .3);
          robot.head.rotation.x+=i===active ? .16*point : .07;
          if (i===active) {
            robot.limbs[i].arm.rotation.x-=.85*point;
            robot.limbs[i].elbow.rotation.x-=.37*point;
            robot.body.rotation.x+=.14*point;
          }
        }
      }
      if (index >= 0 && game.beat !== index) {
        game.beat = index;
        const move = game.moves[index];
        draw(gameNames.tic, move.winning ? (move.mark === 'X' ? 'Byte venceu' : 'Bip venceu') :
          index === game.moves.length - 1 ? 'Empate. Dois gênios.' : 'Vez de ' + (move.mark === 'X' ? 'Bip' : 'Byte'), move);
        setFace(game.actors[0], move.winning && move.mark === 'X' ? ':D' : 'X');
        setFace(game.actors[1], move.winning && move.mark === 'O' ? ':D' : 'O');
      }
    } else {
      const turnTime = Math.max(0, time - 1.1) / 1.3;
      const index = Math.floor(turnTime);
      const done=index>=game.turns.length;
      const progress=ease(turnTime%1,.05,.88);
      if (done) toy.finish();
      else toy.turn(game.turns[index],progress);
      const robot=game.actors[0];
      const swivel=done ? 0 : Math.sin(progress*Math.PI);
      const solved=ease(turnTime,game.turns.length,game.turns.length+.65);
      toy.holder.position.y=1.05+solved*.36+swivel*.05;
      toy.holder.rotation.z=.08+swivel*.16;
      setFace(robot, done ? '😎' : time < 1.1 ? '🤨' : null);
      for (const [i,{arm,elbow}] of robot.limbs.entries()) {
        arm.rotation.x=-.78-solved*.48-swivel*(i===index%2 ? .38 : .08);
        elbow.rotation.x=-.51-swivel*.31;
      }
    }
    return true;
  }

  return { start, stop, update, has: robot => current?.actors.includes(robot), get current() { return current; } };
}
