import express from 'express'
import cors from 'cors';
import { MongoClient, ObjectId } from 'mongodb';
import 'dotenv/config'
import { createRemoteJWKSet, jwtVerify } from 'jose';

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
const eventInfo = database.collection("event-info");
const userJoinedEvent = database.collection("joined-user")

const verifyToken = async (req, res, next) =>{
  const authHeader = req.headers.authorization;
  if(!authHeader){
    return res.status(401).send({message: "Unauthorized!"});
  }
  const token = authHeader.split(" ")[1];
  if(!token){
    return res.status(401).send({message: "Unauthorized!"});
  }
  const JWKS = createRemoteJWKSet(
    new URL("http://localhost:3000/api/auth/jwks")
  );
  try{
    const {payload} = await jwtVerify(token, JWKS);
    next();
  } catch (error) {
    return res.status(500).send({message: "Server Error!"});
  }
  console.log(payload);
}

app.get('/', (req, res) => {
  res.send('Hello!');
})

app.get('/event-info', async (req, res) => {
  const cursor = eventInfo.find({});
  const allEventInfo = await cursor.toArray();
  res.send(allEventInfo);
})

app.get('/event-info/:eventId', verifyToken, async (req, res) => {
  const id = req.params.eventId;
  if (!ObjectId.isValid(id)) {
    return res.status(404).send({ message: "Event not found" });
  }
  const query = { _id: new ObjectId(id) };
  const result = await eventInfo.findOne(query);
  res.send(result);
})

app.post('/event-info', verifyToken, async (req, res) => {
  // console.log("Post request received")
  const newEvent = req.body;
  // console.log("new event", newEvent);
  const result = await eventInfo.insertOne(newEvent);
  res.send(result);
})

app.patch("/event-info/:eventId", async (req, res) => {

  const id = req.params.eventId;
  const updatedEvent = req.body;
  // console.log("name", updatedEvent);

  const filter = { _id: new ObjectId(id) };

  const updateEvent = {
    $set: {
      title: updatedEvent.title,
      category: updatedEvent.category,
      description: updatedEvent.description,
      image: updatedEvent.image,
      location: updatedEvent.location,
      date: updatedEvent.date,
      startTime: updatedEvent.startTime,
      endTime: updatedEvent.endTime,
      status: updatedEvent.status,
    },
  };
  const result = await eventInfo.updateOne(filter, updateEvent);
  res.send(result);
});

app.delete('/event-info/:eventId', async (req, res) => {
  const id = req.params.eventId;
  const query = { _id: new ObjectId(id) };
  const result = await eventInfo.deleteOne(query);
  res.send(result);
})



//when user click on leave this event
app.delete("/event-joins-user/:eventId", async (req, res) => {
  const session = client.startSession();

  try {
    const { eventId } = req.params;
    const { email } = req.body;

    if (!ObjectId.isValid(eventId)) {
      return res.status(400).send({
        message: "Invalid event ID",
      });
    }

    const eventObjectId = new ObjectId(eventId);

    await session.withTransaction(async () => {
      // Delete user's registration
      const deleteResult = await userJoinedEvent.deleteOne(
        {
          eventId: eventObjectId,
          email,
        },
        { session }
      );

      // Make sure the user was actually registered
      if (deleteResult.deletedCount === 0) {
        throw new Error("REGISTRATION_NOT_FOUND");
      }

      // Decrease attendees by 1
      const updateResult = await eventInfo.updateOne(
        {
          _id: eventObjectId,
          attendees: { $gt: 0 },
        },
        {
          $inc: { attendees: -1 },
        },
        { session }
      );

      if (updateResult.matchedCount === 0) {
        throw new Error("EVENT_UPDATE_FAILED");
      }
    });

    res.status(200).send({
      message: "Successfully left the event",
    });
  } finally {
    await session.endSession();
  }
});


//when user click on join this event
app.post("/event-joins-user", async (req, res) => {
  const session = client.startSession();

  try {
    const { eventId, email, name } = req.body;

    // Get authenticated user information
    if (!ObjectId.isValid(eventId)) {
      return res.status(400).send({
        message: "Invalid event ID",
      });
    }

    const eventObjectId = new ObjectId(eventId);

    await session.withTransaction(async () => {

      // Increase attendees by 1
      await eventInfo.updateOne(
        { _id: eventObjectId },
        { $inc: { attendees: 1 } },
        { session }
      );

      // Create registration document
      await userJoinedEvent.insertOne(
        {
          eventId: eventObjectId,
          email,
          name,
          joinedAt: new Date(),
        },
        { session }
      );
    });

    res.status(201).send({
      message: "Successfully joined the event",
    });

  } finally {
    await session.endSession();
  }
});


//Get joined event information
app.get("/joined-events/:email", async (req, res) => {
  const email = req.params.email;

  const result = await userJoinedEvent.aggregate([
    { $match: { email } },
    {
      $lookup: {
        from: "event-info",
        let: { id: "$eventId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $eq: ["$_id", { $toObjectId: "$$id" }],
              },
            },
          },
        ],
        as: "eventDetails",
      },
    },
    { $unwind: "$eventDetails" },
    { $replaceRoot: { newRoot: "$eventDetails" } },
  ]).toArray();

  res.send(result);
});


app.listen(port, (req, res) => {
  console.log(`Server is running on port ${port}`)
})  