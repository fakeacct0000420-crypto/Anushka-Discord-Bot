/**
 * lib/db.js
 * Serverless-safe MongoDB client using the Node.js driver.
 *
 * Reuses a single MongoClient across warm lambda invocations
 * (cached on the module-level `_client` variable).
 */

const { MongoClient } = require("mongodb");
const { createPgMongoDb } = require("./pg_mongo");

const URI  = process.env.MONGO_URI || "";
const NAME = process.env.MONGO_DB  || "bot";
const PG_URL = process.env.DATABASE_URL || "";

let _client = null;

async function getDb() {
  if (!URI && PG_URL) {
    return createPgMongoDb(PG_URL);
  }
  const targetUri = URI || "mongodb://localhost:27017";
  if (_client && _client.topology && _client.topology.isConnected()) {
    return _client.db(NAME);
  }
  _client = new MongoClient(targetUri, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });
  await _client.connect();
  return _client.db(NAME);
}

module.exports = { getDb };
