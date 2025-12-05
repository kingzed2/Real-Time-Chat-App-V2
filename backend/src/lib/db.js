import  mongoose  from "mongoose";


export async function connectDB() {
    try {   
        const conn = await mongoose.connect(process.env.MONGODB_URL);
        console.log(`MongoDB connected: ${conn.connection.host}`);
    } catch (error) {
    console.log("error connecting to MongoDB:", error);
       
    }       
}


