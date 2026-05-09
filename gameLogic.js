const gameLogic = {
  clamp: function(value, min, max) {
    return Math.max(min, Math.min(max, value));
  },

  updateFishHunger: function(fish, deltaTime) {
    const newHunger = fish.hunger - deltaTime * 0.001;
    return this.clamp(newHunger, 0, 100);
  },

  updateFishHealth: function(fish, deltaTime, waterQuality) {
    let newHealth = fish.health;
    
    if (fish.hunger < 20) {
      newHealth -= deltaTime * 0.005;
    }
    
    if (waterQuality < 30) {
      newHealth -= deltaTime * 0.003;
    }
    
    return this.clamp(newHealth, 0, 100);
  },

  updateFishSize: function(fish, deltaTime) {
    if (fish.hunger > 70 && fish.health > 50) {
      return fish.size + deltaTime * 0.00005;
    }
    return fish.size;
  },

  updateWaterQuality: function(quality, deltaTime) {
    const newQuality = quality - deltaTime * 0.0005;
    return this.clamp(newQuality, 0, 100);
  },

  processOfflineDecay: function(tank, fishList, offlineSeconds) {
    if (offlineSeconds <= 60) {
      return { tank: { ...tank }, fish: fishList.map(f => ({ ...f })) };
    }

    const hoursOffline = Math.min(offlineSeconds / 3600, 24);
    const resultTank = { ...tank };
    const resultFish = fishList.map(f => ({ ...f }));

    resultTank.water_quality = this.clamp(
      resultTank.water_quality - hoursOffline * 5,
      0, 100
    );

    resultFish.forEach(fish => {
      fish.hunger = this.clamp(fish.hunger - hoursOffline * 15, 0, 100);
      
      if (fish.hunger < 20) {
        fish.health = this.clamp(fish.health - hoursOffline * 10, 0, 100);
      }
      
      if (resultTank.water_quality < 30) {
        fish.health = this.clamp(fish.health - hoursOffline * 5, 0, 100);
      }
    });

    const survivingFish = resultFish.filter(fish => fish.health > 0);

    return {
      tank: resultTank,
      fish: survivingFish
    };
  },

  updateSingleFish: function(fish, deltaTime, waterQuality) {
    const updatedFish = { ...fish };
    
    updatedFish.hunger = this.updateFishHunger(updatedFish, deltaTime);
    updatedFish.health = this.updateFishHealth(updatedFish, deltaTime, waterQuality);
    updatedFish.size = this.updateFishSize(updatedFish, deltaTime);
    
    return updatedFish;
  },

  updateAllFish: function(fishList, deltaTime, waterQuality) {
    return fishList.map(fish => this.updateSingleFish(fish, deltaTime, waterQuality))
                   .filter(fish => fish.health > 0);
  },

  processFishEating: function(fish, foodList) {
    if (fish.hunger >= 70) {
      return { fish: { ...fish }, eatenFoodId: null };
    }

    if (foodList.length === 0) {
      return { fish: { ...fish }, eatenFoodId: null };
    }

    const nearestFood = foodList[0];
    
    const updatedFish = { ...fish };
    updatedFish.hunger = this.clamp(updatedFish.hunger + 20, 0, 100);

    return {
      fish: updatedFish,
      eatenFoodId: nearestFood.id
    };
  },

  processMultipleFishEating: function(fishList, foodList) {
    const remainingFood = [...foodList];
    const updatedFish = [];

    for (const fish of fishList) {
      if (fish.hunger >= 70 || remainingFood.length === 0) {
        updatedFish.push({ ...fish });
        continue;
      }

      const result = this.processFishEating(fish, remainingFood);
      updatedFish.push(result.fish);
      
      if (result.eatenFoodId !== null) {
        const idx = remainingFood.findIndex(f => f.id === result.eatenFoodId);
        if (idx !== -1) {
          remainingFood.splice(idx, 1);
        }
      }
    }

    return {
      fish: updatedFish,
      remainingFood
    };
  },

  isSick: function(fish) {
    return fish.health < 50;
  },

  canChangeWater: function(lastChangeWaterTime, currentTime, cooldownMs = 10000) {
    return currentTime - lastChangeWaterTime >= cooldownMs;
  },

  getRemainingCooldown: function(lastChangeWaterTime, currentTime, cooldownMs = 10000) {
    const remaining = cooldownMs - (currentTime - lastChangeWaterTime);
    return Math.max(0, remaining);
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = gameLogic;
}
