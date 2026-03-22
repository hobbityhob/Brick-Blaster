const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Game parameters - easily tweakable
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const PADDLE_WIDTH = 100; // Width of the paddle
const PADDLE_HEIGHT = 10; // Height of the paddle
const PADDLE_SPEED = 10; // Speed at which paddle moves (affects ball speed increase)
const BALL_RADIUS = 10; // Radius of the ball
const BALL_BASE_SPEED = 5; // Base speed of the ball
const BALL_SPEED_INCREASE_FACTOR = 0.1; // How much paddle velocity increases ball speed
const MAX_BOUNCE_ANGLE = 75; // Maximum angle in degrees for side hits on paddle (from vertical)
const BRICK_ROWS = 10;
const BRICK_COLS = 10;
const BRICK_HEIGHT = 20;
const BRICK_WIDTH = BRICK_HEIGHT * 3; // 3x horizontal width to height
const BRICK_PADDING = 5;
const BRICK_OFFSET_TOP = 60;
const BRICK_OFFSET_LEFT = (CANVAS_WIDTH - (BRICK_COLS * (BRICK_WIDTH + BRICK_PADDING) - BRICK_PADDING)) / 2;
const TOTAL_LEVELS = 5;
const STANDARD_MIN_BRICKS = 100;
const STANDARD_MAX_BRICKS = 156;
const ADVANCED_MIN_BRICKS = 400;
const ADVANCED_MAX_BRICKS = 624;
const ADVANCED_BRICK_WIDTH = Math.floor(BRICK_WIDTH / 2);
const ADVANCED_BRICK_HEIGHT = Math.floor(BRICK_HEIGHT / 2);
const ADVANCED_BRICK_PADDING = 2;
const GENERATED_BRICK_WIDTH = BRICK_WIDTH;
const GENERATED_BRICK_HEIGHT = BRICK_HEIGHT;
const GENERATED_BRICK_PADDING = BRICK_PADDING;
const GENERATED_COLS = 12;
const GENERATED_ROWS = 13;
const ADVANCED_COLS = GENERATED_COLS * 2;
const ADVANCED_ROWS = GENERATED_ROWS * 2;
const GENERATED_OFFSET_LEFT = BRICK_OFFSET_LEFT - (BRICK_WIDTH + BRICK_PADDING);
const GENERATED_OFFSET_TOP = BRICK_OFFSET_TOP - 3 * (BRICK_HEIGHT + BRICK_PADDING);

// Power-up parameters
const POWERUP_FALL_SPEED = 2;
const EXPAND_PADDLE_DURATION = 10000; // ms
const SLOW_BALL_DURATION = 8000; // ms
const LASER_DURATION = 15000; // ms
const CATCH_DURATION = 5000; // ms, or one-use
const LASER_FIRE_RATE = 500; // ms between shots
const REARRANGEMENT_DURATION = 2000; // ms for animation
const REARRANGER_COOLDOWN = 1500; // ms

// Colors
const PADDLE_COLOR = '#ffffff';
const BALL_COLOR = '#ffff00';
const BRICK_COLORS = ['#ff0000', '#ff8000', '#ffff00', '#80ff00', '#00ff00', '#00ff80', '#00ffff', '#0080ff', '#0000ff', '#8000ff'];
const UNBREAKABLE_COLOR = '#666666';
const REARRANGER_COLOR = '#ff00ff';
const POWERUP_COLORS = {
    expand: '#00ff00',
    slow: '#0000ff',
    multi: '#ffff00',
    laser: '#ff0000',
    catch: '#ff8000'
};

function createBrick(x, y, width, height, type = 'normal', extras = {}) {
    return {
        x,
        y,
        width,
        height,
        type,
        color: extras.color || BRICK_COLORS[Math.floor(y / Math.max(height + BRICK_PADDING, 1)) % BRICK_COLORS.length],
        alive: true,
        originalX: x,
        originalY: y,
        ...extras
    };
}

