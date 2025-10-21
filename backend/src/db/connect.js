import mongoose from "mongoose";

const connect = async () => {
  try {
    console.log("Attempting to connect to database...");
    await mongoose.connect(process.env.MONGO_URI, {});
    console.log("connected to database...");
  } catch (error) {
    console.error("Error connecting to MongoDB:", error);
    process.exit(1); // Exit the process with failure
  }
};

export default connect;
