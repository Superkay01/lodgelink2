import { NextApiRequest, NextApiResponse } from 'next';
import { MongoClient } from 'mongodb';

const MONGO_URI = process.env.MONGO_URI;

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  const client = await MongoClient.connect(MONGO_URI!);
  const db = client.db();

  // Handle GET request (Fetch Payments)
  if (req.method === 'GET') {
    try {
      const payments = await db.collection('payments').find().toArray();
      client.close();
      res.status(200).json(payments);
    } catch (error) {
      client.close();
      res.status(500).json({ message: 'Failed to fetch payments', error });
    }
  }
  
  // Handle POST request (Add New Payment)
  else if (req.method === 'POST') {
    try {
      const { amount, userId, dueDate } = req.body; // Assuming payment info is sent in the body

      // Validate incoming data
      if (!amount || !userId || !dueDate) {
        return res.status(400).json({ message: 'Missing required fields' });
      }

      const newPayment = {
        amount,
        userId,
        status: 'Pending',  // Default status for a new payment
        dueDate,
        date: new Date().toISOString(), // Timestamp for the payment creation
      };

      const result = await db.collection('payments').insertOne(newPayment);
      client.close();
      res.status(201).json({ message: 'Payment created successfully', payment: result.ops[0] });
    } catch (error) {
      client.close();
      res.status(500).json({ message: 'Failed to create payment', error });
    }
  } 

  else {
    client.close();
    res.status(405).json({ message: 'Method Not Allowed' });
  }
};

export default handler;
