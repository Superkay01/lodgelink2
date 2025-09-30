import { MongoClient, Db } from "mongodb";

const uri = process.env.MONGO_URI!;
let client: MongoClient | null = null;
let db: Db | null = null;

export async function getDb(): Promise<Db> {
  if (db) return db;
  if (!client) client = new MongoClient(uri);
  if (!client.topology?.isConnected()) await client.connect();
  db = client.db(); // default DB from URI
  return db;
}
