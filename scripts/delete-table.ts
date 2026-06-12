import { DynamoDBClient, DeleteTableCommand, DescribeTableCommand } from "@aws-sdk/client-dynamodb";

const requiredEnv = ["AWS_REGION", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "DYNAMODB_TABLE"];
for (const key of requiredEnv) {
  if (!process.env[key]) {
    console.error(`Startup Error: Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

const region = process.env.AWS_REGION!;
const accessKeyId = process.env.AWS_ACCESS_KEY_ID!;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY!;
const tableName = process.env.DYNAMODB_TABLE!;

const client = new DynamoDBClient({
  region,
  credentials: {
    accessKeyId,
    secretAccessKey,
  },
});

async function run() {
  console.log(`Deleting table "${tableName}"...`);
  try {
    await client.send(new DeleteTableCommand({ TableName: tableName }));
    console.log("Delete command submitted. Waiting for table to be deleted...");
    
    while (true) {
      try {
        await client.send(new DescribeTableCommand({ TableName: tableName }));
        console.log("Table still deleting...");
      } catch (error: any) {
        if (error.name === "ResourceNotFoundException") {
          console.log("Table successfully deleted.");
          break;
        } else {
          throw error;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  } catch (error: any) {
    if (error.name === "ResourceNotFoundException") {
      console.log(`Table "${tableName}" does not exist, nothing to delete.`);
    } else {
      console.error("Error deleting table:", error);
      process.exit(1);
    }
  }
}

run().catch((err) => {
  console.error("Unhandled error:", err);
  process.exit(1);
});
