const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  // fill the viewport so game feels native on mobile
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
window.addEventListener('orientationchange', resizeCanvas);

// Audio: load sounds.json from likely locations and provide a play helper
let sounds = {};
let audioReady = false;
async function loadSounds() {
  const candidates = [
    'assets/audio/sounds.json',
    'FruitSlice/assets/audio/sounds.json',
    './FruitSlice/assets/audio/sounds.json'
  ];
  let data = null;
  let res = null;
  for (let url of candidates) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      res = r;
      data = await r.json();
      break;
    } catch (e) {
      // try next
    }
  }
  if (!data || !res) return;
  for (let key in data.sounds) {
    let s = data.sounds[key];
    // resolve file relative to sounds.json location
    let candidate = null;
    try {
      candidate = new URL(s.file, res.url).href;
    } catch (e) {
      candidate = s.file;
    }

    // try HEAD to see if file exists, otherwise try common fallbacks
    async function findWorkingUrl(url) {
      try {
        const check = await fetch(url, { method: 'HEAD' });
        if (check.ok) return url;
      } catch (e) {}
      // try appending .wav
      try {
        const alt = url + '.wav';
        const check2 = await fetch(alt, { method: 'HEAD' });
        if (check2.ok) return alt;
      } catch (e) {}
      // try appending .mp3.wav or .wav.wav if it already ends with extension
      try {
        const alt2 = url.replace(/(\.mp3|\.wav)$/i, '$1.wav');
        const check3 = await fetch(alt2, { method: 'HEAD' });
        if (check3.ok) return alt2;
      } catch (e) {}
      return url; // fallback, hope for the best
    }

    const finalUrl = await findWorkingUrl(candidate);
    let audio = new Audio(finalUrl);
    audio.loop = !!s.loop;
    audio.volume = typeof s.volume === 'number' ? s.volume : 1;
    sounds[key] = audio;
  }
  audioReady = true;
}
loadSounds();

function playSound(name) {
  if (!audioReady) return;
  const s = sounds[name];
  if (!s) return;
  try {
    if (s.loop) {
      if (s.paused) s.play().catch(()=>{});
      return s;
    }
    const inst = s.cloneNode();
    inst.volume = s.volume;
    inst.play().catch(()=>{});
    return inst;
  } catch (e) {
    const a = new Audio(s.src || s.currentSrc || s.file || '');
    a.volume = s.volume || 1;
    a.play().catch(()=>{});
    return a;
  }
}

let fruits = [];
let score = 0;
let swipe = [];

let spawnInterval = null;
let timeLeft = 60; // seconds
let timerInterval = null;
let gameOver = false;

class Fruit {
  constructor() {
    this.x = Math.random() * canvas.width;
    this.y = canvas.height + 90;
    this.r = 30;
    this.vx = (Math.random() - 0.5) * 4;
    this.vy = - (Math.random() * 8 + 10);
    this.type = Math.random() < 0.1 ? "bomb" : "fruit";
    const fruits = ["🍎","🍌","🍊","🍉","🍇","🍓","🥭"];
    this.emoji = this.type === "bomb" ? "💣" : fruits[Math.floor(Math.random() * fruits.length)];
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.3;
  }