function shuffleArray(items) {
    for (let i = items.length - 1; i > 0; i--) {
        let j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

function buildPatternCells(targetCount, rows, cols) {
    let occupied = new Set();

    function key(row, col) {
        return `${row},${col}`;
    }

    function inBounds(row, col) {
        return row >= 0 && row < rows && col >= 0 && col < cols;
    }

    function addCell(row, col) {
        if (!inBounds(row, col)) return;
        occupied.add(key(row, col));
    }

    function addSquare(centerRow, centerCol, size) {
        let half = Math.floor(size / 2);
        for (let row = centerRow - half; row <= centerRow + half; row++) {
            for (let col = centerCol - half; col <= centerCol + half; col++) {
                addCell(row, col);
            }
        }
    }

    function addCircle(centerRow, centerCol, radius) {
        for (let row = centerRow - radius; row <= centerRow + radius; row++) {
            for (let col = centerCol - radius; col <= centerCol + radius; col++) {
                let distance = Math.sqrt((row - centerRow) ** 2 + (col - centerCol) ** 2);
                if (distance <= radius + 0.35) {
                    addCell(row, col);
                }
            }
        }
    }

    function addLine(startRow, startCol, length, dRow, dCol) {
        for (let i = 0; i < length; i++) {
            addCell(startRow + dRow * i, startCol + dCol * i);
        }
    }

    while (occupied.size < targetCount) {
        let shapeRoll = Math.random();
        if (shapeRoll < 0.34) {
            addSquare(
                Math.floor(Math.random() * rows),
                Math.floor(Math.random() * cols),
                4 + Math.floor(Math.random() * 5)
            );
        } else if (shapeRoll < 0.67) {
            addCircle(
                Math.floor(Math.random() * rows),
                Math.floor(Math.random() * cols),
                3 + Math.floor(Math.random() * 5)
            );
        } else {
            let directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
            let [dRow, dCol] = directions[Math.floor(Math.random() * directions.length)];
            addLine(
                Math.floor(Math.random() * rows),
                Math.floor(Math.random() * cols),
                8 + Math.floor(Math.random() * 14),
                dRow,
                dCol
            );
        }
    }

    let cells = Array.from(occupied).map(value => value.split(',').map(Number));
    shuffleArray(cells);
    return cells.slice(0, targetCount);
}

function generateDenseLevel(levelIndex) {
    let brickWidth = advancedMode ? ADVANCED_BRICK_WIDTH : GENERATED_BRICK_WIDTH;
    let brickHeight = advancedMode ? ADVANCED_BRICK_HEIGHT : GENERATED_BRICK_HEIGHT;
    let brickPadding = advancedMode ? ADVANCED_BRICK_PADDING : GENERATED_BRICK_PADDING;
    let cellWidth = brickWidth + brickPadding;
    let cellHeight = brickHeight + brickPadding;
    let cols = advancedMode ? ADVANCED_COLS : GENERATED_COLS;
    let rows = advancedMode ? ADVANCED_ROWS : GENERATED_ROWS;
    let minBricks = advancedMode ? ADVANCED_MIN_BRICKS : STANDARD_MIN_BRICKS;
    let maxBricks = advancedMode ? ADVANCED_MAX_BRICKS : STANDARD_MAX_BRICKS;
    let targetCount = Math.min(
        maxBricks,
        minBricks + levelIndex * (advancedMode ? 56 : 14)
    );
    let cells = buildPatternCells(targetCount, rows, cols);

    let bricks = cells.map(([row, col]) => {
        let x = GENERATED_OFFSET_LEFT + col * cellWidth;
        let y = GENERATED_OFFSET_TOP + row * cellHeight;
        return createBrick(
            x,
            y,
            brickWidth,
            brickHeight,
            'normal',
            {
                color: BRICK_COLORS[row % BRICK_COLORS.length]
            }
        );
    });

    let candidates = shuffleArray([...bricks]);
    let powerupTypes = Object.keys(POWERUP_COLORS);
    let powerupCount = Math.min(20 + levelIndex * 4, Math.floor(bricks.length / 20));
    for (let i = 0; i < powerupCount; i++) {
        let brick = candidates[i];
        brick.type = 'powerup';
        brick.powerup = powerupTypes[i % powerupTypes.length];
        brick.color = POWERUP_COLORS[brick.powerup];
    }

    let blockerCount = Math.min(12 + levelIndex * 2, Math.floor(bricks.length / 30));
    for (let i = powerupCount; i < powerupCount + blockerCount; i++) {
        let brick = candidates[i];
        brick.type = 'unbreakable';
        brick.color = '#444444';
    }

    let rearrangerBrick = candidates[powerupCount + blockerCount];
    if (rearrangerBrick) {
        rearrangerBrick.type = 'rearranger';
        rearrangerBrick.color = REARRANGER_COLOR;
    }

    return bricks;
}

// Level data
const levels = [
    // Level 1: Standard rows
    [
        // Generate standard grid
        ...Array.from({length: BRICK_ROWS * BRICK_COLS}, (_, i) => {
            let r = Math.floor(i / BRICK_COLS);
            let c = i % BRICK_COLS;
            let x = BRICK_OFFSET_LEFT + c * (BRICK_WIDTH + BRICK_PADDING);
            let y = BRICK_OFFSET_TOP + r * (BRICK_HEIGHT + BRICK_PADDING);
            return {
                x, y, width: BRICK_WIDTH, height: BRICK_HEIGHT,
                type: 'normal',
                color: BRICK_COLORS[r % BRICK_COLORS.length],
                alive: true,
                originalX: x, originalY: y
            };
        })
    ]
];

canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

// Game state
let paddle = {
    x: CANVAS_WIDTH / 2 - PADDLE_WIDTH / 2,
    y: CANVAS_HEIGHT - PADDLE_HEIGHT - 10,
    width: PADDLE_WIDTH,
    height: PADDLE_HEIGHT,
    dx: 0, // velocity
    originalWidth: PADDLE_WIDTH
};

let balls = [{
    x: CANVAS_WIDTH / 2,
    y: CANVAS_HEIGHT / 2,
    vx: BALL_BASE_SPEED * (Math.random() > 0.5 ? 1 : -1),
    vy: -BALL_BASE_SPEED,
    radius: BALL_RADIUS,
    speed: BALL_BASE_SPEED
}];

let bricks = [];
let pickups = [];
let projectiles = [];
let activePowerups = {};
let currentLevel = 0;
let score = 0;
let lives = 3;
let gameRunning = true;
let paused = false;
let rearranging = false;
let rearrangementStart = 0;
let rearrangedPositions = false; // toggle state
let inspectionMode = false;
let advancedMode = false;

function createBall(stuckToPaddle = false) {
    return {
        x: stuckToPaddle ? paddle.x + paddle.width / 2 : CANVAS_WIDTH / 2,
        y: stuckToPaddle ? paddle.y - BALL_RADIUS - 1 : CANVAS_HEIGHT / 2,
        vx: stuckToPaddle ? 0 : BALL_BASE_SPEED * (Math.random() > 0.5 ? 1 : -1),
        vy: stuckToPaddle ? 0 : -BALL_BASE_SPEED,
        radius: BALL_RADIUS,
        speed: BALL_BASE_SPEED,
        stuck: stuckToPaddle
    };
}

function resetPaddle() {
    paddle.x = CANVAS_WIDTH / 2 - PADDLE_WIDTH / 2;
    paddle.y = CANVAS_HEIGHT - PADDLE_HEIGHT - 10;
    paddle.width = paddle.originalWidth;
    paddle.height = PADDLE_HEIGHT;
    paddle.dx = 0;
}

function resetBallAfterLifeLost() {
    resetPaddle();
    balls = [createBall(true)];
    pickups = [];
    projectiles = [];
    activePowerups = {};
    rearranging = false;
}

function restartGame() {
    currentLevel = 0;
    score = 0;
    lives = 3;
    gameRunning = true;
    paused = false;
    pickups = [];
    projectiles = [];
    activePowerups = {};
    rearranging = false;
    rearrangementStart = 0;
    rearrangedPositions = false;
    resetPaddle();
    loadLevel(currentLevel);
    balls = [createBall(true)];
}

function startLevel(levelIndex) {
    currentLevel = Math.max(0, Math.min(TOTAL_LEVELS - 1, levelIndex));
    loadLevel(currentLevel);
    resetBallAfterLifeLost();
    gameRunning = true;
    paused = false;
}

function generateRearrangedPositions(movableBricks) {
    if (movableBricks.length <= 1) {
        return movableBricks.map(brick => ({x: brick.originalX, y: brick.originalY}));
    }
    let brickWidth = movableBricks[0].width;
    let brickHeight = movableBricks[0].height;
    let padding = advancedMode ? ADVANCED_BRICK_PADDING : GENERATED_BRICK_PADDING;
    let cellWidth = brickWidth + padding;
    let cellHeight = brickHeight + padding;
    let cols = advancedMode ? ADVANCED_COLS : GENERATED_COLS;
    let rows = advancedMode ? ADVANCED_ROWS : GENERATED_ROWS;
    let maxCells = rows * cols;
    if (movableBricks.length > maxCells) {
        return movableBricks.map(brick => ({x: brick.originalX, y: brick.originalY}));
    }
    let cells = buildPatternCells(movableBricks.length, rows, cols);
    return cells.map(([row, col]) => ({
        x: GENERATED_OFFSET_LEFT + col * cellWidth,
        y: GENERATED_OFFSET_TOP + row * cellHeight
    }));
}

function prepareLevelBricks() {
    let movableBricks = bricks.filter(brick => brick.type !== 'unbreakable' && brick.type !== 'rearranger');
    let rearrangedPositionsList = generateRearrangedPositions(movableBricks);
    movableBricks.forEach((brick, index) => {
        brick.originalX = brick.x;
        brick.originalY = brick.y;
        brick.rearrangedX = rearrangedPositionsList[index].x;
        brick.rearrangedY = rearrangedPositionsList[index].y;
    });
}

// Load level
function loadLevel(levelIndex) {
    if (levelIndex === 0 && !advancedMode) {
        bricks = JSON.parse(JSON.stringify(levels[0]));
    } else {
        bricks = generateDenseLevel(levelIndex);
    }
    prepareLevelBricks();
}

// Draw functions
function drawPaddle() {
    ctx.fillStyle = PADDLE_COLOR;
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
}

function drawBall(ball) {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = BALL_COLOR;
    ctx.fill();
    ctx.closePath();
}

function drawBalls() {
    balls.forEach(drawBall);
}

function drawBricks() {
    bricks.forEach(brick => {
        if (brick.alive) {
            ctx.fillStyle = brick.color;
            ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
            if (brick.type === 'unbreakable') {
                ctx.strokeStyle = '#f5f5f5';
                ctx.lineWidth = 2;
                ctx.strokeRect(brick.x - 1, brick.y - 1, brick.width + 2, brick.height + 2);
                ctx.beginPath();
                ctx.moveTo(brick.x + 2, brick.y + brick.height / 2);
                ctx.lineTo(brick.x + brick.width - 2, brick.y + brick.height / 2);
                ctx.moveTo(brick.x + brick.width / 2, brick.y + 2);
                ctx.lineTo(brick.x + brick.width / 2, brick.y + brick.height - 2);
                ctx.stroke();
            } else if (brick.type === 'powerup') {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.strokeRect(brick.x - 1, brick.y - 1, brick.width + 2, brick.height + 2);
                ctx.fillStyle = 'rgba(255,255,255,0.9)';
                ctx.fillRect(
                    brick.x + brick.width * 0.25,
                    brick.y + brick.height * 0.25,
                    brick.width * 0.5,
                    brick.height * 0.5
                );
            } else if (brick.type === 'rearranger') {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.strokeRect(brick.x - 1, brick.y - 1, brick.width + 2, brick.height + 2);
                ctx.beginPath();
                ctx.moveTo(brick.x + 2, brick.y + 2);
                ctx.lineTo(brick.x + brick.width - 2, brick.y + brick.height - 2);
                ctx.moveTo(brick.x + brick.width - 2, brick.y + 2);
                ctx.lineTo(brick.x + 2, brick.y + brick.height - 2);
                ctx.stroke();
            } else {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1;
                ctx.strokeRect(brick.x, brick.y, brick.width, brick.height);
            }
        }
    });
}

function drawPickups() {
    pickups.forEach(pickup => {
        ctx.fillStyle = POWERUP_COLORS[pickup.type];
        ctx.fillRect(pickup.x, pickup.y, 20, 20);
    });
}

function drawProjectiles() {
    projectiles.forEach(proj => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(proj.x, proj.y, 5, 10);
    });
}

function drawUI() {
    document.getElementById('score').textContent = `Score: ${score}`;
    document.getElementById('lives').textContent = `Lives: ${lives}`;
    document.getElementById('level').textContent = `Level: ${currentLevel + 1}`;
    ctx.font = '16px Arial';
    ctx.textAlign = 'left';
    // Draw active power-ups
    let y = 50;
    for (let type in activePowerups) {
        if (activePowerups[type] > Date.now()) {
            ctx.fillStyle = POWERUP_COLORS[type];
            ctx.fillText(type.toUpperCase(), 10, y);
            y += 20;
        }
    }
    if (advancedMode) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Mode: Advanced', 10, CANVAS_HEIGHT - 38);
    }
    if (inspectionMode) {
        ctx.fillStyle = '#7fffd4';
        ctx.fillText('Inspection: I toggle, 1-5 levels, V advanced, N reload, G rearrange, E/S/M/L/C powers', 10, CANVAS_HEIGHT - 18);
    }
}

