const GRID_COLUMNS = 6;
const GRID_ROWS = 5;
const BET_AMOUNT = 1;
const FEATURE_BUY_COST = 100;
const FREE_SPINS_INITIAL = 10;
const FREE_SPINS_EXTRA = 5;

const SYMBOL_CONFIG = [
    { key: 'banana', icon: '🍌', displayName: 'Banana', type: 'high', weight: 8, payouts: { 8: 3, 10: 8, 12: 20 } },
    { key: 'grape', icon: '🍇', displayName: 'Grape', type: 'high', weight: 7, payouts: { 8: 4, 10: 10, 12: 25 } },
    { key: 'watermelon', icon: '🍉', displayName: 'Watermelon', type: 'high', weight: 6, payouts: { 8: 6, 10: 15, 12: 30 } },
    { key: 'cherry', icon: '🍒', displayName: 'Cherry', type: 'high', weight: 6, payouts: { 8: 8, 10: 20, 12: 40 } },
    { key: 'apple', icon: '🍏', displayName: 'Apple', type: 'high', weight: 5, payouts: { 8: 10, 10: 25, 12: 50 } },
    { key: 'orange', icon: '🍊', displayName: 'Orange Slice', type: 'high', weight: 4, payouts: { 8: 15, 10: 60, 12: 200 } },
    { key: 'blueCandy', icon: '🟦', displayName: 'Blue Candy', type: 'low', weight: 11, payouts: { 8: 1, 10: 2, 12: 6 } },
    { key: 'greenCandy', icon: '🟩', displayName: 'Green Candy', type: 'low', weight: 11, payouts: { 8: 1.5, 10: 3, 12: 7 } },
    { key: 'redCandy', icon: '🟥', displayName: 'Red Candy', type: 'low', weight: 10, payouts: { 8: 2, 10: 4.5, 12: 10 } },
    { key: 'purpleCandy', icon: '🟪', displayName: 'Purple Candy', type: 'low', weight: 9, payouts: { 8: 3, 10: 6, 12: 12 } },
    { key: 'scatter', icon: '🍭', displayName: 'Lollipop Scatter', type: 'scatter', weight: 2 },
    {
        key: 'bomb',
        displayName: 'Sugar Bomb',
        type: 'bomb',
        weight: 3,
        multipliers: [2, 3, 4, 5, 8, 10, 12, 15, 20, 25, 50, 100],
    },
];

const gameBoard = document.getElementById('game-board');
const spinButton = document.getElementById('spin-button');
const featureBuyButton = document.getElementById('feature-buy-button');
const scoreDisplay = document.getElementById('score');
const balanceDisplay = document.getElementById('balance');
const multiplierDisplay = document.getElementById('multiplier');
const freeSpinsDisplay = document.getElementById('free-spins');
const startButton = document.getElementById('start-button');
const startScreen = document.getElementById('start-screen');
const gameContainer = document.getElementById('game-container');
const messageBanner = document.getElementById('message-banner');
const spinSound = document.getElementById('spin-sound');
const winSound = document.getElementById('win-sound');
const boardRegion = document.querySelector('.board-region');

const symbolLookup = SYMBOL_CONFIG.reduce((lookup, definition) => {
    lookup[definition.key] = definition;
    return lookup;
}, {});

const baseSymbolPool = createSymbolPool(false);
const freeSpinSymbolPool = createSymbolPool(true);

let score = 0;
let balance = 100;
let isTumbling = false;
let isInFreeSpin = false;
let freeSpinsLeft = 0;
let currentMultiplier = 0;
let scatterAwardedThisSpin = false;
let messageTimeout = null;
let spinTransitionTimeout = null;
let bonusFlashTimeout = null;

startButton.addEventListener('click', handleGameStart);
spinButton.addEventListener('click', spin);
featureBuyButton.addEventListener('click', buyFeature);

function handleGameStart() {
    startScreen.classList.add('is-hidden');
    gameContainer.classList.remove('is-hidden');
    populateBoard(baseSymbolPool);
    setControlsDisabled(false);
    showMessage('Good luck! Let the candy rain begin!');
}

function spin() {
    if (isTumbling) {
        return;
    }

    if (!isInFreeSpin && balance < BET_AMOUNT) {
        showMessage('Not enough balance! Chase a few more wins first.');
        return;
    }

    isTumbling = true;
    scatterAwardedThisSpin = false;
    currentMultiplier = 0;
    setControlsDisabled(true);
    triggerSpinTransition();

    if (isInFreeSpin) {
        freeSpinsLeft = Math.max(freeSpinsLeft - 1, 0);
    } else {
        balance = roundToTwo(balance - BET_AMOUNT);
    }

    playSound(spinSound);
    populateBoard(isInFreeSpin ? freeSpinSymbolPool : baseSymbolPool);
    updateDisplay();
    checkWinAndTumble();
}

