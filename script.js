/**
 * CHESS CHALLENGE ARENA - CORE ENGINE
 * Full Rules, Minimax AI with Alpha-Beta, Piece-Square Tables
 */

const game = new Chess();
let state = {
    points: 0,
    unlockedLevels: 1,
    wins: 0,
    losses: 0,
    hasTrophy: false,
    currentLevel: 1
};

const levels = [
    { id: 1, name: "Novice", reward: 100, depth: 1 },
    { id: 2, name: "Apprentice", reward: 150, depth: 1 },
    { id: 3, name: "Squire", reward: 200, depth: 2 },
    { id: 4, name: "Warrior", reward: 250, depth: 2 },
    { id: 5, name: "Knight", reward: 300, depth: 3 },
    { id: 6, name: "Commander", reward: 350, depth: 3 },
    { id: 7, name: "Strategist", reward: 400, depth: 4 },
    { id: 8, name: "Master", reward: 450, depth: 4 },
    { id: 9, name: "Grandmaster", reward: 500, depth: 5 },
    { id: 10, name: "Legend", reward: 1000, depth: 5 }
];

let selectedSquare = null;
let pendingPromotion = null;
let isAnimating = false; // Prevents clicking while pieces are sliding
let userColor = 'w'; // Default
let tempSelectedLevel = 1;
const displayPieceValues = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// --- AUDIO ASSETS ---
const sounds = {
    move: new Audio('https://lichess.org/assets/sound/standard/Move.ogg'),
    capture: new Audio('https://lichess.org/assets/sound/standard/Capture.ogg'),
    check: new Audio('https://lichess.org/assets/sound/standard/Check.ogg'),
    gameover: new Audio('https://lichess.org/assets/sound/standard/GenericNotify.ogg'),
    promote: new Audio('https://lichess.org/assets/sound/standard/Scream.ogg')
};
let isMuted = false;

function playSfx(type) {
    if (isMuted) return;
    sounds[type].currentTime = 0;
    sounds[type].play().catch(() => {});
}

function toggleMute() {
    isMuted = !isMuted;
    const icon = document.getElementById('mute-icon');
    icon.className = isMuted ? 'fas fa-volume-mute' : 'fas fa-volume-up';
    icon.style.color = isMuted ? '#666' : 'var(--gold)';
}

// --- INITIALIZATION ---
window.onload = () => {
    const saved = localStorage.getItem('chessArenaState');
    if (saved) state = JSON.parse(saved);
    updateUI();
    navigateTo('home-screen');
};

function navigateTo(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
    if (screenId === 'level-screen') renderLevelSelection();
    if (screenId === 'rewards-screen') renderStats();
    if (screenId === 'home-screen') {
        document.getElementById('home-trophy-display').classList.toggle('hidden', !state.hasTrophy);
    }
}

// --- STATE MANAGEMENT ---
function saveState() {
    localStorage.setItem('chessArenaState', JSON.stringify(state));
    updateUI();
}

function updateUI() {
    document.getElementById('stat-points').innerText = state.points;
    document.getElementById('game-total-points').innerText = state.points;
}

function confirmReset() {
    if (confirm("Reset all levels and points? This cannot be undone.")) {
        localStorage.clear();
        location.reload();
    }
}

// --- BOARD RENDERING ---
function renderBoard() {
    const boardEl = document.getElementById('chess-board');
    boardEl.innerHTML = '';
    const board = game.board();

    // Logic to flip the board: 
    // If user is White: Rows 0 to 7 (Rank 8 to 1)
    // If user is Black: Rows 7 to 0 (Rank 1 to 8)
    const range = userColor === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

    for (let r of range) {
        // If user is Black, flip the column order too (a to h vs h to a)
        const colRange = userColor === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
        for (let c of colRange) {
            const squareName = String.fromCharCode(97 + c) + (8 - r);
            const square = document.createElement('div');
            square.className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
            square.dataset.square = squareName;

            const piece = board[r][c];
            if (piece) {
                const img = document.createElement('img');
                img.src = `https://upload.wikimedia.org/wikipedia/commons/${getPieceAsset(piece)}`;
                img.className = 'piece';
                square.appendChild(img);
            }

            if (selectedSquare === squareName) square.classList.add('selected');

            square.onclick = () => onSquareClick(squareName);
            boardEl.appendChild(square);
        }
    }
    highlightLegalMoves();
}

