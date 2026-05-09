const canvas = document.getElementById('aquarium');
const ctx = canvas.getContext('2d');

const FISH_TYPES = {
  goldfish: { name: '金鱼', color: '#FFD700', pattern: 'solid' },
  betta: { name: '斗鱼', color: '#8B008B', pattern: 'stripes' },
  neon: { name: '霓虹灯', color: '#00CED1', pattern: 'gradient' },
  clownfish: { name: '小丑鱼', color: '#FF6347', pattern: 'clown' },
  mixed: { name: '混血鱼', color: '#9370DB', pattern: 'spots' }
};

const DECORATION_COLORS = {
  coral: '#FF6B6B',
  seaweed: '#2ECC71',
  rock: '#7F8C8D',
  shell: '#F5DEB3',
  treasure: '#FFD700',
  castle: '#8E44AD',
  oxygen: '#3498DB',
  thermometer: '#E74C3C'
};

const CHANGE_WATER_COOLDOWN = 10000;
const HATCH_TIME = 300;

let gameState = {
  user: null,
  tank: null,
  fish: [],
  food: [],
  decorations: [],
  eggs: [],
  messages: [],
  shopItems: []
};

let isVisitorMode = false;
let lastChangeWaterTime = 0;
let offlineProcessed = false;

let lastGameTick = 0;
let lastSyncTime = 0;
let lastTime = performance.now();
let hoveredFish = null;

function resizeCanvas() {
  const container = canvas.parentElement;
  const rect = container.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = 500;
}

async function apiGet(url) {
  const response = await fetch(url);
  return response.json();
}

async function apiPost(url, data) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  return response.json();
}

async function apiPut(url, data) {
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  return response.json();
}

async function apiDelete(url) {
  const response = await fetch(url, { method: 'DELETE' });
  return response.json();
}

async function fetchFullGameState() {
  const state = await apiGet('/api/full-state');
  gameState.user = state.user;
  gameState.tank = state.tank;
  gameState.fish = state.fish.filter(f => f.is_egg === 0);
  gameState.food = state.food;
  gameState.decorations = state.decorations;
  gameState.eggs = state.fish.filter(f => f.is_egg === 1);
  gameState.messages = state.messages;
  gameState.shopItems = state.shopItems;
}

async function fetchGameState() {
  const state = await apiGet('/api/state');
  gameState.tank = state.tank;
  gameState.fish = state.fish;
  gameState.food = state.food;
}

function processOfflineTime() {
  if (!gameState.tank || offlineProcessed) return;
  
  const now = Math.floor(Date.now() / 1000);
  const lastSync = gameState.tank.last_water_change;
  const offlineSeconds = now - lastSync;
  
  if (offlineSeconds > 60) {
    const hoursOffline = Math.min(offlineSeconds / 3600, 24);
    
    gameState.tank.water_quality = Math.max(0, Math.min(100, gameState.tank.water_quality - hoursOffline * 5));
    
    gameState.fish.forEach(fish => {
      fish.hunger = Math.max(0, Math.min(100, fish.hunger - hoursOffline * 15));
      
      if (fish.hunger < 20) {
        fish.health = Math.max(0, Math.min(100, fish.health - hoursOffline * 10));
      }
      
      if (gameState.tank.water_quality < 30) {
        fish.health = Math.max(0, Math.min(100, fish.health - hoursOffline * 5));
      }
    });
    
    gameState.fish = gameState.fish.filter(fish => fish.health > 0);
  }
  
  offlineProcessed = true;
  updateUI();
}

function updateUI() {
  if (gameState.tank) {
    document.getElementById('water-quality').textContent = `${Math.round(gameState.tank.water_quality)}%`;
  }
  
  if (gameState.fish) {
    const liveFish = gameState.fish.filter(f => !f.is_egg);
    document.getElementById('fish-count').textContent = liveFish.length;
  }
  
  if (gameState.eggs) {
    document.getElementById('egg-count').textContent = gameState.eggs.length;
  }
  
  if (gameState.user) {
    document.getElementById('coins-display').textContent = `💰 金币: ${gameState.user.coins}`;
  }
  
  updateBreedSelectors();
  updateShopUI();
}