function resolveBrickBounce(ball, brick) {
    let previousLeft = ball.prevX - ball.radius;
    let previousRight = ball.prevX + ball.radius;
    let previousTop = ball.prevY - ball.radius;
    let previousBottom = ball.prevY + ball.radius;
    let hitFromLeft = previousRight <= brick.x;
    let hitFromRight = previousLeft >= brick.x + brick.width;
    let hitFromTop = previousBottom <= brick.y;
    let hitFromBottom = previousTop >= brick.y + brick.height;

    if (hitFromLeft) {
        ball.x = brick.x - ball.radius;
        ball.vx = -Math.abs(ball.vx || ball.speed);
        return 'left';
    }
    if (hitFromRight) {
        ball.x = brick.x + brick.width + ball.radius;
        ball.vx = Math.abs(ball.vx || ball.speed);
        return 'right';
    }
    if (hitFromTop) {
        ball.y = brick.y - ball.radius;
        ball.vy = -Math.abs(ball.vy || ball.speed);
        return 'top';
    }
    if (hitFromBottom) {
        ball.y = brick.y + brick.height + ball.radius;
        ball.vy = Math.abs(ball.vy || ball.speed);
        return 'bottom';
    }

    if (Math.abs(ball.vx) > Math.abs(ball.vy)) {
        ball.vx = -ball.vx;
        return 'side';
    }
    ball.vy = -ball.vy;
    return 'vertical';
}

