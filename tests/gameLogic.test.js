const assert = require('assert');
const gameLogic = require('../gameLogic');

let passed = 0;
let failed = 0;
let tests = [];

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
    passed++;
    tests.push({ name, status: 'passed' });
  } catch (error) {
    console.log(`❌ ${name}`);
    console.log(`   错误: ${error.message}`);
    failed++;
    tests.push({ name, status: 'failed', error: error.message });
  }
}

function createFish(overrides = {}) {
  return {
    id: 1,
    type: 'goldfish',
    name: '小金鱼',
    size: 1,
    health: 100,
    hunger: 50,
    pattern_id: 0,
    x: 50,
    y: 50,
    angle: 0,
    ...overrides
  };
}

function createTank(overrides = {}) {
  return {
    id: 1,
    name: '我的鱼缸',
    water_quality: 100,
    last_water_change: Math.floor(Date.now() / 1000),
    ...overrides
  };
}

console.log('\n═══════════════════════════════════════');
console.log('🐟 虚拟水族箱养成系统 - 单元测试');
console.log('═══════════════════════════════════════\n');

console.log('\n📦 测试 1: 基础边界检查函数 (clamp)');
console.log('─────────────────────────────────────');

test('clamp - 正常范围内的值保持不变', () => {
  assert.strictEqual(gameLogic.clamp(50, 0, 100), 50);
});

test('clamp - 超出上限的值被限制', () => {
  assert.strictEqual(gameLogic.clamp(150, 0, 100), 100);
});

test('clamp - 低于下限的值被限制', () => {
  assert.strictEqual(gameLogic.clamp(-50, 0, 100), 0);
});

console.log('\n🍞 测试 2: 饱食度逻辑 (Hunger)');
console.log('─────────────────────────────────────');

test('饱食度随时间正常衰减', () => {
  const fish = createFish({ hunger: 100 });
  const result = gameLogic.updateFishHunger(fish, 1000);
  assert.strictEqual(result, 99);
});

test('饱食度不会衰减到低于0', () => {
  const fish = createFish({ hunger: 0.5 });
  const result = gameLogic.updateFishHunger(fish, 1000);
  assert.strictEqual(result, 0);
});

test('饱食度大量时间衰减仍保持0', () => {
  const fish = createFish({ hunger: 50 });
  const result = gameLogic.updateFishHunger(fish, 100000);
  assert.strictEqual(result, 0);
});

test('吃鱼食时饱食度增加不会超过100', () => {
  const fish = createFish({ hunger: 90 });
  const food = { id: 1, x: 50, y: 50 };
  
  fish.hunger = 90;
  const result1 = gameLogic.processFishEating(fish, [food]);
  assert.strictEqual(result1.fish.hunger, 90);
  
  fish.hunger = 69;
  const result2 = gameLogic.processFishEating(fish, [food]);
  assert.strictEqual(result2.fish.hunger, 89);
  
  fish.hunger = 95;
  const result3 = gameLogic.processFishEating(fish, [food]);
  assert.strictEqual(result3.fish.hunger, 95);
});

test('饱食度通过clamp函数正确限制在0-100范围', () => {
  assert.strictEqual(gameLogic.clamp(150, 0, 100), 100);
  assert.strictEqual(gameLogic.clamp(-50, 0, 100), 0);
  assert.strictEqual(gameLogic.clamp(105, 0, 100), 100);
  assert.strictEqual(gameLogic.clamp(-5, 0, 100), 0);
});

test('极度饥饿的鱼吃食物时饱食度增加', () => {
  const fish = createFish({ hunger: 50 });
  const food = { id: 1, x: 50, y: 50 };
  const result = gameLogic.processFishEating(fish, [food]);
  assert.strictEqual(result.fish.hunger, 70);
});

test('饱食度达到70以上的鱼不会再吃食物', () => {
  const fish = createFish({ hunger: 80 });
  const food = { id: 1, x: 50, y: 50 };
  const result = gameLogic.processFishEating(fish, [food]);
  assert.strictEqual(result.fish.hunger, 80);
  assert.strictEqual(result.eatenFoodId, null);
});

