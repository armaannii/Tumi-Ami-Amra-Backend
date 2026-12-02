import express from 'express'
import cors from 'cors';
import { MongoClient, ObjectId } from 'mongodb';
import 'dotenv/config'

const app = express();
const port = process.env.PORT || 5000;

//middleware
app.use(cors({
  origin: "http://localhost:3000",
}));
app.use(express.json());

const client = new MongoClient(`${process.env.MONGODB_URL}`);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}

const connectedClient = await connectToMongoDB(); 
const database = connectedClient.db("TumiAmiAmra");
const eventIfno = database.collection("event-info");

app.get('/', (req, res) =>{
    res.send('Hello!');
})

app.get('/event-info', async (req, res) =>{
  const cursor = eventIfno.find({});
  const allEventInfo = await cursor.toArray();
  res.send(allEventInfo);
})

app.get('/event-info/:eventId', async(req, res) =>{
    const id = req.params.eventId;
    const query = {_id: new ObjectId(id)};
    const result = await eventIfno.findOne(query);
    res.send(result);
})  

app.post('/event-info', async(req, res) =>{
  console.log("Post request received")
  const newEvent = req.body;
  console.log("new event", newEvent);
  const result = await eventIfno.insertOne(newEvent);
  res.send(result);
})

app.listen(port, (req, res) =>{
    console.log(`Server is running on port ${port}`)
})  