function buyFeature() {
    if (isTumbling || isInFreeSpin) {
        return;
    }

    if (balance < FEATURE_BUY_COST) {
        showMessage('Not enough balance to buy the bonus!');
        return;
    }

    balance = roundToTwo(balance - FEATURE_BUY_COST);
    startFreeSpin(FREE_SPINS_INITIAL);
    updateDisplay();
    spin();
}

function createSymbolPool(includeBombs) {
    const pool = [];
    SYMBOL_CONFIG.forEach(definition => {
        if (definition.type === 'bomb' && !includeBombs) {
            return;
        }
        const weight = definition.weight ?? 1;
        for (let i = 0; i < weight; i += 1) {
            pool.push(definition.key);
        }
    });
    return pool;
}

function populateBoard(pool) {
    gameBoard.innerHTML = '';
    const totalCells = GRID_COLUMNS * GRID_ROWS;
    for (let i = 0; i < totalCells; i += 1) {
        const symbolKey = pool[Math.floor(Math.random() * pool.length)];
        const symbolElement = createSymbolElement(symbolKey);
        gameBoard.appendChild(symbolElement);
        requestAnimationFrame(() => {
            symbolElement.classList.remove('symbol--enter');
        });
    }
}

function createSymbolElement(symbolKey) {
    const definition = symbolLookup[symbolKey];
    const symbol = document.createElement('div');
    symbol.classList.add('symbol', `symbol--${symbolKey}`, 'symbol--enter');
    symbol.dataset.symbolKey = symbolKey;
    symbol.style.animationDelay = `${Math.random() * 2.5}s`;
    if (definition.displayName) {
        symbol.title = definition.displayName;
        symbol.setAttribute('aria-label', definition.displayName);
    }

    const label = document.createElement('span');
    label.classList.add('symbol__label');

    if (definition.type === 'bomb') {
        const randomMultiplier = definition.multipliers[Math.floor(Math.random() * definition.multipliers.length)];
        label.textContent = `x${randomMultiplier}`;
        symbol.dataset.multiplier = String(randomMultiplier);
        symbol.title = `Multiplier Bomb x${randomMultiplier}`;
        symbol.setAttribute('aria-label', `Multiplier Bomb x${randomMultiplier}`);
    } else {
        const icon = definition.icon || definition.displayName?.charAt(0) || '?';
        label.textContent = icon;
    }

    symbol.appendChild(label);
    return symbol;
}

async function checkWinAndTumble() {
    const { winningSymbols, baseWin, scatterCount, multiplierBonus, bombs } = checkWin();
    currentMultiplier = multiplierBonus;
    updateDisplay();

    if (baseWin > 0) {
        const appliedMultiplier = multiplierBonus > 0 ? multiplierBonus : 1;
        const totalWin = roundToTwo(baseWin * appliedMultiplier);

        playSound(winSound);
        showMessage(
            appliedMultiplier > 1
                ? `Multiplier! x${appliedMultiplier} boosts you to ${formatNumber(totalWin)}!`
                : `You won ${formatNumber(totalWin)}!`
        );

        score = roundToTwo(score + totalWin);
        balance = roundToTwo(balance + totalWin);
        updateDisplay();

        const symbolsToRemove = winningSymbols.concat(bombs);
        await tumble(symbolsToRemove);
        await checkWinAndTumble();
        return;
    }

    if (scatterCount >= 4 && !scatterAwardedThisSpin) {
        scatterAwardedThisSpin = true;
        const awardedSpins = isInFreeSpin ? FREE_SPINS_EXTRA : FREE_SPINS_INITIAL;
        showMessage(
            isInFreeSpin
                ? `Sweet! +${awardedSpins} extra free spins!`
                : `Bonus round! You won ${awardedSpins} free spins!`
        );
        startFreeSpin(awardedSpins);
    }

    finishSpin();
}

function checkWin() {
    const symbolElements = Array.from(gameBoard.children);
    const symbolCounts = {};
    const symbolGroups = {};
    let baseWin = 0;
    let scatterCount = 0;
    let multiplierBonus = 0;
    const winningSymbols = new Set();
    const bombs = [];

    symbolElements.forEach(symbol => {
        const key = symbol.dataset.symbolKey;
        const definition = symbolLookup[key];

        if (key === 'bomb') {
            multiplierBonus += Number(symbol.dataset.multiplier || 0);
            bombs.push(symbol);
            return;
        }

        if (key === 'scatter') {
            scatterCount += 1;
            return;
        }

        symbolCounts[key] = (symbolCounts[key] || 0) + 1;
        if (!symbolGroups[key]) {
            symbolGroups[key] = [];
        }
        symbolGroups[key].push(symbol);
    });

    Object.entries(symbolCounts).forEach(([key, count]) => {
        const definition = symbolLookup[key];
        if (!definition || !definition.payouts) {
            return;
        }

        const thresholds = Object.keys(definition.payouts)
            .map(Number)
            .sort((a, b) => b - a);

        for (const threshold of thresholds) {
            if (count >= threshold) {
                baseWin += definition.payouts[threshold];
                symbolGroups[key].forEach(symbol => winningSymbols.add(symbol));
                break;
            }
        }
    });

    return {
        winningSymbols: Array.from(winningSymbols),
        baseWin,
        scatterCount,
        multiplierBonus,
        bombs,
    };
}