function updateBreedSelectors() {
  const select1 = document.getElementById('breed-fish1');
  const select2 = document.getElementById('breed-fish2');
  
  const current1 = select1.value;
  const current2 = select2.value;
  
  select1.innerHTML = '<option value="">选择第一条鱼</option>';
  select2.innerHTML = '<option value="">选择第二条鱼</option>';
  
  gameState.fish
    .filter(f => !f.is_egg)
    .forEach(fish => {
      const fishType = FISH_TYPES[fish.type] || FISH_TYPES.goldfish;
      const option = `<option value="${fish.id}">${fish.name || fishType.name} (Lv.${Math.floor(fish.size)})</option>`;
      select1.innerHTML += option;
      select2.innerHTML += option;
    });
  
  if (current1) select1.value = current1;
  if (current2) select2.value = current2;
}

function updateShopUI() {
  const shopContainer = document.getElementById('shop-items');
  if (!shopContainer || !gameState.shopItems) return;
  
  shopContainer.innerHTML = gameState.shopItems.map(item => `
    <div class="shop-item" onclick="buyDecoration('${item.type}', ${item.price})">
      <div class="shop-item-name">${item.name}</div>
      <div class="shop-item-price">💰 ${item.price}</div>
    </div>
  `).join('');
}

async function buyDecoration(type, price) {
  if (!gameState.user || gameState.user.coins < price) {
    alert('金币不足！');
    return;
  }
  
  const x = 10 + Math.random() * 80;
  const y = 60 + Math.random() * 30;
  
  try {
    await apiPost('/api/decorations', { type, x, y, price });
    await fetchFullGameState();
    updateUI();
    alert(`成功购买装饰品！`);
  } catch (err) {
    alert('购买失败：' + err.message);
  }
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  
  const waterQuality = gameState.tank ? gameState.tank.water_quality : 100;
  const blueTint = waterQuality / 100;
  
  gradient.addColorStop(0, `rgba(100, 180, 255, ${0.3 + blueTint * 0.4})`);
  gradient.addColorStop(0.5, `rgba(50, 130, 200, ${0.5 + blueTint * 0.3})`);
  gradient.addColorStop(1, `rgba(20, 80, 140, ${0.7 + blueTint * 0.2})`);
  
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (i + 1) * canvas.height / 11);
    ctx.lineTo(canvas.width, (i + 1) * canvas.height / 11);
    ctx.stroke();
  }
}

function drawDecorations(time) {
  if (!gameState.decorations) return;
  
  gameState.decorations.forEach(dec => {
    const x = (dec.x / 100) * canvas.width;
    const y = (dec.y / 100) * canvas.height;
    const color = DECORATION_COLORS[dec.type] || '#666';
    
    ctx.fillStyle = color;
    
    switch (dec.type) {
      case 'coral':
        drawCoral(x, y, dec.scale, time);
        break;
      case 'seaweed':
        drawSeaweed(x, y, dec.scale, time);
        break;
      case 'rock':
        drawRock(x, y, dec.scale);
        break;
      case 'shell':
        drawShell(x, y, dec.scale);
        break;
      case 'treasure':
        drawTreasure(x, y, dec.scale);
        break;
      case 'castle':
        drawCastle(x, y, dec.scale);
        break;
      case 'oxygen':
        drawOxygen(x, y, dec.scale, time);
        break;
      case 'thermometer':
        drawThermometer(x, y, dec.scale);
        break;
    }
  });
}