  draw() {
    ctx.save();
    ctx.font = `${this.r * 2}px serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.emoji, this.x, this.y);
    ctx.restore();
  }
}
// ...existing code...

function spawnFruit() {
  if (gameOver) return;
  fruits.push(new Fruit());
  playSound('fruitDrop');
}

// ...existing code...
canvas.addEventListener("touchmove", e => {
  if (gameOver) return;
  e.preventDefault();
  let rect = canvas.getBoundingClientRect();
  let touch = e.touches[0];
  swipe.push({x: touch.clientX - rect.left, y: touch.clientY - rect.top});
  if (swipe.length > 20) swipe.shift();
});

canvas.addEventListener("pointermove", e => {
  if (gameOver) return;
  if (e.pointerType === 'mouse' && e.buttons === 0) return; // only when pressed
  let rect = canvas.getBoundingClientRect();
  swipe.push({x: e.clientX - rect.left, y: e.clientY - rect.top});
  if (swipe.length > 20) swipe.shift();
});

// start background music on first user interaction (avoids autoplay blocks)
canvas.addEventListener('pointerdown', () => {
  // start the game on first pointer interaction if not started
  if (!gameStarted) startGame();
});

// start overlay element
const startOverlay = document.getElementById('startOverlay');
let gameStarted = false;
function startGame() {
  if (gameStarted) return;
  gameStarted = true;
  if (startOverlay) startOverlay.style.display = 'none';
  ensureUI();
  startTimer();
  spawnInterval = setInterval(spawnFruit, 800);
  gameLoop();
  // try to play background music now that we have a user gesture
  if (audioReady && sounds.backgroundMusic) playSound('backgroundMusic');
}

if (startOverlay) {
  startOverlay.addEventListener('pointerdown', (e) => { e.preventDefault(); startGame(); });
  startOverlay.addEventListener('touchstart', (e) => { e.preventDefault(); startGame(); });
}

function ensureUI() {
  let hud = document.getElementById('hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'hud';
    hud.style.position = 'absolute';
    hud.style.top = '10px';
    hud.style.left = '50%';
    hud.style.transform = 'translateX(-50%)';
    hud.style.zIndex = '999';
    hud.style.display = 'flex';
    hud.style.gap = '20px';
    hud.style.fontSize = '20px';
    hud.style.color = 'white';
    document.body.appendChild(hud);
  }

  if (!document.getElementById('score')) {
    const s = document.createElement('div');
    s.id = 'score';
    s.innerText = score;
    hud.appendChild(s);
  } else {
    document.getElementById('score').innerText = score;
  }

  if (!document.getElementById('time')) {
    const t = document.createElement('div');
    t.id = 'time';
    t.innerText = `${timeLeft}s`;
    hud.appendChild(t);
  } else {
    document.getElementById('time').innerText = `${timeLeft}s`;
  }
}

function startTimer() {
  if (timerInterval) return;
  timerInterval = setInterval(() => {
    if (gameOver) return;
    timeLeft--;
    const timeEl = document.getElementById('time');
    if (timeEl) timeEl.innerText = `${timeLeft}s`;
    if (timeLeft <= 0) {
      endGame();
    }
  }, 1000);
}

function endGame(reason) {
  if (gameOver) return;
  gameOver = true;
  clearInterval(spawnInterval);
  clearInterval(timerInterval);
  // final UI update
  ensureUI();
  // play game over sound if available
  if (audioReady) playSound('gameOver');
  // show final message
  setTimeout(() => {
    alert(`Game Over! Score: ${score}${reason === 'bomb' ? ' (bomb)' : ''}`);
    location.reload();
  }, 50);
}

function detectSlice() {
  for (let i = fruits.length - 1; i >= 0; i--) {
    const f = fruits[i];
    for (let p of swipe) {
      let dx = p.x - f.x;
      let dy = p.y - f.y;
      if (Math.sqrt(dx*dx + dy*dy) < f.r) {
        if (f.type === "bomb") {
          if (audioReady) playSound('gameOver');
          endGame('bomb');
          return;
        } else {
          fruits.splice(i,1);
          if (audioReady) playSound('slice');
          score++;
          if (audioReady) playSound('score');
          const scoreEl = document.getElementById("score");
          if (scoreEl) scoreEl.innerText = score;
          break;
        }
      }
    }
  }
}

function gameLoop() {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  // draw swipe trail
  if (swipe.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(swipe[0].x,swipe[0].y);
    for (let i = 1; i < swipe.length; i++) {
      ctx.lineTo(swipe[i].x,swipe[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }
  fruits.forEach(f => {
    f.update();
    f.draw();
  });
  detectSlice();
  if (!gameOver) {
    requestAnimationFrame(gameLoop);
  }
}

// show start overlay until user interaction
if (!gameStarted && startOverlay) {
  startOverlay.style.display = 'flex';
} else if (!gameStarted) {
  // fallback: start immediately when no overlay present
  startGame();
}