function tumble(symbolsToRemove) {
    if (!symbolsToRemove.length) {
        return Promise.resolve();
    }

    const pool = isInFreeSpin ? freeSpinSymbolPool : baseSymbolPool;
    symbolsToRemove.forEach(symbol => {
        symbol.classList.add('symbol--pop');
    });

    return new Promise(resolve => {
        setTimeout(() => {
            symbolsToRemove.forEach(symbol => {
                if (symbol.parentElement === gameBoard) {
                    gameBoard.removeChild(symbol);
                }
            });

            symbolsToRemove.forEach(() => {
                const symbolKey = pool[Math.floor(Math.random() * pool.length)];
                const newSymbol = createSymbolElement(symbolKey);
                gameBoard.prepend(newSymbol);
                requestAnimationFrame(() => {
                    newSymbol.classList.remove('symbol--enter');
                });
            });
            resolve();
        }, 420);
    });
}

function startFreeSpin(spinCount) {
    if (isInFreeSpin) {
        freeSpinsLeft += spinCount;
    } else {
        isInFreeSpin = true;
        freeSpinsLeft = spinCount;
    }
    setBonusState(true);
    updateDisplay();
}

function finishSpin() {
    const shouldAutoSpin = isInFreeSpin && freeSpinsLeft > 0;

    if (isInFreeSpin && freeSpinsLeft === 0) {
        isInFreeSpin = false;
        setBonusState(false);
        showMessage('Free spin round is over!');
    }

    currentMultiplier = 0;
    isTumbling = false;
    updateDisplay();

    if (shouldAutoSpin) {
        setTimeout(() => {
            if (!isTumbling) {
                spin();
            }
        }, 850);
    } else {
        setControlsDisabled(false);
    }
}

function setControlsDisabled(disabled) {
    spinButton.disabled = disabled;
    if (isInFreeSpin) {
        featureBuyButton.disabled = true;
    } else {
        featureBuyButton.disabled = disabled || balance < FEATURE_BUY_COST;
    }
}

function triggerSpinTransition() {
    if (!boardRegion) {
        return;
    }
    boardRegion.classList.remove('board-region--spinning');
    void boardRegion.offsetWidth;
    boardRegion.classList.add('board-region--spinning');
    clearTimeout(spinTransitionTimeout);
    spinTransitionTimeout = setTimeout(() => {
        boardRegion.classList.remove('board-region--spinning');
        spinTransitionTimeout = null;
    }, 650);
}

function setBonusState(active) {
    if (!boardRegion) {
        return;
    }
    if (active) {
        boardRegion.classList.add('board-region--bonus');
        triggerBonusFlash();
    } else {
        boardRegion.classList.remove('board-region--bonus');
        boardRegion.classList.remove('board-region--bonus-flash');
        clearTimeout(bonusFlashTimeout);
        bonusFlashTimeout = null;
    }
}

function triggerBonusFlash() {
    if (!boardRegion) {
        return;
    }
    boardRegion.classList.remove('board-region--bonus-flash');
    void boardRegion.offsetWidth;
    boardRegion.classList.add('board-region--bonus-flash');
    clearTimeout(bonusFlashTimeout);
    bonusFlashTimeout = setTimeout(() => {
        boardRegion.classList.remove('board-region--bonus-flash');
        bonusFlashTimeout = null;
    }, 1100);
}

function updateDisplay() {
    scoreDisplay.textContent = formatNumber(score);
    balanceDisplay.textContent = formatNumber(balance);
    multiplierDisplay.textContent = `x${Math.max(currentMultiplier, 1)}`;
    freeSpinsDisplay.textContent = isInFreeSpin ? freeSpinsLeft : 0;

    if (isInFreeSpin) {
        featureBuyButton.textContent = `Free Spins: ${freeSpinsLeft}`;
        featureBuyButton.disabled = true;
    } else {
        featureBuyButton.textContent = `Buy Bonus (${FEATURE_BUY_COST})`;
        featureBuyButton.disabled = isTumbling || balance < FEATURE_BUY_COST;
    }
}

function showMessage(text) {
    if (!messageBanner) {
        return;
    }
    clearTimeout(messageTimeout);
    messageBanner.textContent = text;
    messageBanner.classList.add('is-visible');
    messageTimeout = setTimeout(() => {
        messageBanner.classList.remove('is-visible');
    }, 2600);
}

function playSound(audioElement) {
    if (!audioElement) {
        return;
    }
    audioElement.currentTime = 0;
    const playPromise = audioElement.play();
    if (playPromise) {
        playPromise.catch(() => {
            /* Ignore autoplay errors silently */
        });
    }
}

function formatNumber(value) {
    return Number.isInteger(value) ? value.toString() : value.toFixed(2);
}

function roundToTwo(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

updateDisplay();