function drawCoral(x, y, scale, time) {
  const sway = Math.sin(time * 0.002) * 3;
  
  ctx.fillStyle = '#FF6B6B';
  for (let i = 0; i < 5; i++) {
    const offsetX = (i - 2) * 8 + sway;
    ctx.beginPath();
    ctx.moveTo(x + offsetX, y);
    ctx.lineTo(x + offsetX - 5, y - 25 * scale);
    ctx.lineTo(x + offsetX + 5, y - 25 * scale);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSeaweed(x, y, scale, time) {
  const sway = Math.sin(time * 0.003) * 10;
  
  ctx.strokeStyle = '#2ECC71';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  
  for (let i = 0; i < 3; i++) {
    const offsetX = (i - 1) * 15;
    ctx.beginPath();
    ctx.moveTo(x + offsetX, y);
    ctx.quadraticCurveTo(
      x + offsetX + sway,
      y - 30 * scale,
      x + offsetX + sway * 1.5,
      y - 60 * scale
    );
    ctx.stroke();
  }
}

function drawRock(x, y, scale) {
  ctx.fillStyle = '#7F8C8D';
  ctx.beginPath();
  ctx.ellipse(x, y, 25 * scale, 15 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = '#95A5A6';
  ctx.beginPath();
  ctx.ellipse(x - 5, y - 3, 15 * scale, 10 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawShell(x, y, scale) {
  ctx.fillStyle = '#F5DEB3';
  ctx.beginPath();
  ctx.ellipse(x, y, 20 * scale, 12 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.strokeStyle = '#DEB887';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(x, y, (15 - i * 4) * scale, (8 - i * 2) * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawTreasure(x, y, scale) {
  ctx.fillStyle = '#8B4513';
  ctx.fillRect(x - 20 * scale, y - 15 * scale, 40 * scale, 30 * scale);
  
  ctx.fillStyle = '#FFD700';
  ctx.fillRect(x - 18 * scale, y - 13 * scale, 36 * scale, 8 * scale);
  
  ctx.fillStyle = '#FFD700';
  ctx.beginPath();
  ctx.arc(x, y, 5 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawCastle(x, y, scale) {
  ctx.fillStyle = '#8E44AD';
  
  ctx.fillRect(x - 30 * scale, y - 40 * scale, 20 * scale, 40 * scale);
  ctx.fillRect(x + 10 * scale, y - 40 * scale, 20 * scale, 40 * scale);
  
  ctx.fillRect(x - 15 * scale, y - 30 * scale, 30 * scale, 30 * scale);
  
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(x - 30 * scale + i * 8 * scale, y - 48 * scale, 6 * scale, 8 * scale);
  }
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(x + 10 * scale + i * 8 * scale, y - 48 * scale, 6 * scale, 8 * scale);
  }
}

function drawOxygen(x, y, scale, time) {
  ctx.fillStyle = '#3498DB';
  ctx.fillRect(x - 15 * scale, y - 20 * scale, 30 * scale, 40 * scale);
  
  ctx.fillStyle = '#2980B9';
  ctx.fillRect(x - 5 * scale, y - 25 * scale, 10 * scale, 8 * scale);
  
  for (let i = 0; i < 3; i++) {
    const bubbleY = y - 30 * scale - ((time * 0.05 + i * 20) % 60);
    const bubbleSize = 3 + Math.sin(time * 0.01 + i) * 2;
    
    ctx.fillStyle = 'rgba(52, 152, 219, 0.5)';
    ctx.beginPath();
    ctx.arc(x + (i - 1) * 8, bubbleY, bubbleSize * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawThermometer(x, y, scale) {
  ctx.fillStyle = '#95A5A6';
  ctx.fillRect(x - 3 * scale, y - 40 * scale, 6 * scale, 50 * scale);
  
  const temp = 25 + (gameState.tank ? (100 - gameState.tank.water_quality) * 0.2 : 0);
  const fillHeight = Math.min(40, (temp - 15) * 2) * scale;
  
  ctx.fillStyle = '#E74C3C';
  ctx.fillRect(x - 2 * scale, y - fillHeight, 4 * scale, fillHeight);
  
  ctx.beginPath();
  ctx.arc(x, y + 8 * scale, 8 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawFood(time) {
  if (!gameState.food) return;
  
  gameState.food.forEach(food => {
    const x = (food.x / 100) * canvas.width;
    const y = (food.y / 100) * canvas.height;
    
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, 5);
    gradient.addColorStop(0, '#FFD700');
    gradient.addColorStop(1, '#FFA500');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.strokeStyle = 'rgba(255, 165, 0, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
}

function drawEggs(time) {
  if (!gameState.eggs) return;
  
  gameState.eggs.forEach(egg => {
    const x = (egg.x / 100) * canvas.width;
    const y = (egg.y / 100) * canvas.height;
    
    const pulse = Math.sin(time * 0.005) * 0.2 + 1;
    
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, 15 * pulse);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    gradient.addColorStop(0.5, 'rgba(200, 200, 255, 0.7)');
    gradient.addColorStop(1, 'rgba(150, 150, 255, 0.3)');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(x, y, 12 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    
    const now = Math.floor(Date.now() / 1000);
    const remaining = Math.max(0, (egg.hatch_time || 0) - now);
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.font = '10px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`${minutes}:${seconds.toString().padStart(2, '0')}`, x, y + 25);
  });
}

function drawFish(time) {
  if (!gameState.fish) return;
  
  gameState.fish
    .filter(f => !f.is_egg)
    .forEach(fish => {
      const x = (fish.x / 100) * canvas.width;
      const y = (fish.y / 100) * canvas.height;
      const size = fish.size || 1;
      const fishType = FISH_TYPES[fish.type] || FISH_TYPES.goldfish;
      const isSick = fish.health < 50;
      
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(fish.angle || 0);
      
      const bodyWidth = 20 + size * 3;
      const bodyHeight = 12 + size * 2;
      
      const tailWag = Math.sin(time * 0.01 + fish.id) * 0.3;
      
      let bodyColor = fishType.color;
      if (isSick) {
        bodyColor = mixColors(fishType.color, '#444444', 0.5);
      }
      
      const bodyGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, bodyWidth);
      bodyGradient.addColorStop(0, bodyColor);
      bodyGradient.addColorStop(1, darkenColor(bodyColor, 30));
      
      ctx.fillStyle = bodyGradient;
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyWidth / 2, bodyHeight / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.save();
      ctx.translate(-bodyWidth / 2, 0);
      ctx.rotate(tailWag);
      
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-bodyWidth / 2, -bodyHeight / 1.5);
      ctx.lineTo(-bodyWidth / 2.5, 0);
      ctx.lineTo(-bodyWidth / 2, bodyHeight / 1.5);
      ctx.closePath();
      ctx.fill();
      
      ctx.restore();
      
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(bodyWidth / 4, -2, 3, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(bodyWidth / 4 + 1, -2, 1.5, 0, Math.PI * 2);
      ctx.fill();
      
      if (fishType.pattern === 'stripes') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(-bodyWidth / 4 + i * 8, -bodyHeight / 2, 3, bodyHeight);
        }
      } else if (fishType.pattern === 'spots') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(
            (i - 2) * 5 + (Math.random() - 0.5) * 5,
            (i - 2) * 2 + (Math.random() - 0.5) * 5,
            2,
            0, Math.PI * 2
          );
          ctx.fill();
        }
      } else if (fishType.pattern === 'clown') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-bodyWidth / 6, -bodyHeight / 2, 4, bodyHeight);
        ctx.fillRect(bodyWidth / 10, -bodyHeight / 2, 4, bodyHeight);
      }
      
      if (isSick) {
        ctx.fillStyle = 'rgba(139, 69, 19, 0.6)';
        ctx.beginPath();
        ctx.arc(0, 5, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(5, -3, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      
      ctx.restore();
      
      if (hoveredFish === fish) {
        drawTooltip(fish, x, y);
      }
    });
}

function drawTooltip(fish, x, y) {
  const tooltip = document.getElementById('tooltip');
  if (!tooltip) return;
  
  const fishType = FISH_TYPES[fish.type] || FISH_TYPES.goldfish;
  const isSick = fish.health < 50;
  
  const healthColor = isSick ? '#ff6b6b' : '#6BCB77';
  const hungerColor = fish.hunger < 30 ? '#ff6b6b' : '#FFD93D';
  
  tooltip.innerHTML = `
    <div class="fish-info"><strong>${fish.name || fishType.name}</strong> (Lv.${Math.floor(fish.size)})</div>
    <div class="fish-info">❤️ 健康: <span style="color:${healthColor}">${Math.round(fish.health)}%</span></div>
    <div class="fish-info">🍞 饱食: <span style="color:${hungerColor}">${Math.round(fish.hunger)}%</span></div>
    ${isSick ? '<div class="sick">⚠️ 生病了！需要照顾</div>' : ''}
  `;
  
  const rect = canvas.getBoundingClientRect();
  tooltip.style.left = `${rect.left + x + 20}px`;
  tooltip.style.top = `${rect.top + y - 80}px`;
  tooltip.classList.remove('hidden');
}

function drawBubbles(time) {
  const bubbleCount = 15;
  
  for (let i = 0; i < bubbleCount; i++) {
    const seed = i * 137.5;
    const x = (seed % canvas.width);
    const phase = (time * 0.02 + seed) % 100;
    const y = canvas.height - (phase / 100) * canvas.height;
    const size = 2 + Math.sin(time * 0.001 + seed) * 1 + (i % 3);
    const alpha = 0.3 - (phase / 100) * 0.3;
    
    ctx.beginPath();
    ctx.arc(x + Math.sin(time * 0.001 + seed) * 10, y, size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fill();
    
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 2})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function mixColors(color1, color2, ratio) {
  const hex1 = color1.replace('#', '');
  const hex2 = color2.replace('#', '');
  
  const r1 = parseInt(hex1.substr(0, 2), 16);
  const g1 = parseInt(hex1.substr(2, 2), 16);
  const b1 = parseInt(hex1.substr(4, 2), 16);
  
  const r2 = parseInt(hex2.substr(0, 2), 16);
  const g2 = parseInt(hex2.substr(2, 2), 16);
  const b2 = parseInt(hex2.substr(4, 2), 16);
  
  const r = Math.round(r1 + (r2 - r1) * ratio);
  const g = Math.round(g1 + (g2 - g1) * ratio);
  const b = Math.round(b1 + (b2 - b1) * ratio);
  
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function darkenColor(color, percent) {
  const hex = color.replace('#', '');
  const r = Math.max(0, parseInt(hex.substr(0, 2), 16) - percent);
  const g = Math.max(0, parseInt(hex.substr(2, 2), 16) - percent);
  const b = Math.max(0, parseInt(hex.substr(4, 2), 16) - percent);
  
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function render(time) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  drawBackground();
  drawDecorations(time);
  drawBubbles(time);
  drawFood(time);
  drawEggs(time);
  drawFish(time);
  
  requestAnimationFrame(render);
}

function updateFishAI(fish, deltaTime) {
  const behavior = getFishBehavior(fish);
  
  switch (behavior) {
    case 'swim':
      updateSwimmingBehavior(fish, deltaTime);
      break;
    case 'chase':
      updateChasingBehavior(fish, deltaTime);
      break;
    case 'idle':
      updateIdleBehavior(fish, deltaTime);
      break;
  }
  
  fish.tailPhase = (fish.tailPhase || 0) + deltaTime * 0.01;
  
  keepFishInBounds(fish);
}

function getFishBehavior(fish) {
  const nearbyFood = findNearbyFood(fish);
  
  if (fish.hunger < 70 && nearbyFood) {
    return 'chase';
  }
  
  return 'swim';
}

function findNearbyFood(fish) {
  if (!gameState.food || gameState.food.length === 0) return null;
  
  const fishX = fish.x;
  const fishY = fish.y;
  
  let nearest = null;
  let nearestDist = Infinity;
  
  gameState.food.forEach(food => {
    if (food.eaten) return;
    
    const dx = food.x - fishX;
    const dy = food.y - fishY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = food;
    }
  });
  
  return nearest && nearestDist < 50 ? nearest : null;
}

function updateSwimmingBehavior(fish, deltaTime) {
  const speed = 0.5 + (fish.size || 1) * 0.1;
  
  if (!fish.vx || !fish.vy) {
    fish.vx = 0;
    fish.vy = 0;
  }
  
  if (Math.random() < 0.01) {
    fish.vx += (Math.random() - 0.5) * 0.5;
    fish.vy += (Math.random() - 0.5) * 0.5;
  }
  
  const maxSpeed = speed * 0.1;
  const currentSpeed = Math.sqrt(fish.vx * fish.vx + fish.vy * fish.vy);
  if (currentSpeed > maxSpeed) {
    fish.vx = (fish.vx / currentSpeed) * maxSpeed;
    fish.vy = (fish.vy / currentSpeed) * maxSpeed;
  }
  
  fish.x += fish.vx * deltaTime * 0.1;
  fish.y += fish.vy * deltaTime * 0.1;
  
  if (Math.abs(fish.vx) > 0.01) {
    fish.angle = fish.vx > 0 ? 0 : Math.PI;
  }
}

function updateChasingBehavior(fish, deltaTime) {
  const food = findNearbyFood(fish);
  if (!food) {
    updateSwimmingBehavior(fish, deltaTime);
    return;
  }
  
  const dx = food.x - fish.x;
  const dy = food.y - fish.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  
  if (dist < 3) {
    fish.hunger = Math.min(100, fish.hunger + 20);
    food.eaten = true;
    return;
  }
  
  const speed = 0.3;
  fish.vx = (dx / dist) * speed;
  fish.vy = (dy / dist) * speed;
  
  fish.x += fish.vx * deltaTime * 0.1;
  fish.y += fish.vy * deltaTime * 0.1;
  
  fish.angle = fish.vx > 0 ? 0 : Math.PI;
}

function updateIdleBehavior(fish, deltaTime) {
  fish.vx = (fish.vx || 0) * 0.95;
  fish.vy = (fish.vy || 0) * 0.95;
  
  fish.x += fish.vx * deltaTime * 0.1;
  fish.y += fish.vy * deltaTime * 0.1;
}

function keepFishInBounds(fish) {
  const margin = 5;
  const bounce = 0.3;
  
  if (fish.x < margin) {
    fish.x = margin;
    fish.vx = Math.abs(fish.vx || 0) * bounce + 0.1;
  }
  
  if (fish.x > 100 - margin) {
    fish.x = 100 - margin;
    fish.vx = -Math.abs(fish.vx || 0) * bounce - 0.1;
  }
  
  if (fish.y < margin) {
    fish.y = margin;
    fish.vy = Math.abs(fish.vy || 0) * bounce + 0.1;
  }
  
  if (fish.y > 100 - margin) {
    fish.y = 100 - margin;
    fish.vy = -Math.abs(fish.vy || 0) * bounce - 0.1;
  }
}

function updateGameState(deltaTime) {
  if (!gameState.fish) return;
  
  const availableFood = [...(gameState.food || [])];
  
  gameState.fish
    .filter(f => !f.is_egg)
    .forEach(fish => {
      updateFishAI(fish, deltaTime);
      
      fish.hunger = Math.max(0, Math.min(100, fish.hunger - deltaTime * 0.001));
      
      let healthChange = 0;
      if (fish.hunger < 20) {
        healthChange -= deltaTime * 0.005;
      }
      
      if (gameState.tank && gameState.tank.water_quality < 30) {
        healthChange -= deltaTime * 0.003;
      }
      
      fish.health = Math.max(0, Math.min(100, fish.health + healthChange));
      
      if (fish.hunger > 70 && fish.health > 50) {
        fish.size = Math.min(10, fish.size + deltaTime * 0.00005);
      }
    });
  
  gameState.fish = gameState.fish.filter(f => f.is_egg || f.health > 0);
  
  if (gameState.food) {
    gameState.food = gameState.food.filter(f => !f.eaten);
    
    gameState.food.forEach(food => {
      food.y = Math.min(95, (food.y || 50) + deltaTime * 0.001);
      food.x = (food.x || 50) + Math.sin(Date.now() * 0.001 + food.id) * 0.01;
    });
  }
  
  if (gameState.tank) {
    gameState.tank.water_quality = Math.max(0, Math.min(100, gameState.tank.water_quality - deltaTime * 0.0005));
  }
  
  checkEggHatching();
}

function checkEggHatching() {
  if (!gameState.eggs) return;
  
  const now = Math.floor(Date.now() / 1000);
  
  gameState.eggs.forEach(egg => {
    if (egg.hatch_time && now >= egg.hatch_time) {
      hatchEgg(egg.id);
    }
  });
}

async function hatchEgg(eggId) {
  try {
    await apiPost(`/api/hatch/${eggId}`, {});
    await fetchFullGameState();
    updateUI();
    showNotification('🎉 鱼卵孵化成功！');
  } catch (err) {
    console.error('孵化失败:', err);
  }
}

function showNotification(message) {
  const existing = document.querySelector('.notification');
  if (existing) existing.remove();
  
  const notification = document.createElement('div');
  notification.className = 'notification';
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: rgba(42, 82, 152, 0.95);
    color: white;
    padding: 15px 25px;
    border-radius: 10px;
    z-index: 10000;
    font-weight: bold;
    animation: slideIn 0.3s ease-out;
    box-shadow: 0 5px 20px rgba(0,0,0,0.3);
  `;
  notification.textContent = message;
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.style.animation = 'slideOut 0.3s ease-out';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

function initEventListeners() {
  const btnAddFish = document.getElementById('btn-add-fish');
  const btnFeed = document.getElementById('btn-feed');
  const btnChangeWater = document.getElementById('btn-change-water');
  const btnBreed = document.getElementById('btn-breed');
  const btnToggleVisitor = document.getElementById('btn-toggle-visitor');
  const btnOpenMessages = document.getElementById('btn-open-messages');
  const btnSendMessage = document.getElementById('btn-send-message');
  const modalClose = document.getElementById('modal-close');
  const modalOverlay = document.getElementById('modal-overlay');
  
  btnAddFish.addEventListener('click', async () => {
    const fishType = document.getElementById('fish-type').value;
    try {
      await apiPost('/api/fish', { type: fishType });
      await fetchFullGameState();
      updateUI();
      showNotification(`成功放入 ${FISH_TYPES[fishType].name}！`);
    } catch (err) {
      alert('添加鱼失败：' + err.message);
    }
  });
  
  btnFeed.addEventListener('click', () => {
    addFood();
  });
  
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    addFood(x, y);
  });
  
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    hoveredFish = null;
    
    if (gameState.fish) {
      for (const fish of gameState.fish) {
        if (fish.is_egg) continue;
        
        const dx = fish.x - x;
        const dy = fish.y - y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < 5) {
          hoveredFish = fish;
          break;
        }
      }
    }
    
    const tooltip = document.getElementById('tooltip');
    if (!hoveredFish && tooltip) {
      tooltip.classList.add('hidden');
    }
  });
  
  canvas.addEventListener('mouseleave', () => {
    hoveredFish = null;
    const tooltip = document.getElementById('tooltip');
    if (tooltip) tooltip.classList.add('hidden');
  });
  
  btnChangeWater.addEventListener('click', () => {
    const now = Date.now();
    if (now - lastChangeWaterTime < CHANGE_WATER_COOLDOWN) {
      const remainingSeconds = Math.ceil((CHANGE_WATER_COOLDOWN - (now - lastChangeWaterTime)) / 1000);
      btnChangeWater.textContent = `🔄 请等待 ${remainingSeconds}s`;
      btnChangeWater.disabled = true;
      return;
    }
    
    lastChangeWaterTime = now;
    btnChangeWater.disabled = true;
    btnChangeWater.textContent = '🔄 换水中...';
    
    changeWater().then(() => {
      btnChangeWater.textContent = '🔄 换水';
      setTimeout(() => {
        btnChangeWater.disabled = false;
      }, CHANGE_WATER_COOLDOWN);
    }).catch(() => {
      btnChangeWater.textContent = '🔄 换水';
      btnChangeWater.disabled = false;
    });
  });
  
  btnBreed.addEventListener('click', async () => {
    const fish1Id = parseInt(document.getElementById('breed-fish1').value);
    const fish2Id = parseInt(document.getElementById('breed-fish2').value);
    
    if (!fish1Id || !fish2Id) {
      alert('请选择两条鱼');
      return;
    }
    
    if (fish1Id === fish2Id) {
      alert('请选择两条不同的鱼');
      return;
    }
    
    try {
      const result = await apiPost('/api/breed', { fish1Id, fish2Id });
      if (result.error) {
        alert(result.error);
        return;
      }
      await fetchFullGameState();
      updateUI();
      showNotification('🥚 成功产卵！5分钟后孵化');
    } catch (err) {
      alert('繁殖失败：' + (err.error || err.message));
    }
  });
  
  btnToggleVisitor.addEventListener('click', () => {
    isVisitorMode = !isVisitorMode;
    const visitorControls = document.getElementById('visitor-controls');
    const visitorModeText = document.getElementById('visitor-mode');
    
    if (isVisitorMode) {
      visitorControls.classList.remove('hidden');
      visitorModeText.textContent = '👥 访客模式';
      showNotification('已切换到访客模式，可以留言和送礼！');
    } else {
      visitorControls.classList.add('hidden');
      visitorModeText.textContent = '🏠 主人模式';
      showNotification('已切换到主人模式');
    }
  });
  
  btnOpenMessages.addEventListener('click', () => {
    showMessagesModal();
  });
  
  btnSendMessage.addEventListener('click', async () => {
    const content = document.getElementById('message-content').value.trim();
    const giftAmount = parseInt(document.getElementById('gift-amount').value) || 0;
    
    if (!content) {
      alert('请输入留言内容');
      return;
    }
    
    try {
      await apiPost('/api/messages', {
        content,
        giftType: giftAmount > 0 ? 'coins' : null,
        giftAmount
      });
      await fetchFullGameState();
      updateUI();
      document.getElementById('message-content').value = '';
      document.getElementById('gift-amount').value = 0;
      showNotification('留言发送成功！');
    } catch (err) {
      alert('发送失败：' + (err.error || err.message));
    }
  });
  
  modalClose.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
  });
  
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) {
      modalOverlay.classList.add('hidden');
    }
  });
}

function showMessagesModal() {
  const overlay = document.getElementById('modal-overlay');
  const title = document.getElementById('modal-title');
  const content = document.getElementById('modal-content');
  
  title.textContent = '📬 留言板';
  
  if (!gameState.messages || gameState.messages.length === 0) {
    content.innerHTML = '<p style="text-align: center; color: #666; padding: 20px;">暂无留言</p>';
  } else {
    content.innerHTML = '<div class="message-list">' + gameState.messages.map(msg => `
      <div class="message-item">
        <div class="message-header">
          <span class="message-from">${msg.from_user_name || '访客'}</span>
          <span>${new Date(msg.created_at * 1000).toLocaleString()}</span>
        </div>
        <div class="message-body">${msg.content}</div>
        ${msg.gift_type === 'coins' ? `<div class="message-gift">🎁 赠送了 ${msg.gift_amount} 金币</div>` : ''}
      </div>
    `).join('') + '</div>';
  }
  
  overlay.classList.remove('hidden');
}

async function addFood(x = null, y = null) {
  if (x === null) x = 20 + Math.random() * 60;
  if (y === null) y = 10 + Math.random() * 10;
  
  try {
    await apiPost('/api/food', { x, y });
    await fetchFullGameState();
  } catch (err) {
    console.error('投食失败:', err);
  }
}

async function changeWater() {
  try {
    await apiPost('/api/change-water', {});
    await fetchFullGameState();
    updateUI();
    showNotification('水质已恢复清洁！');
  } catch (err) {
    console.error('换水失败:', err);
  }
}

async function syncGameState() {
  if (!gameState.fish) return;
  
  gameState.fish.forEach(fish => {
    if (!fish.is_egg) {
      apiPut(`/api/fish/${fish.id}`, fish);
    }
  });
  
  if (gameState.tank) {
    apiPut('/api/tank/water', { quality: gameState.tank.water_quality });
  }
}

function gameLoop(time) {
  const deltaTime = time - lastTime;
  lastTime = time;
  
  if (deltaTime < 1000) {
    updateGameState(deltaTime);
  }
  
  if (time - lastSyncTime > 5000) {
    syncGameState();
    lastSyncTime = time;
  }
  
  updateUI();
  
  requestAnimationFrame(gameLoop);
}

async function init() {
  resizeCanvas();
  initEventListeners();
  
  await fetchFullGameState();
  
  processOfflineTime();
  
  gameState.fish.forEach(fish => {
    fish.vx = 0;
    fish.vy = 0;
    fish.targetX = null;
    fish.targetY = null;
    fish.tailPhase = Math.random() * Math.PI * 2;
    fish.hunger = Math.max(0, Math.min(100, fish.hunger));
    fish.health = Math.max(0, Math.min(100, fish.health));
  });
  
  lastTime = performance.now();
  lastSyncTime = performance.now();
  
  requestAnimationFrame(render);
  requestAnimationFrame(gameLoop);
  
  window.addEventListener('resize', resizeCanvas);
  
  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from { transform: translateX(100%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
      from { transform: translateX(0); opacity: 1; }
      to { transform: translateX(100%); opacity: 0; }
    }
  `;
  document.head.appendChild(style);
}

init();
