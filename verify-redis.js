const redis = require('redis');
require('dotenv').config();

const redisClient = redis.createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redisClient.on('error', (err) => {
  console.error('❌ Redis connection error:', err.message);
  process.exit(1);
});

async function run() {
  try {
    await redisClient.connect();
    console.log('✅ Redis Connected ✓');
    
    // Test set/get
    await redisClient.set('test_key', 'Hello from Antigravity!');
    const value = await redisClient.get('test_key');
    console.log('Test key value:', value);
    
    if (value === 'Hello from Antigravity!') {
      console.log('✅ Redis test successful!');
    } else {
      console.log('❌ Redis test failed: unexpected value.');
    }
    
    await redisClient.disconnect();
  } catch (err) {
    console.error('❌ Redis error:', err.message);
    process.exit(1);
  }
}

run();
