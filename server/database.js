const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let db = null;
const dbPath = path.join(__dirname, '../data/aquarium.db');

function getCurrentTimestamp() {
  return Math.floor(Date.now() / 1000);
}

async function initDatabase() {
  const SQL = await initSqlJs();
  
  let fileBuffer = null;
  if (fs.existsSync(dbPath)) {
    fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT DEFAULT '访客',
      coins INTEGER DEFAULT 100,
      last_visit INTEGER DEFAULT (strftime('%s', 'now')),
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS tanks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER DEFAULT 1,
      name TEXT DEFAULT '我的鱼缸',
      water_quality INTEGER DEFAULT 100,
      last_water_change INTEGER DEFAULT (strftime('%s', 'now')),
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS fish (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tank_id INTEGER NOT NULL,
      name TEXT,
      type TEXT NOT NULL,
      size INTEGER DEFAULT 1,
      health INTEGER DEFAULT 100,
      hunger INTEGER DEFAULT 50,
      pattern_id INTEGER DEFAULT 0,
      x REAL DEFAULT 50,
      y REAL DEFAULT 50,
      angle REAL DEFAULT 0,
      last_fed INTEGER DEFAULT (strftime('%s', 'now')),
      created_at INTEGER DEFAULT (strftime('%s', 'now')),
      is_egg INTEGER DEFAULT 0,
      hatch_time INTEGER,
      parent1_id INTEGER,
      parent2_id INTEGER
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS food (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tank_id INTEGER NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      vy REAL DEFAULT 0.5,
      eaten INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS decorations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tank_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      scale REAL DEFAULT 1,
      purchased INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS shop_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      price INTEGER NOT NULL,
      description TEXT,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL,
      to_user_id INTEGER NOT NULL,
      tank_id INTEGER,
      content TEXT NOT NULL,
      gift_type TEXT,
      gift_amount INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS user_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_type TEXT NOT NULL,
      item_id INTEGER,
      quantity INTEGER DEFAULT 1,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `);

  const shopExists = queryOne('SELECT * FROM shop_items LIMIT 1');
  if (!shopExists) {
    const shopItems = [
      ['珊瑚', 'coral', 50, '美丽的红色珊瑚'],
      ['海草', 'seaweed', 30, '随水流摆动的海草'],
      ['石头', 'rock', 20, '天然的鹅卵石'],
      ['贝壳', 'shell', 40, '漂亮的海螺壳'],
      ['宝箱', 'treasure', 100, '神秘的海底宝箱'],
      ['城堡', 'castle', 200, '梦幻的海底城堡'],
      ['氧气泵', 'oxygen', 80, '增加水质恢复速度'],
      ['温度计', 'thermometer', 60, '显示水温']
    ];
    const now = getCurrentTimestamp();
    shopItems.forEach(item => {
      execute(`
        INSERT INTO shop_items (name, type, price, description, created_at)
        VALUES (?, ?, ?, ?, ?)
      `, [item[0], item[1], item[2], item[3], now]);
    });
  }

  const userExists = queryOne('SELECT * FROM users LIMIT 1');
  if (!userExists) {
    const now = getCurrentTimestamp();
    execute(`
      INSERT INTO users (name, coins, last_visit, created_at)
      VALUES ('主人', 100, ?, ?)
    `, [now, now]);
  }

  saveDatabase();
  return db;
}

function saveDatabase() {
  try {
    const data = db.export();
    const buffer = Buffer.from(data);
    const dataDir = path.dirname(dbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(dbPath, buffer);
  } catch (error) {
    console.error('保存数据库失败:', error);
  }
}

function queryOne(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) {
    const result = stmt.getAsObject();
    stmt.free();
    return result;
  }
  stmt.free();
  return null;
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function execute(sql, params = []) {
  db.run(sql, params);
  saveDatabase();
}

function getLastInsertId() {
  const result = queryOne('SELECT last_insert_rowid() as id');
  return result ? result.id : null;
}

function getOrCreateTank() {
  let tank = queryOne('SELECT * FROM tanks LIMIT 1');
  if (!tank) {
    const now = getCurrentTimestamp();
    execute(`
      INSERT INTO tanks (name, water_quality, last_water_change, created_at)
      VALUES ('我的鱼缸', 100, ?, ?)
    `, [now, now]);
    tank = queryOne('SELECT * FROM tanks ORDER BY id DESC LIMIT 1');
  }
  return tank;
}

function updateTankWater(quality) {
  const tank = getOrCreateTank();
  const clampedQuality = Math.max(0, Math.min(100, quality));
  execute('UPDATE tanks SET water_quality = ?, last_water_change = ? WHERE id = ?', [
    clampedQuality,
    getCurrentTimestamp(),
    tank.id
  ]);
  return getOrCreateTank();
}

function changeWater() {
  return updateTankWater(100);
}

function getAllFish(tankId) {
  return queryAll('SELECT * FROM fish WHERE tank_id = ?', [tankId]);
}

function getFish(fishId) {
  return queryOne('SELECT * FROM fish WHERE id = ?', [fishId]);
}

function addFish(tankId, type, name) {
  const now = getCurrentTimestamp();
  const x = 20 + Math.random() * 60;
  const y = 20 + Math.random() * 60;
  execute(`
    INSERT INTO fish (tank_id, type, name, x, y, last_fed, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [tankId, type, name || `${type}鱼`, x, y, now, now]);
  const lastId = getLastInsertId();
  return getFish(lastId);
}

function updateFish(fish) {
  const clampedHealth = Math.max(0, Math.min(100, fish.health));
  const clampedHunger = Math.max(0, Math.min(100, fish.hunger));
  const clampedSize = Math.max(1, Math.min(10, fish.size));
  const clampedX = Math.max(0, Math.min(100, fish.x));
  const clampedY = Math.max(0, Math.min(100, fish.y));
  
  execute(`
    UPDATE fish SET
      size = ?, health = ?, hunger = ?, pattern_id = ?,
      x = ?, y = ?, angle = ?, last_fed = ?
    WHERE id = ?
  `, [
    clampedSize, clampedHealth, clampedHunger, fish.pattern_id,
    clampedX, clampedY, fish.angle, fish.last_fed,
    fish.id
  ]);
  return getFish(fish.id);
}

function feedFish(fishId) {
  const fish = getFish(fishId);
  if (fish) {
    fish.hunger = Math.min(100, fish.hunger + 30);
    fish.last_fed = getCurrentTimestamp();
    return updateFish(fish);
  }
  return null;
}

function removeFish(fishId) {
  execute('DELETE FROM fish WHERE id = ?', [fishId]);
}

function getFood(tankId) {
  return queryAll('SELECT * FROM food WHERE tank_id = ? AND eaten = 0', [tankId]);
}

function addFood(tankId, x, y) {
  const now = getCurrentTimestamp();
  execute('INSERT INTO food (tank_id, x, y, created_at) VALUES (?, ?, ?, ?)', [tankId, x, y, now]);
  const lastId = getLastInsertId();
  return queryOne('SELECT * FROM food WHERE id = ?', [lastId]);
}

function markFoodEaten(foodId) {
  execute('UPDATE food SET eaten = 1 WHERE id = ?', [foodId]);
}

function clearEatenFood() {
  execute('DELETE FROM food WHERE eaten = 1');
}

function getGameState() {
  const tank = getOrCreateTank();
  const fish = getAllFish(tank.id);
  const food = getFood(tank.id);
  return { tank, fish, food };
}

function getUser(userId = 1) {
  return queryOne('SELECT * FROM users WHERE id = ?', [userId]);
}

function updateUserCoins(userId, coins) {
  const clampedCoins = Math.max(0, coins);
  execute('UPDATE users SET coins = ?, last_visit = ? WHERE id = ?', [
    clampedCoins, getCurrentTimestamp(), userId
  ]);
  return getUser(userId);
}

function addCoins(userId, amount) {
  const user = getUser(userId);
  if (user) {
    return updateUserCoins(userId, user.coins + amount);
  }
  return null;
}

function spendCoins(userId, amount) {
  const user = getUser(userId);
  if (user && user.coins >= amount) {
    return updateUserCoins(userId, user.coins - amount);
  }
  return null;
}

function getShopItems() {
  return queryAll('SELECT * FROM shop_items ORDER BY price ASC');
}

function getDecorations(tankId) {
  return queryAll('SELECT * FROM decorations WHERE tank_id = ? AND purchased = 1', [tankId]);
}

function addDecoration(tankId, type, x, y, scale = 1) {
  const now = getCurrentTimestamp();
  execute(`
    INSERT INTO decorations (tank_id, type, x, y, scale, purchased, created_at)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `, [tankId, type, x, y, scale, now]);
  const lastId = getLastInsertId();
  return queryOne('SELECT * FROM decorations WHERE id = ?', [lastId]);
}

function removeDecoration(decorationId) {
  execute('DELETE FROM decorations WHERE id = ?', [decorationId]);
}

function getMessages(toUserId, limit = 20) {
  return queryAll(`
    SELECT m.*, u.name as from_user_name 
    FROM messages m 
    LEFT JOIN users u ON m.from_user_id = u.id 
    WHERE m.to_user_id = ? 
    ORDER BY m.created_at DESC 
    LIMIT ?
  `, [toUserId, limit]);
}

function sendMessage(fromUserId, toUserId, content, giftType = null, giftAmount = 0, tankId = null) {
  const now = getCurrentTimestamp();
  execute(`
    INSERT INTO messages (from_user_id, to_user_id, tank_id, content, gift_type, gift_amount, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [fromUserId, toUserId, tankId, content, giftType, giftAmount, now]);
  return getMessages(toUserId, 1)[0];
}

function addEgg(tankId, parent1Id, parent2Id) {
  const now = getCurrentTimestamp();
  const hatchTime = now + 300;
  const x = 20 + Math.random() * 60;
  const y = 60 + Math.random() * 30;
  
  const fishTypes = ['goldfish', 'betta', 'neon', 'clownfish', 'mixed'];
  const parent1 = getFish(parent1Id);
  const parent2 = getFish(parent2Id);
  
  let eggType = 'mixed';
  if (parent1 && parent2) {
    if (parent1.type === parent2.type) {
      eggType = parent1.type;
    } else if (Math.random() > 0.5) {
      eggType = parent1.type;
    } else {
      eggType = parent2.type;
    }
  }
  
  execute(`
    INSERT INTO fish (tank_id, type, x, y, is_egg, hatch_time, parent1_id, parent2_id, last_fed, created_at)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
  `, [tankId, eggType, x, y, hatchTime, parent1Id, parent2Id, now, now]);
  
  const lastId = getLastInsertId();
  return getFish(lastId);
}

function hatchEgg(fishId) {
  const fish = getFish(fishId);
  if (fish && fish.is_egg === 1) {
    execute(`
      UPDATE fish SET is_egg = 0, hatch_time = NULL, size = 1, health = 100, hunger = 50
      WHERE id = ?
    `, [fishId]);
    return getFish(fishId);
  }
  return null;
}

function getEggs(tankId) {
  return queryAll('SELECT * FROM fish WHERE tank_id = ? AND is_egg = 1', [tankId]);
}

function canBreed(fish1, fish2) {
  if (!fish1 || !fish2) return false;
  if (fish1.id === fish2.id) return false;
  if (fish1.is_egg === 1 || fish2.is_egg === 1) return false;
  if (fish1.size < 5 || fish2.size < 5) return false;
  if (fish1.health < 70 || fish2.health < 70) return false;
  if (fish1.hunger < 50 || fish2.hunger < 50) return false;
  return true;
}

function getFullGameState(userId = 1) {
  const user = getUser(userId);
  const tank = getOrCreateTank();
  const fish = getAllFish(tank.id);
  const food = getFood(tank.id);
  const decorations = getDecorations(tank.id);
  const eggs = getEggs(tank.id);
  const messages = getMessages(userId, 10);
  const shopItems = getShopItems();
  
  return { 
    user, 
    tank, 
    fish, 
    food, 
    decorations, 
    eggs, 
    messages,
    shopItems
  };
}

function feedFishAsVisitor(fishId) {
  const fish = getFish(fishId);
  if (fish) {
    fish.hunger = Math.min(100, fish.hunger + 20);
    fish.last_fed = getCurrentTimestamp();
    return updateFish(fish);
  }
  return null;
}

module.exports = {
  initDatabase,
  getOrCreateTank,
  updateTankWater,
  changeWater,
  getAllFish,
  getFish,
  addFish,
  updateFish,
  feedFish,
  removeFish,
  getFood,
  addFood,
  markFoodEaten,
  clearEatenFood,
  getGameState,
  getUser,
  updateUserCoins,
  addCoins,
  spendCoins,
  getShopItems,
  getDecorations,
  addDecoration,
  removeDecoration,
  getMessages,
  sendMessage,
  addEgg,
  hatchEgg,
  getEggs,
  canBreed,
  getFullGameState,
  feedFishAsVisitor
};