// Collision detection
function ballPaddleCollision(ball) {
    if (ball.y + ball.radius >= paddle.y &&
        ball.y - ball.radius <= paddle.y + paddle.height &&
        ball.x >= paddle.x &&
        ball.x <= paddle.x + paddle.width) {
        // Check for sticky paddle
        if (activePowerups.catch > Date.now()) {
            activePowerups.catch = 0;
        }
        // Calculate offset from center
        let offset = (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2);
        // Angle in radians: 90 degrees is PI/2, max angle is MAX_BOUNCE_ANGLE degrees
        let angle = (Math.PI / 2) - (offset * (MAX_BOUNCE_ANGLE * Math.PI / 180));
        // Set velocity
        ball.vx = ball.speed * Math.sin(angle);
        ball.vy = -Math.abs(ball.speed * Math.cos(angle)); // Always up
        // Increase speed if paddle moving
        if (Math.abs(paddle.dx) > 0) {
            ball.speed += BALL_SPEED_INCREASE_FACTOR * Math.abs(paddle.dx);
            // Normalize velocity
            let mag = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
            ball.vx = (ball.vx / mag) * ball.speed;
            ball.vy = (ball.vy / mag) * ball.speed;
        }
    }
}

function ballWallCollision(ball) {
    if (ball.x - ball.radius <= 0) {
        ball.x = ball.radius;
        ball.vx = Math.abs(ball.vx);
    } else if (ball.x + ball.radius >= CANVAS_WIDTH) {
        ball.x = CANVAS_WIDTH - ball.radius;
        ball.vx = -Math.abs(ball.vx);
    }

    if (ball.y - ball.radius <= 0) {
        ball.y = ball.radius;
        ball.vy = Math.abs(ball.vy);
    }

    if (ball.y - ball.radius > CANVAS_HEIGHT) {
        ball.outOfBounds = true;
    }
}

