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

// Colors
const PADDLE_COLOR = '#ffffff';
const BALL_COLOR = '#ffff00';
const BRICK_COLORS = ['#ff0000', '#ff8000', '#ffff00', '#80ff00', '#00ff00', '#00ff80', '#00ffff', '#0080ff', '#0000ff', '#8000ff'];

canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

// Game state
let paddle = {
    x: CANVAS_WIDTH / 2 - PADDLE_WIDTH / 2,
    y: CANVAS_HEIGHT - PADDLE_HEIGHT - 10,
    width: PADDLE_WIDTH,
    height: PADDLE_HEIGHT,
    dx: 0 // velocity
};

let ball = {
    x: CANVAS_WIDTH / 2,
    y: CANVAS_HEIGHT / 2,
    vx: BALL_BASE_SPEED * (Math.random() > 0.5 ? 1 : -1),
    vy: -BALL_BASE_SPEED,
    radius: BALL_RADIUS,
    speed: BALL_BASE_SPEED
};

let bricks = [];
let score = 0;
let lives = 3;
let gameRunning = true;
let paused = false;

// Initialize bricks
function initBricks() {
    bricks = [];
    for (let r = 0; r < BRICK_ROWS; r++) {
        for (let c = 0; c < BRICK_COLS; c++) {
            let brickX = BRICK_OFFSET_LEFT + c * (BRICK_WIDTH + BRICK_PADDING);
            let brickY = BRICK_OFFSET_TOP + r * (BRICK_HEIGHT + BRICK_PADDING);
            bricks.push({
                x: brickX,
                y: brickY,
                width: BRICK_WIDTH,
                height: BRICK_HEIGHT,
                color: BRICK_COLORS[r % BRICK_COLORS.length],
                alive: true
            });
        }
    }
}

// Draw functions
function drawPaddle() {
    ctx.fillStyle = PADDLE_COLOR;
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
}

function drawBall() {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = BALL_COLOR;
    ctx.fill();
    ctx.closePath();
}

function drawBricks() {
    bricks.forEach(brick => {
        if (brick.alive) {
            ctx.fillStyle = brick.color;
            ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
            // Simple shading
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.strokeRect(brick.x, brick.y, brick.width, brick.height);
        }
    });
}

function drawUI() {
    document.getElementById('score').textContent = `Score: ${score}`;
    document.getElementById('lives').textContent = `Lives: ${lives}`;
}

// Collision detection
function ballPaddleCollision() {
    if (ball.y + ball.radius >= paddle.y &&
        ball.y - ball.radius <= paddle.y + paddle.height &&
        ball.x >= paddle.x &&
        ball.x <= paddle.x + paddle.width) {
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

function ballBrickCollision() {
    bricks.forEach(brick => {
        if (brick.alive &&
            ball.x + ball.radius >= brick.x &&
            ball.x - ball.radius <= brick.x + brick.width &&
            ball.y + ball.radius >= brick.y &&
            ball.y - ball.radius <= brick.y + brick.height) {
            brick.alive = false;
            score += 10; // Score per brick
            // Bounce: depending on which side
            let overlapLeft = (ball.x + ball.radius) - brick.x;
            let overlapRight = (brick.x + brick.width) - (ball.x - ball.radius);
            let overlapTop = (ball.y + ball.radius) - brick.y;
            let overlapBottom = (brick.y + brick.height) - (ball.y - ball.radius);
            let minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
            if (minOverlap === overlapLeft || minOverlap === overlapRight) {
                ball.vx = -ball.vx;
            } else {
                ball.vy = -ball.vy;
            }
        }
    });
}

function ballWallCollision() {
    if (ball.x - ball.radius <= 0 || ball.x + ball.radius >= CANVAS_WIDTH) {
        ball.vx = -ball.vx;
    }
    if (ball.y - ball.radius <= 0) {
        ball.vy = -ball.vy;
    }
    if (ball.y + ball.radius >= CANVAS_HEIGHT) {
        lives--;
        if (lives <= 0) {
            gameRunning = false;
            alert('Game Over!');
        } else {
            // Reset ball
            ball.x = CANVAS_WIDTH / 2;
            ball.y = CANVAS_HEIGHT / 2;
            ball.vx = BALL_BASE_SPEED * (Math.random() > 0.5 ? 1 : -1);
            ball.vy = -BALL_BASE_SPEED;
            ball.speed = BALL_BASE_SPEED;
        }
    }
}

// Update game
function update() {
    if (!gameRunning) return;

    // Update paddle velocity
    paddle.dx = 0; // Reset, will be set in mousemove

    // Update ball
    ball.x += ball.vx;
    ball.y += ball.vy;

    // Collisions
    ballWallCollision();
    ballPaddleCollision();
    ballBrickCollision();

    // Check win
    if (bricks.every(brick => !brick.alive)) {
        gameRunning = false;
        alert('You Win!');
    }
}

// Draw game
function draw() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    drawBricks();
    drawPaddle();
    drawBall();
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

// Mouse control
canvas.addEventListener('mousemove', (e) => {
    let rect = canvas.getBoundingClientRect();
    let mouseX = e.clientX - rect.left;
    paddle.dx = mouseX - (paddle.x + paddle.width / 2); // Velocity
    paddle.x = mouseX - paddle.width / 2;
    // Clamp
    if (paddle.x < 0) paddle.x = 0;
    if (paddle.x + paddle.width > CANVAS_WIDTH) paddle.x = CANVAS_WIDTH - paddle.width;
});

// Pause with ESC
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        paused = !paused;
    }
});

// Start game
initBricks();
gameLoop();