function getPieceAsset(p) {
    const assets = {
        'wp': '4/45/Chess_plt45.svg', 'wr': '7/72/Chess_rlt45.svg', 'wn': '7/70/Chess_nlt45.svg',
        'wb': 'b/b1/Chess_blt45.svg', 'wq': '1/15/Chess_qlt45.svg', 'wk': '4/42/Chess_klt45.svg',
        'bp': 'c/c7/Chess_pdt45.svg', 'br': 'f/ff/Chess_rdt45.svg', 'bn': 'e/ef/Chess_ndt45.svg',
        'bb': '9/98/Chess_bdt45.svg', 'bq': '4/47/Chess_qdt45.svg', 'bk': 'f/f0/Chess_kdt45.svg'
    };
    return assets[p.color + p.type];
}

function highlightLegalMoves() {
    if (!selectedSquare) return;
    const moves = game.moves({ square: selectedSquare, verbose: true });
    moves.forEach(m => {
        const sq = document.querySelector(`[data-square="${m.to}"]`);
        if (sq) sq.classList.add('legal-hint');
    });
}

// --- GAME LOGIC ---
function onSquareClick(square) {
    if (game.game_over() || game.turn() !== userColor || isAnimating) return;

    if (selectedSquare) {
        // Handle Promotion Check
        const piece = game.get(selectedSquare);
        if (piece && piece.type === 'p' && (square[1] === '8' || square[1] === '1')) {
            const moves = game.moves({ square: selectedSquare, verbose: true });
            if (moves.some(m => m.to === square)) {
                pendingPromotion = { from: selectedSquare, to: square };
                document.getElementById('promotion-overlay').style.display = 'flex';
                return;
            }
        }

        const moveAttempt = { from: selectedSquare, to: square, promotion: 'q' };
        const move = game.move(moveAttempt);
        if (move) {
            game.undo(); 
            animateMove(move.from, move.to, () => {
                game.move(moveAttempt);
                selectedSquare = null;
                afterMove();
            });
        } else {
            selectedSquare = (game.get(square)?.color === userColor) ? square : null;
            renderBoard();
        }
    } else {
        const piece = game.get(square);
        if (piece && piece.color === userColor) {
            selectedSquare = square;
            renderBoard();
        }
    }
}

function selectPromotion(type) {
    const moveAttempt = { ...pendingPromotion, promotion: type };
    game.move(moveAttempt);
    game.undo();
    document.getElementById('promotion-overlay').style.display = 'none';
    
    animateMove(moveAttempt.from, moveAttempt.to, () => {
        game.move(moveAttempt);
        pendingPromotion = null;
        selectedSquare = null;
        playSfx('promote');
        afterMove();
    });
}

function animateMove(from, to, callback) {
    if (isAnimating) return;
    isAnimating = true;

    const fromSq = document.querySelector(`[data-square="${from}"]`);
    const toSq = document.querySelector(`[data-square="${to}"]`);
    const pieceImg = fromSq ? fromSq.querySelector('.piece') : null;
    
    const isCapture = game.get(to) !== null;
    
    // Play sound the moment the slide starts
    playSfx(isCapture ? 'capture' : 'move');

    if (!pieceImg) {
        isAnimating = false;
        return callback();
    }

    const fromRect = fromSq.getBoundingClientRect();
    const toRect = toSq.getBoundingClientRect();
    const dx = toRect.left - fromRect.left;
    const dy = toRect.top - fromRect.top;

    // Use a slightly faster transition for a "snappy" feel
    pieceImg.style.transition = "transform 0.25s cubic-bezier(0.2, 0, 0.2, 1)";
    pieceImg.style.transform = `translate(${dx}px, ${dy}px)`;
    pieceImg.style.zIndex = "1000";

    setTimeout(() => {
        pieceImg.style.transform = '';
        isAnimating = false;
        
        // Execute the callback which now includes UI updates per the engine
        callback(); 
        
    }, 250); // Matches the 0.25s transition
}

function afterMove() {
    updateCapturedPieces();
    updateMoveHistory();
    if (game.in_check()) playSfx('check');

    renderBoard();
    updateStatus();
    
    if (game.game_over()) return handleGameOver();
    
    if (game.turn() !== userColor) {
        document.getElementById('turn-indicator').innerText = "AI is thinking...";
        setTimeout(makeAIMove, 500);
    }
}

