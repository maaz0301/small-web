// No Docker? `npm run mongo -w apps/api` runs a real mongod on :27017 with data kept in .mongo-data.
import { MongoMemoryServer } from 'mongodb-memory-server';
import { mkdirSync } from 'fs';
import { resolve } from 'path';

const dbPath = resolve(process.cwd(), '../../.mongo-data');
mkdirSync(dbPath, { recursive: true });
MongoMemoryServer.create({ instance: { port: 27017, dbPath, storageEngine: 'wiredTiger' } }).then((m) => {
  console.log('MongoDB listening at', m.getUri());
});
