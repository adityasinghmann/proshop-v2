import { MongoMemoryServer } from 'mongodb-memory-server';

let mongod;

// One in-memory mongod for the whole run; every test file uses its own
// database (see setup.js) so files can run in parallel.
export async function setup() {
  mongod = await MongoMemoryServer.create();
  process.env.TEST_MONGO_BASE_URI = mongod.getUri();
}

export async function teardown() {
  await mongod?.stop();
}
