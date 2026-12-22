const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

export function ticTacToeWinner(board) {
  return lines.find(([a,b,c]) => board[a] && board[a] === board[b] && board[a] === board[c])?.slice() ?? null;
}

export function ticTacToeMoves(random) {
  const board = Array(9).fill('');
  const moves = [];
  for (let i = 0; i < 9; i++) {
    const available = board.map((mark, index) => mark ? -1 : index).filter(index => index >= 0);
    const mark = i % 2 ? 'O' : 'X', opponent = mark === 'X' ? 'O' : 'X';
    const wins = token => available.find(index => {
      const candidate = board.slice();
      candidate[index] = token;
      return ticTacToeWinner(candidate);
    });
    const square = wins(mark) ?? wins(opponent) ?? available[Math.floor(random() * available.length)];
    board[square] = mark;
    const winning = ticTacToeWinner(board);
    moves.push({ board: board.slice(), mark, winning });
    if (winning) break;
  }
  return moves;
}

export const rockPaperScissorsWinner = (a, b) => a === b ? -1 : (a + 3 - b) % 3 === 1 ? 0 : 1;
export const invertTurns = turns => turns.slice().reverse().map(turn => ({ ...turn, direction: -turn.direction }));