function updateMoveHistory() {
    const history = game.history({ verbose: true });
    const log = document.getElementById('move-history');
    log.innerHTML = '';

    for (let i = 0; i < history.length; i += 2) {
        const row = document.createElement('div');
        row.className = 'history-row';
        
        const createMoveHTML = (m) => {
            if(!m) return '';
            const icon = `https://upload.wikimedia.org/wikipedia/commons/${getPieceAsset({color: m.color, type: m.piece})}`;
            return `<div class="move-item">
                        <img src="${icon}" class="history-icon" style="width:16px; height:16px; object-fit:contain;">
                        <span>${m.san}</span>
                    </div>`;
        };

        row.innerHTML = `<span class="turn-num">${Math.floor(i/2)+1}.</span>
                         ${createMoveHTML(history[i])}
                         ${createMoveHTML(history[i+1])}`;
        log.appendChild(row);
    }
    log.scrollTop = log.scrollHeight;
}

function updateCapturedPieces() {
    const history = game.history({ verbose: true });
    const whiteCaptures = []; 
    const blackCaptures = []; 

    history.forEach(move => {
        if (move.captured) {
            const capturedPiece = {
                type: move.captured,
                color: move.color === 'w' ? 'b' : 'w' // The color of the piece that DIED
            };
            
            if (move.color === 'w') {
                whiteCaptures.push(capturedPiece);
            } else {
                blackCaptures.push(capturedPiece);
            }
        }
    });

    const sorter = (a, b) => displayPieceValues[a.type] - displayPieceValues[b.type];
    whiteCaptures.sort(sorter);
    blackCaptures.sort(sorter);

    renderCaptureBin('captured-by-white', whiteCaptures);
    renderCaptureBin('captured-by-black', blackCaptures);
}

function renderCaptureBin(elementId, pieces) {
    const container = document.getElementById(elementId);
    if (!container) return; // safety
    const strip = container.querySelector('.piece-strip');
    const scoreDisplay = container.querySelector('.material-score');
    if (!strip) return;
    strip.innerHTML = '';

    let totalValue = 0;
    pieces.forEach(p => {
        const img = document.createElement('img');
        img.src = `https://upload.wikimedia.org/wikipedia/commons/${getPieceAsset(p)}`;
        img.className = `captured-icon ${p.color === 'b' ? 'black-piece' : 'white-piece'}`;
        strip.appendChild(img);
        totalValue += (displayPieceValues[p.type] || 0);
    });

    if (scoreDisplay) scoreDisplay.innerText = totalValue > 0 ? `+${totalValue}` : '';
}

function makeAIMove() {
    const move = getBestMove(game, levels[state.currentLevel - 1].depth);
    if (!move) return;
    
    // We pass a specific callback to animateMove to refresh the bins
    animateMove(move.from, move.to, () => {
        game.move(move); // Logic move
        renderBoard();   // Board refresh
        updateStatus();  // Check/Turn refresh
        
        // CRITICAL: Refresh the Capture Bins and History IMMEDIATELY after AI lands
        updateCapturedPieces(); 
        updateMoveHistory();
        
        if (game.in_check()) playSfx('check');
        
        if (game.game_over()) handleGameOver();
        else if (game.turn() !== userColor) {
            setTimeout(makeAIMove, 500);
        }
    });
}

function updateStatus() {
    const turn = game.turn() === userColor ? 'Your Turn' : 'AI Thinking...';
    document.getElementById('turn-indicator').innerText = game.in_check() ? `CHECK! ${turn}` : turn;
}

// --- AI ENGINE (Minimax + Alpha-Beta) ---
const pieceValues = { p: 10, n: 30, b: 30, r: 50, q: 90, k: 900 };

function getBestMove(game, depth) {
    const moves = game.moves();
    if (state.currentLevel === 1) return moves[Math.floor(Math.random() * moves.length)];
    
    let bestMove = null;
    let bestValue = -Infinity;

    moves.sort(() => Math.random() - 0.5); // Randomize same-value moves

    for (const move of moves) {
        game.move(move);
        let boardValue = -minimax(depth - 1, game, -Infinity, Infinity, false);
        game.undo();
        if (boardValue > bestValue) {
            bestValue = boardValue;
            bestMove = move;
        }
    }
    return bestMove;
}

function minimax(depth, game, alpha, beta, isMax) {
    if (depth === 0) return evaluateBoard(game.board());

    const moves = game.moves();
    if (isMax) {
        let maxEval = -Infinity;
        for (const move of moves) {
            game.move(move);
            maxEval = Math.max(maxEval, minimax(depth - 1, game, alpha, beta, false));
            game.undo();
            alpha = Math.max(alpha, maxEval);
            if (beta <= alpha) break;
        }
        return maxEval;
    } else {
        let minEval = Infinity;
        for (const move of moves) {
            game.move(move);
            minEval = Math.min(minEval, minimax(depth - 1, game, alpha, beta, true));
            game.undo();
            beta = Math.min(beta, minEval);
            if (beta <= alpha) break;
        }
        return minEval;
    }
}