console.log('\n❤️ 测试 3: 健康值逻辑 (Health)');
console.log('─────────────────────────────────────');

test('健康值在饱食充足时保持不变', () => {
  const fish = createFish({ health: 100, hunger: 80 });
  const result = gameLogic.updateFishHealth(fish, 1000, 100);
  assert.strictEqual(result, 100);
});

test('健康值在饥饿时衰减', () => {
  const fish = createFish({ health: 100, hunger: 10 });
  const result = gameLogic.updateFishHealth(fish, 1000, 100);
  assert.strictEqual(result, 95);
});

test('健康值在水质差时衰减', () => {
  const fish = createFish({ health: 100, hunger: 80 });
  const result = gameLogic.updateFishHealth(fish, 1000, 20);
  assert.strictEqual(result, 97);
});

test('健康值在饥饿且水质差时双重衰减', () => {
  const fish = createFish({ health: 100, hunger: 10 });
  const result = gameLogic.updateFishHealth(fish, 1000, 20);
  assert.strictEqual(result, 92);
});

test('健康值不会低于0', () => {
  const fish = createFish({ health: 0.5, hunger: 10 });
  const result = gameLogic.updateFishHealth(fish, 1000, 100);
  assert.strictEqual(result, 0);
});

console.log('\n🤒 测试 4: 生病状态转换 (Sickness)');
console.log('─────────────────────────────────────');

test('健康值50以下的鱼被认为是生病的', () => {
  const sickFish = createFish({ health: 49 });
  assert.strictEqual(gameLogic.isSick(sickFish), true);
});

test('健康值50及以上的鱼是健康的', () => {
  const healthyFish = createFish({ health: 50 });
  assert.strictEqual(gameLogic.isSick(healthyFish), false);
});

test('健康鱼健康值下降到50以下时变成生病', () => {
  let fish = createFish({ health: 51, hunger: 10 });
  fish.health = gameLogic.updateFishHealth(fish, 1000, 100);
  assert.strictEqual(gameLogic.isSick(fish), true);
});

console.log('\n📈 测试 5: 成长逻辑 (Growth)');
console.log('─────────────────────────────────────');

test('鱼在饱食且健康时会成长', () => {
  const fish = createFish({ size: 1, health: 100, hunger: 80 });
  const result = gameLogic.updateFishSize(fish, 100000);
  assert.ok(result > 1, '鱼应该会成长');
});

test('鱼在饥饿时不会成长', () => {
  const fish = createFish({ size: 1, health: 100, hunger: 50 });
  const result = gameLogic.updateFishSize(fish, 100000);
  assert.strictEqual(result, 1, '饥饿的鱼不应该成长');
});

test('鱼在生病时不会成长', () => {
  const fish = createFish({ size: 1, health: 40, hunger: 80 });
  const result = gameLogic.updateFishSize(fish, 100000);
  assert.strictEqual(result, 1, '生病的鱼不应该成长');
});

console.log('\n💧 测试 6: 水质逻辑 (Water Quality)');
console.log('─────────────────────────────────────');

test('水质随时间缓慢衰减', () => {
  const result = gameLogic.updateWaterQuality(100, 1000);
  assert.strictEqual(result, 99.5);
});

test('水质不会衰减到低于0', () => {
  const result = gameLogic.updateWaterQuality(0.3, 1000);
  assert.strictEqual(result, 0);
});

test('长时间后水质仍保持0', () => {
  const result = gameLogic.updateWaterQuality(50, 1000000);
  assert.strictEqual(result, 0);
});

console.log('\n⏰ 测试 7: 离线衰减逻辑 (Offline Decay)');
console.log('─────────────────────────────────────');

test('离线少于60秒时状态不变化', () => {
  const tank = createTank({ water_quality: 100 });
  const fish = createFish({ health: 100, hunger: 80 });
  const result = gameLogic.processOfflineDecay(tank, [fish], 30);
  
  assert.strictEqual(result.tank.water_quality, 100);
  assert.strictEqual(result.fish[0].health, 100);
  assert.strictEqual(result.fish[0].hunger, 80);
});