function checkPickupCollision() {
    pickups.forEach((pickup, index) => {
        if (pickup.y + 20 >= paddle.y &&
            pickup.y <= paddle.y + paddle.height &&
            pickup.x + 20 >= paddle.x &&
            pickup.x <= paddle.x + paddle.width) {
            activatePowerup(pickup.type);
            pickups.splice(index, 1);
        }
    });
}

function ballBrickCollision(ball) {
    bricks.forEach(brick => {
        if (brick.alive &&
            ball.x + ball.radius >= brick.x &&
            ball.x - ball.radius <= brick.x + brick.width &&
            ball.y + ball.radius >= brick.y &&
            ball.y - ball.radius <= brick.y + brick.height) {
            if (brick.type === 'unbreakable') {
                resolveBrickBounce(ball, brick);
                return;
            }
            if (brick.type === 'rearranger') {
                resolveBrickBounce(ball, brick);
                if ((brick.cooldownUntil || 0) > Date.now()) {
                    return;
                }
                brick.alive = false;
                brick.cooldownUntil = Date.now() + REARRANGER_COOLDOWN;
                score += 10;
                triggerRearrangement();
                return;
            }
            // Normal or powerup brick
            brick.alive = false;
            score += 10;
            if (brick.type === 'powerup') {
                spawnPickup(brick.x + brick.width / 2, brick.y + brick.height, brick.powerup);
            }
            resolveBrickBounce(ball, brick);
        }
    });
}

