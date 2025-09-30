import { NextApiRequest, NextApiResponse } from 'next';
import { MongoClient } from 'mongodb';

const MONGO_URI = process.env.MONGO_URI;

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method === 'GET') {
    try {
      const client = await MongoClient.connect(MONGO_URI!);
      const db = client.db();
      const properties = await db.collection('properties').find().toArray();
      client.close();
      res.status(200).json(properties);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch properties', error });
    }
  } else {
    res.status(405).json({ message: 'Method Not Allowed' });
  }
};

export default handler;
