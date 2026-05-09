const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const db = require('./database');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

app.get('/api/state', (req, res) => {
  res.json(db.getGameState());
});

app.post('/api/fish', (req, res) => {
  const { type, name } = req.body;
  if (!type) {
    return res.status(400).json({ error: '鱼的类型不能为空' });
  }
  const tank = db.getOrCreateTank();
  const fish = db.addFish(tank.id, type, name);
  res.json(fish);
});

app.put('/api/fish/:id', (req, res) => {
  const fishId = parseInt(req.params.id);
  const fish = db.getFish(fishId);
  if (!fish) {
    return res.status(404).json({ error: '鱼不存在' });
  }
  const updated = { ...fish, ...req.body };
  const result = db.updateFish(updated);
  res.json(result);
});

app.delete('/api/fish/:id', (req, res) => {
  const fishId = parseInt(req.params.id);
  db.removeFish(fishId);
  res.json({ success: true });
});

app.post('/api/feed/:id', (req, res) => {
  const fishId = parseInt(req.params.id);
  const result = db.feedFish(fishId);
  if (!result) {
    return res.status(404).json({ error: '鱼不存在' });
  }
  res.json(result);
});

app.post('/api/food', (req, res) => {
  const { x, y } = req.body;
  const tank = db.getOrCreateTank();
  const food = db.addFood(tank.id, x, y);
  res.json(food);
});

app.put('/api/food/:id/eat', (req, res) => {
  const foodId = parseInt(req.params.id);
  db.markFoodEaten(foodId);
  res.json({ success: true });
});

app.post('/api/change-water', (req, res) => {
  const tank = db.changeWater();
  res.json(tank);
});

app.put('/api/tank/water', (req, res) => {
  const { quality } = req.body;
  const tank = db.updateTankWater(quality);
  res.json(tank);
});

app.get('/api/full-state', (req, res) => {
  res.json(db.getFullGameState());
});

app.get('/api/user', (req, res) => {
  const user = db.getUser();
  res.json(user);
});

app.put('/api/user/coins', (req, res) => {
  const { amount, action } = req.body;
  let result;
  if (action === 'add') {
    result = db.addCoins(1, amount);
  } else if (action === 'spend') {
    result = db.spendCoins(1, amount);
  }
  if (!result) {
    return res.status(400).json({ error: '余额不足' });
  }
  res.json(result);
});

app.get('/api/shop', (req, res) => {
  res.json(db.getShopItems());
});

app.post('/api/decorations', (req, res) => {
  const { type, x, y, scale, price } = req.body;
  
  const user = db.getUser();
  if (!user || user.coins < price) {
    return res.status(400).json({ error: '金币不足' });
  }
  
  db.spendCoins(1, price);
  const tank = db.getOrCreateTank();
  const decoration = db.addDecoration(tank.id, type, x, y, scale || 1);
  res.json(decoration);
});

app.delete('/api/decorations/:id', (req, res) => {
  const decorationId = parseInt(req.params.id);
  db.removeDecoration(decorationId);
  res.json({ success: true });
});

app.get('/api/messages', (req, res) => {
  res.json(db.getMessages(1));
});

app.post('/api/messages', (req, res) => {
  const { content, giftType, giftAmount } = req.body;
  if (!content) {
    return res.status(400).json({ error: '留言内容不能为空' });
  }
  
  const user = db.getUser();
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }
  
  if (giftType === 'coins' && giftAmount > 0) {
    if (user.coins < giftAmount) {
      return res.status(400).json({ error: '金币不足' });
    }
    db.spendCoins(1, giftAmount);
  }
  
  const tank = db.getOrCreateTank();
  const message = db.sendMessage(1, 1, content, giftType, giftAmount, tank.id);
  res.json(message);
});

app.post('/api/visitor-feed/:fishId', (req, res) => {
  const fishId = parseInt(req.params.fishId);
  const fish = db.feedFishAsVisitor(fishId);
  if (!fish) {
    return res.status(404).json({ error: '鱼不存在' });
  }
  db.addCoins(1, 2);
  res.json({ fish, coins: 2 });
});

app.post('/api/breed', (req, res) => {
  const { fish1Id, fish2Id } = req.body;
  
  if (!fish1Id || !fish2Id) {
    return res.status(400).json({ error: '请选择两条鱼' });
  }
  
  const fish1 = db.getFish(fish1Id);
  const fish2 = db.getFish(fish2Id);
  
  if (!fish1 || !fish2) {
    return res.status(404).json({ error: '鱼不存在' });
  }
  
  if (!db.canBreed(fish1, fish2)) {
    return res.status(400).json({ 
      error: '鱼不满足繁殖条件，需要等级≥5、健康≥70%、饱食≥50%' 
    });
  }
  
  const tank = db.getOrCreateTank();
  const egg = db.addEgg(tank.id, fish1Id, fish2Id);
  res.json(egg);
});

app.post('/api/hatch/:eggId', (req, res) => {
  const eggId = parseInt(req.params.eggId);
  const egg = db.getFish(eggId);
  
  if (!egg || egg.is_egg !== 1) {
    return res.status(404).json({ error: '鱼卵不存在' });
  }
  
  const now = Math.floor(Date.now() / 1000);
  if (now < egg.hatch_time) {
    return res.status(400).json({ 
      error: `鱼卵还需要 ${egg.hatch_time - now} 秒才能孵化` 
    });
  }
  
  const fish = db.hatchEgg(eggId);
  res.json(fish);
});

app.get('/api/eggs', (req, res) => {
  const tank = db.getOrCreateTank();
  res.json(db.getEggs(tank.id));
});

async function startServer() {
  await db.initDatabase();
  db.getOrCreateTank();
  
  app.listen(PORT, () => {
    console.log(`虚拟水族箱服务器已启动: http://localhost:${PORT}`);
  });
}

startServer();