function evaluateBoard(board) {
    let total = 0;
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const p = board[r][c];
            if (p) {
                let val = pieceValues[p.type];
                // Position bonus (center control)
                if (p.type === 'p') val += (p.color === 'w' ? (7 - r) : r); 
                total += (p.color === 'w' ? val : -val);
            }
        }
    }
    return game.turn() === 'w' ? total : -total;
}

// --- PROGRESSION & REWARDS ---
function handleGameOver() {
    playSfx('gameover');
    let title, desc, win = false;
    const lvl = levels[state.currentLevel - 1];

    if (game.in_checkmate()) {
        if (game.turn() !== userColor) { // User just moved and mated the AI
            win = true;
            title = "Congratulations! 🏆";
            desc = `Masterful play! You crushed the ${lvl.name}.`;
            state.points += lvl.reward;
            state.wins++;
            if (state.currentLevel === state.unlockedLevels && state.unlockedLevels < 10) {
                state.unlockedLevels++;
            }
            if (state.currentLevel === 10) state.hasTrophy = true;
        } else {
            title = "Checkmate! 💀";
            desc = `The ${lvl.name} was too strong this time. You lost 10% points. ♟️`;
            applyLossPenalty();
        }
    } else {
        title = "Stalemate! 🤝";
        desc = "A perfect draw. No points lost, no points gained.";
    }

    saveState();
    showModal(title, desc, win ? `+${lvl.reward} Pts` : "-10% Pts");
}

function applyLossPenalty() {
    state.losses++;
    state.points = Math.floor(state.points * 0.9);
    if (state.currentLevel > 1) state.currentLevel--;
}

function showModal(title, desc, rewardText) {
    document.getElementById('modal-title').innerText = title;
    document.getElementById('modal-desc').innerText = desc;
    document.getElementById('modal-reward-box').innerText = rewardText;
    document.getElementById('modal-overlay').style.display = 'flex';
}

function closeModal() {
    document.getElementById('modal-overlay').style.display = 'none';
    navigateTo('level-screen');
}

function renderLevelSelection() {
    const grid = document.getElementById('level-grid');
    grid.innerHTML = '';
    levels.forEach(l => {
        const isUnlocked = l.id <= state.unlockedLevels;
        const card = document.createElement('div');
        card.className = `level-card ${isUnlocked ? 'unlocked' : 'locked'}`;
        card.innerHTML = `
            <i class="fas ${isUnlocked ? (l.id === 10 ? 'fa-crown gold' : 'fa-chess-knight') : 'fa-lock'}"></i>
            <h3>Level ${l.id}</h3>
            <p>${l.name}</p>
            <small>${l.reward} Pts</small>
        `;
        if (isUnlocked) card.onclick = () => startLevel(l.id);
        grid.appendChild(card);
    });
}

function startLevel(id) {
    tempSelectedLevel = id;
    document.getElementById('color-overlay').style.display = 'flex';
}

function finalizeGameStart(color) {
    userColor = color;
    state.currentLevel = tempSelectedLevel;
    const lvl = levels[state.currentLevel - 1];
    
    document.getElementById('color-overlay').style.display = 'none';
    document.getElementById('game-lvl-num').innerText = state.currentLevel;
    document.getElementById('game-ai-name').innerText = lvl.name;
    document.getElementById('game-potential-points').innerText = lvl.reward;
    document.getElementById('move-history').innerHTML = '';
    
    game.reset();
    selectedSquare = null;
    isAnimating = false;
    
    updateCapturedPieces();

    navigateTo('game-screen');
    renderBoard();

    if (userColor === 'b') {
        document.getElementById('turn-indicator').innerText = "AI is thinking (White)...";
        setTimeout(makeAIMove, 800);
    } else {
        document.getElementById('turn-indicator').innerText = "Your Turn (White)";
    }
}

function restartCurrentMatch() {
    if(confirm("Restart this match?")) startLevel(state.currentLevel);
}

function renderStats() {
    document.getElementById('stat-unlocked').innerText = `${state.unlockedLevels}/5`;
    document.getElementById('stat-wins').innerText = state.wins;
    document.getElementById('stat-losses').innerText = state.losses;
    const trophy = document.getElementById('big-trophy');
    if (state.hasTrophy) trophy.classList.remove('locked');
}
