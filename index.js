import express from 'express'
import cors from 'cors';
import 'dotenv/config'

const app = express();
const port = process.env.PORT || 5000;

//middleware
app.use(cors());
app.use(express.json());



app.get('/', (req, res) =>{
    res.send('Hello!');
})



app.listen(port, (req, res) =>{
    console.log(`Server is running on port ${port}`)
})  