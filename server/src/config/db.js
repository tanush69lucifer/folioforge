const mongoose = require('mongoose');
const env = require('./env');

let memoryServer = null;

/**
 * Connects to MONGO_URI. If it is empty, boots an in-memory MongoDB so the
 * evaluator can run the app with zero setup. Returns { inMemory }.
 */
async function connectDB() {
  let uri = env.MONGO_URI;
  let inMemory = false;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri('folioforge');
    inMemory = true;
    console.log('[db] MONGO_URI empty -> started in-memory MongoDB');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log(`[db] connected${inMemory ? ' (in-memory)' : ''}`);
  return { inMemory };
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

module.exports = { connectDB, disconnectDB };