test('离线1小时后水质下降5%', () => {
  const tank = createTank({ water_quality: 100 });
  const fish = createFish({ health: 100, hunger: 80 });
  const result = gameLogic.processOfflineDecay(tank, [fish], 3600);
  
  assert.strictEqual(result.tank.water_quality, 95);
});

test('离线1小时后饱食度下降15%', () => {
  const tank = createTank({ water_quality: 100 });
  const fish = createFish({ health: 100, hunger: 80 });
  const result = gameLogic.processOfflineDecay(tank, [fish], 3600);
  
  assert.strictEqual(result.fish[0].hunger, 65);
});

test('离线1小时且饥饿时健康值下降10%', () => {
  const tank = createTank({ water_quality: 100 });
  const fish = createFish({ health: 100, hunger: 10 });
  const result = gameLogic.processOfflineDecay(tank, [fish], 3600);
  
  assert.strictEqual(result.fish[0].health, 90);
});

test('离线1小时且水质差时健康值额外下降5%', () => {
  const tank = createTank({ water_quality: 20 });
  const fish = createFish({ health: 100, hunger: 80 });
  const result = gameLogic.processOfflineDecay(tank, [fish], 3600);
  
  assert.strictEqual(result.fish[0].health, 95);
});

test('离线1小时且饥饿且水质差时健康值双重衰减', () => {
  const tank = createTank({ water_quality: 20 });
  const fish = createFish({ health: 100, hunger: 10 });
  const result = gameLogic.processOfflineDecay(tank, [fish], 3600);
  
  assert.strictEqual(result.fish[0].health, 85);
});

test('离线超过24小时按24小时计算', () => {
  const tank = createTank({ water_quality: 100 });
  const result = gameLogic.processOfflineDecay(tank, [], 3600 * 48);
  
  assert.strictEqual(result.tank.water_quality, 0);
  assert.strictEqual(result.fish.length, 0);
});

test('离线后健康值为0的鱼被移除', () => {
  const tank = createTank({ water_quality: 100 });
  const deadFish = createFish({ id: 1, health: 1, hunger: 10 });
  const healthyFish = createFish({ id: 2, health: 100, hunger: 80 });
  const result = gameLogic.processOfflineDecay(tank, [deadFish, healthyFish], 3600 * 3);
  
  assert.strictEqual(result.fish.length, 1);
  assert.strictEqual(result.fish[0].id, 2);
});

console.log('\n🐠 测试 8: 多鱼并行状态更新 (Multiple Fish)');
console.log('─────────────────────────────────────');

test('多条鱼同时更新', () => {
  const fish1 = createFish({ id: 1, health: 100, hunger: 80 });
  const fish2 = createFish({ id: 2, health: 100, hunger: 80 });
  const result = gameLogic.updateAllFish([fish1, fish2], 1000, 100);
  
  assert.strictEqual(result.length, 2);
  assert.strictEqual(result[0].hunger, 79);
  assert.strictEqual(result[1].hunger, 79);
});

test('更新时过滤掉死亡的鱼', () => {
  const deadFish = createFish({ id: 1, health: 0.5, hunger: 10 });
  const healthyFish = createFish({ id: 2, health: 100, hunger: 80 });
  const result = gameLogic.updateAllFish([deadFish, healthyFish], 1000, 100);
  
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].id, 2);
});

test('多条鱼共享食物不会冲突', () => {
  const fish1 = createFish({ id: 1, health: 100, hunger: 50 });
  const fish2 = createFish({ id: 2, health: 100, hunger: 50 });
  const food1 = { id: 1, x: 50, y: 50 };
  const food2 = { id: 2, x: 60, y: 60 };
  
  const result = gameLogic.processMultipleFishEating([fish1, fish2], [food1, food2]);
  
  assert.strictEqual(result.fish[0].hunger, 70);
  assert.strictEqual(result.fish[1].hunger, 70);
  assert.strictEqual(result.remainingFood.length, 0);
});

test('食物不够时只有部分鱼能吃到', () => {
  const fish1 = createFish({ id: 1, health: 100, hunger: 50 });
  const fish2 = createFish({ id: 2, health: 100, hunger: 50 });
  const food1 = { id: 1, x: 50, y: 50 };
  
  const result = gameLogic.processMultipleFishEating([fish1, fish2], [food1]);
  
  assert.strictEqual(result.fish[0].hunger, 70);
  assert.strictEqual(result.fish[1].hunger, 50);
  assert.strictEqual(result.remainingFood.length, 0);
});