function spawnPickup(x, y, type) {
    pickups.push({x: x - 10, y, type});
}

function activatePowerup(type) {
    let duration = 0;
    switch (type) {
        case 'expand':
            paddle.width = paddle.originalWidth * 1.5;
            duration = EXPAND_PADDLE_DURATION;
            break;
        case 'slow':
            balls.forEach(ball => ball.speed = Math.max(ball.speed * 0.5, BALL_BASE_SPEED * 0.5));
            duration = SLOW_BALL_DURATION;
            break;
        case 'multi':
            // Spawn 2 more balls
            for (let i = 0; i < 2; i++) {
                let angle = (Math.PI / 4) * (i - 0.5);
                balls.push({
                    x: balls[0].x,
                    y: balls[0].y,
                    vx: BALL_BASE_SPEED * Math.sin(angle),
                    vy: -BALL_BASE_SPEED * Math.cos(angle),
                    radius: BALL_RADIUS,
                    speed: BALL_BASE_SPEED
                });
            }
            return; // No timer
        case 'laser':
            duration = LASER_DURATION;
            break;
        case 'catch':
            duration = CATCH_DURATION;
            break;
    }
    activePowerups[type] = Date.now() + duration;
}

function triggerRearrangement() {
    if (rearranging) return;
    rearranging = true;
    rearrangementStart = Date.now();
    rearrangedPositions = !rearrangedPositions;
    balls.forEach(ball => {
        ball.pausedVx = ball.vx;
        ball.pausedVy = ball.vy;
        ball.vx = 0;
        ball.vy = 0;
    });
    bricks.forEach(brick => {
        if (brick.alive && brick.type !== 'unbreakable' && brick.type !== 'rearranger') {
            brick.startX = brick.x;
            brick.startY = brick.y;
            brick.targetX = rearrangedPositions ? brick.rearrangedX : brick.originalX;
            brick.targetY = rearrangedPositions ? brick.rearrangedY : brick.originalY;
        }
    });
}

