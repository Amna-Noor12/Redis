const express = require('express');
const redis = require('redis');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Redis client setup
const redisClient = redis.createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redisClient.on('error', (err) => console.error('Redis Error:', err));
redisClient.on('connect', () => console.log('Redis Connected ✓'));

// Connect to Redis
redisClient.connect();

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/todo_db';
const mongoClient = new MongoClient(MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
  connectTimeoutMS: 5000,
  socketTimeoutMS: 45000,
});

let db = null;
let todoCollection = null;
let mongoConnected = false;

// Connect to MongoDB with retry logic
async function connectMongoDB() {
  try {
    await mongoClient.connect();
    db = mongoClient.db('todo_db');
    todoCollection = db.collection('todos');
    
    // Test connection
    await db.admin().command({ ping: 1 });
    mongoConnected = true;
    console.log('MongoDB Connected ✓');
  } catch (err) {
    console.error('MongoDB Error:', err.message);
    mongoConnected = false;
    
    // Retry connection after 5 seconds
    setTimeout(connectMongoDB, 5000);
  }
}

connectMongoDB();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.')); // Serve static files from current directory

// GET route - retrieve data
app.get('/users', async (req, res) => {
  try {
    const cacheKey = 'users_list';
    
    // Check if data exists in Redis cache
    const cachedData = await redisClient.get(cacheKey);
    
    if (cachedData) {
      console.log('Data from cache');
      return res.json({ 
        source: 'cache',
        data: JSON.parse(cachedData) 
      });
    }

    // Simulating database fetch
    const users = [
      { id: 1, name: 'Alice', email: 'alice@example.com' },
      { id: 2, name: 'Bob', email: 'bob@example.com' },
      { id: 3, name: 'Charlie', email: 'charlie@example.com' }
    ];

    // Store in Redis for 60 seconds
    await redisClient.setEx(cacheKey, 60, JSON.stringify(users));
    
    res.json({ 
      source: 'database',
      data: users 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET route with parameter
app.get('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const cacheKey = `user_${id}`;
    
    // Check cache
    const cachedData = await redisClient.get(cacheKey);
    if (cachedData) {
      return res.json({ 
        source: 'cache',
        data: JSON.parse(cachedData) 
      });
    }

    // Simulating database fetch
    const user = { id: parseInt(id), name: `User ${id}`, email: `user${id}@example.com` };
    
    // Store in Redis for 60 seconds
    await redisClient.setEx(cacheKey, 60, JSON.stringify(user));
    
    res.json({ 
      source: 'database',
      data: user 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST route - create/store data
app.post('/users', async (req, res) => {
  try {
    const { name, email } = req.body;
    
    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email are required' });
    }

    // Simulating user creation
    const newUser = {
      id: Date.now(),
      name,
      email,
      createdAt: new Date()
    };

    // Clear cache
    await redisClient.del('users_list');

    // Optionally store the new user in cache
    await redisClient.setEx(
      `user_${newUser.id}`, 
      60, 
      JSON.stringify(newUser)
    );

    res.status(201).json({ 
      message: 'User created successfully',
      data: newUser 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST route - cache data
app.post('/cache', async (req, res) => {
  try {
    const { key, value, ttl } = req.body;
    
    if (!key || !value) {
      return res.status(400).json({ error: 'Key and value are required' });
    }

    const expiryTime = ttl || 3600; // Default 1 hour

    if (expiryTime) {
      await redisClient.setEx(key, expiryTime, JSON.stringify(value));
    } else {
      await redisClient.set(key, JSON.stringify(value));
    }

    res.json({ 
      message: 'Data stored in cache',
      key,
      ttl: expiryTime 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET route - retrieve cached data
app.get('/cache/:key', async (req, res) => {
  try {
    const { key } = req.params;
    const data = await redisClient.get(key);
    
    if (!data) {
      return res.status(404).json({ error: 'Key not found in cache' });
    }

    res.json({ 
      key,
      data: JSON.parse(data) 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date(),
    redis: 'Connected ✓',
    mongodb: mongoConnected ? 'Connected ✓' : 'Connecting...'
  });
});

// ==================== TODO API ENDPOINTS ====================

// GET all todos (with Redis caching)
app.get('/api/v1/todo', async (req, res) => {
  try {
    if (!mongoConnected) {
      return res.status(503).json({
        isSuccess: false,
        error: 'MongoDB is connecting... Please try again in a moment'
      });
    }

    const cacheKey = 'todos_list';
    
    // Check Redis cache first
    const cachedTodos = await redisClient.get(cacheKey);
    if (cachedTodos) {
      return res.json({
        isSuccess: true,
        data: JSON.parse(cachedTodos),
        source: 'cache'
      });
    }

    // Get todos from MongoDB
    const todos = await todoCollection.find({}).sort({ createdAt: -1 }).toArray();

    // Cache for 5 minutes
    await redisClient.setEx(cacheKey, 300, JSON.stringify(todos));

    res.json({
      isSuccess: true,
      data: todos,
      source: 'database'
    });
  } catch (err) {
    res.status(500).json({ 
      isSuccess: false, 
      error: err.message 
    });
  }
});

// GET specific todo by ID
app.get('/api/v1/todo/:id', async (req, res) => {
  try {
    if (!mongoConnected) {
      return res.status(503).json({
        isSuccess: false,
        error: 'MongoDB is connecting... Please try again in a moment'
      });
    }

    const { id } = req.params;
    const cacheKey = `todo_${id}`;

    // Check cache
    const cachedTodo = await redisClient.get(cacheKey);
    if (cachedTodo) {
      return res.json({
        isSuccess: true,
        data: JSON.parse(cachedTodo),
        source: 'cache'
      });
    }

    // Get from database
    const todo = await todoCollection.findOne({ _id: new ObjectId(id) });
    if (!todo) {
      return res.status(404).json({ 
        isSuccess: false, 
        error: 'Todo not found' 
      });
    }

    // Cache for 5 minutes
    await redisClient.setEx(cacheKey, 300, JSON.stringify(todo));

    res.json({
      isSuccess: true,
      data: todo,
      source: 'database'
    });
  } catch (err) {
    res.status(500).json({ 
      isSuccess: false, 
      error: err.message 
    });
  }
});

// POST - Create new todo
app.post('/api/v1/todo', async (req, res) => {
  try {
    if (!mongoConnected) {
      return res.status(503).json({
        isSuccess: false,
        error: 'MongoDB is connecting... Please try again in a moment'
      });
    }

    const { title, description, category, dueDate, createdBy } = req.body;

    if (!title) {
      return res.status(400).json({ 
        isSuccess: false, 
        error: 'Title is required' 
      });
    }

    const newTodo = {
      title,
      description: description || '',
      category: category || 'General',
      dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      isCompleted: false,
      createdBy: createdBy || 'System',
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await todoCollection.insertOne(newTodo);
    const insertedTodo = { _id: result.insertedId, ...newTodo };

    // Clear cache
    await redisClient.del('todos_list');

    // Cache the new todo
    await redisClient.setEx(`todo_${result.insertedId}`, 300, JSON.stringify(insertedTodo));

    res.status(201).json({
      isSuccess: true,
      message: 'Todo created successfully',
      data: insertedTodo
    });
  } catch (err) {
    res.status(500).json({ 
      isSuccess: false, 
      error: err.message 
    });
  }
});

// PUT - Update todo
app.put('/api/v1/todo/:id', async (req, res) => {
  try {
    if (!mongoConnected) {
      return res.status(503).json({
        isSuccess: false,
        error: 'MongoDB is connecting... Please try again in a moment'
      });
    }

    const { id } = req.params;
    const { title, description, category, dueDate, isCompleted } = req.body;

    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (category !== undefined) updateData.category = category;
    if (dueDate !== undefined) updateData.dueDate = new Date(dueDate);
    if (isCompleted !== undefined) updateData.isCompleted = isCompleted;
    updateData.updatedAt = new Date();

    const result = await todoCollection.findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result.value) {
      return res.status(404).json({ 
        isSuccess: false, 
        error: 'Todo not found' 
      });
    }

    // Update cache
    await redisClient.setEx(`todo_${id}`, 300, JSON.stringify(result.value));
    await redisClient.del('todos_list');

    res.json({
      isSuccess: true,
      message: 'Todo updated successfully',
      data: result.value
    });
  } catch (err) {
    res.status(500).json({ 
      isSuccess: false, 
      error: err.message 
    });
  }
});

// DELETE - Remove todo
app.delete('/api/v1/todo/:id', async (req, res) => {
  try {
    if (!mongoConnected) {
      return res.status(503).json({
        isSuccess: false,
        error: 'MongoDB is connecting... Please try again in a moment'
      });
    }

    const { id } = req.params;

    const result = await todoCollection.findOneAndDelete({ _id: new ObjectId(id) });

    if (!result.value) {
      return res.status(404).json({ 
        isSuccess: false, 
        error: 'Todo not found' 
      });
    }

    // Clear cache
    await redisClient.del(`todo_${id}`);
    await redisClient.del('todos_list');

    res.json({
      isSuccess: true,
      message: 'Todo deleted successfully',
      data: result.value
    });
  } catch (err) {
    res.status(500).json({ 
      isSuccess: false, 
      error: err.message 
    });
  }
});

// ==================== EXISTING ENDPOINTS ====================

// Start server
app.listen(PORT, () => {
  console.log(`\n🚀 Server running on http://localhost:${PORT}`);
  console.log('\n📋 Available endpoints:\n');
  console.log('Health Check:');
  console.log('  GET  /health\n');
  console.log('User Management:');
  console.log('  GET  /users');
  console.log('  GET  /users/:id');
  console.log('  POST /users\n');
  console.log('Cache Management:');
  console.log('  POST /cache');
  console.log('  GET  /cache/:key\n');
  console.log('📝 TODO API:');
  console.log('  GET    /api/v1/todo');
  console.log('  GET    /api/v1/todo/:id');
  console.log('  POST   /api/v1/todo');
  console.log('  PUT    /api/v1/todo/:id');
  console.log('  DELETE /api/v1/todo/:id\n');
});