test('饱食的鱼不会吃食物', () => {
  const hungryFish = createFish({ id: 1, health: 100, hunger: 50 });
  const fullFish = createFish({ id: 2, health: 100, hunger: 80 });
  const food1 = { id: 1, x: 50, y: 50 };
  
  const result = gameLogic.processMultipleFishEating([hungryFish, fullFish], [food1]);
  
  assert.strictEqual(result.fish[0].hunger, 70);
  assert.strictEqual(result.fish[1].hunger, 80);
});

console.log('\n⏱️ 测试 9: 换水冷却逻辑 (Cooldown)');
console.log('─────────────────────────────────────');

test('冷却时间内不能换水', () => {
  const now = Date.now();
  const lastChange = now - 5000;
  assert.strictEqual(gameLogic.canChangeWater(lastChange, now, 10000), false);
});

test('冷却时间后可以换水', () => {
  const now = Date.now();
  const lastChange = now - 15000;
  assert.strictEqual(gameLogic.canChangeWater(lastChange, now, 10000), true);
});

test('刚换过水显示正确的剩余冷却时间', () => {
  const now = Date.now();
  const lastChange = now - 3000;
  const remaining = gameLogic.getRemainingCooldown(lastChange, now, 10000);
  assert.strictEqual(remaining, 7000);
});

test('冷却时间过后剩余时间为0', () => {
  const now = Date.now();
  const lastChange = now - 15000;
  const remaining = gameLogic.getRemainingCooldown(lastChange, now, 10000);
  assert.strictEqual(remaining, 0);
});

console.log('\n🔄 测试 10: 完整游戏循环 (Full Game Loop)');
console.log('─────────────────────────────────────');

test('长时间饥饿最终导致鱼死亡', () => {
  let fish = createFish({ health: 100, hunger: 0 });
  let tank = createTank({ water_quality: 100 });
  
  for (let i = 0; i < 100; i++) {
    fish = gameLogic.updateSingleFish(fish, 1000, tank.water_quality);
    tank.water_quality = gameLogic.updateWaterQuality(tank.water_quality, 1000);
  }
  
  assert.strictEqual(fish.health, 0);
});

test('正常照顾鱼会持续成长', () => {
  let fish = createFish({ health: 100, hunger: 80, size: 1 });
  let tank = createTank({ water_quality: 100 });
  const initialSize = fish.size;
  
  for (let i = 0; i < 100; i++) {
    fish = gameLogic.updateSingleFish(fish, 10000, tank.water_quality);
    tank.water_quality = gameLogic.updateWaterQuality(tank.water_quality, 10000);
    if (fish.hunger < 75) fish.hunger = 90;
    if (tank.water_quality < 80) tank.water_quality = 100;
  }
  
  assert.ok(fish.size > initialSize, '鱼应该会成长');
  assert.ok(fish.health > 0, '鱼应该还活着');
});

test('水质逐渐下降影响鱼的健康', () => {
  let fish = createFish({ health: 100, hunger: 80 });
  let tank = createTank({ water_quality: 100 });
  
  for (let i = 0; i < 100; i++) {
    fish = gameLogic.updateSingleFish(fish, 1000, tank.water_quality);
    tank.water_quality = gameLogic.updateWaterQuality(tank.water_quality, 1000);
  }
  
  assert.ok(tank.water_quality < 100, '水质应该下降');
  assert.ok(fish.health < 100, '鱼的健康应该受水质影响');
});

console.log('\n═══════════════════════════════════════');
console.log(`测试完成: 通过 ${passed}/${passed + failed}`);

if (failed > 0) {
  console.log(`❌ ${failed} 个测试失败`);
  console.log('\n失败的测试:');
  tests.filter(t => t.status === 'failed').forEach(t => {
    console.log(`  - ${t.name}: ${t.error}`);
  });
  process.exit(1);
} else {
  console.log('✅ 所有测试通过!');
  process.exit(0);
}