function updateRearrangement() {
    let now = Date.now();
    if (now - rearrangementStart < REARRANGEMENT_DURATION) {
        let progress = (now - rearrangementStart) / REARRANGEMENT_DURATION;
        let easedProgress = 1 - (1 - progress) * (1 - progress);
        bricks.forEach(brick => {
            if (brick.alive && brick.type !== 'unbreakable' && brick.type !== 'rearranger' && brick.targetX !== undefined) {
                brick.x = brick.startX + (brick.targetX - brick.startX) * easedProgress;
                brick.y = brick.startY + (brick.targetY - brick.startY) * easedProgress;
            }
        });
    } else {
        bricks.forEach(brick => {
            if (brick.alive && brick.type !== 'unbreakable' && brick.type !== 'rearranger' && brick.targetX !== undefined) {
                brick.x = brick.targetX;
                brick.y = brick.targetY;
                delete brick.startX;
                delete brick.startY;
                delete brick.targetX;
                delete brick.targetY;
            }
        });
        rearranging = false;
        balls.forEach(ball => {
            if (!ball.stuck) {
                ball.vx = ball.pausedVx || (BALL_BASE_SPEED * (Math.random() > 0.5 ? 1 : -1));
                ball.vy = ball.pausedVy || -BALL_BASE_SPEED;
            }
            delete ball.pausedVx;
            delete ball.pausedVy;
        });
    }
}

function checkWin() {
    let destructible = bricks.filter(b => b.alive && b.type !== 'unbreakable');
    if (destructible.length === 0) {
        if (currentLevel < TOTAL_LEVELS - 1) {
            currentLevel++;
            loadLevel(currentLevel);
            resetBallAfterLifeLost();
        } else {
            gameRunning = false;
            setTimeout(() => alert('You Win All Levels! Press R to restart.'), 0);
        }
    }
}

// Update game
function update() {
    if (!gameRunning) return;

    // Update paddle velocity
    paddle.dx = 0; // Reset, will be set in mousemove

    if (rearranging) {
        updateRearrangement();
        return; // No other updates during rearrangement
    }

    // Update balls
    balls.forEach(ball => {
        if (!ball.stuck) {
            ball.prevX = ball.x;
            ball.prevY = ball.y;
            ball.x += ball.vx;
            ball.y += ball.vy;
        } else {
            ball.prevX = ball.x;
            ball.prevY = ball.y;
            ball.x = paddle.x + paddle.width / 2;
            ball.y = paddle.y - ball.radius - 1;
        }
        ballWallCollision(ball);
        ballPaddleCollision(ball);
        ballBrickCollision(ball);
    });
    balls = balls.filter(ball => !ball.outOfBounds);

    if (balls.length === 0) {
        lives--;
        if (lives > 0) {
            resetBallAfterLifeLost();
        } else {
            gameRunning = false;
            setTimeout(() => alert('Game Over! Press R to restart.'), 0);
        }
        return;
    }

    // Update pickups
    pickups.forEach(pickup => pickup.y += POWERUP_FALL_SPEED);
    pickups = pickups.filter(pickup => pickup.y < CANVAS_HEIGHT);
    checkPickupCollision();

    // Update projectiles
    projectiles.forEach(proj => proj.y -= 5);
    projectiles = projectiles.filter(proj => proj.y > 0);
    // Check projectile collisions
    projectiles.forEach(proj => {
        bricks.forEach(brick => {
            if (brick.alive && brick.type === 'normal' &&
                proj.x >= brick.x && proj.x <= brick.x + brick.width &&
                proj.y >= brick.y && proj.y <= brick.y + brick.height) {
                brick.alive = false;
                score += 10;
                proj.y = -10; // Remove
            }
        });
    });

    // Expire power-ups
    for (let type in activePowerups) {
        if (activePowerups[type] < Date.now()) {
            delete activePowerups[type];
            if (type === 'expand') paddle.width = paddle.originalWidth;
            if (type === 'slow') balls.forEach(ball => ball.speed = BALL_BASE_SPEED);
        }
    }

    // Auto-fire laser
    if (activePowerups.laser > Date.now() && Date.now() % LASER_FIRE_RATE < 16) { // Approx 60fps
        projectiles.push({x: paddle.x + paddle.width / 2 - 2.5, y: paddle.y});
    }

    // Check win
    checkWin();
}

// Draw game
function draw() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    drawBricks();
    drawBalls();
    drawPickups();
    drawProjectiles();
    drawPaddle();
    drawUI();
    if (paused) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.fillStyle = '#ffffff';
        ctx.font = '48px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
    }
}

// Game loop
function gameLoop() {
    if (!paused && gameRunning) {
        update();
    }
    draw();
    requestAnimationFrame(gameLoop);
}

function updatePaddleFromPointer(clientX) {
    if (paused || !gameRunning) {
        paddle.dx = 0;
        return;
    }
    let rect = canvas.getBoundingClientRect();
    let mouseX = clientX - rect.left;
    paddle.dx = mouseX - (paddle.x + paddle.width / 2); // Velocity
    paddle.x = mouseX - paddle.width / 2;
    // Clamp
    if (paddle.x < 0) paddle.x = 0;
    if (paddle.x + paddle.width > CANVAS_WIDTH) paddle.x = CANVAS_WIDTH - paddle.width;
}

// Mouse control
document.addEventListener('mousemove', (e) => {
    updatePaddleFromPointer(e.clientX);
});

function toggleInspectionMode() {
    inspectionMode = !inspectionMode;
}

function toggleAdvancedMode() {
    advancedMode = !advancedMode;
    startLevel(currentLevel);
}

function grantInspectionPowerup(key) {
    let powerupMap = {
        e: 'expand',
        s: 'slow',
        m: 'multi',
        l: 'laser',
        c: 'catch'
    };
    let type = powerupMap[key];
    if (type) {
        activatePowerup(type);
    }
}

// Pause with ESC
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        paused = !paused;
        paddle.dx = 0;
    } else if (e.key.toLowerCase() === 'r') {
        restartGame();
    } else if (e.key.toLowerCase() === 'i') {
        toggleInspectionMode();
    } else if (e.key.toLowerCase() === 'v') {
        toggleAdvancedMode();
    } else if (e.key === ' ') { // Space to launch stuck ball
        balls.forEach(ball => {
            if (ball.stuck) {
                ball.stuck = false;
                ball.speed = BALL_BASE_SPEED;
                ball.vx = BALL_BASE_SPEED * (Math.random() > 0.5 ? 1 : -1);
                ball.vy = -BALL_BASE_SPEED;
            }
        });
    } else if (inspectionMode && /^[1-5]$/.test(e.key)) {
        startLevel(Number(e.key) - 1);
    } else if (inspectionMode && e.key.toLowerCase() === 'n') {
        startLevel(currentLevel);
    } else if (inspectionMode && e.key.toLowerCase() === 'g') {
        triggerRearrangement();
    } else if (inspectionMode && e.key.toLowerCase() === 'b') {
        balls.push(createBall(false));
    } else if (inspectionMode) {
        grantInspectionPowerup(e.key.toLowerCase());
    }
});

// Start game
restartGame();
gameLoop();
