import {
  DynamoDBClient,
  DescribeTableCommand,
  CreateTableCommand,
} from "@aws-sdk/client-dynamodb";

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
  console.log(`Checking if table "${tableName}" exists...`);
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    console.log(`Table "${tableName}" already exists.`);
    process.exit(0);
  } catch (error: any) {
    if (error.name === "ResourceNotFoundException") {
      console.log(`Table "${tableName}" does not exist. Creating table...`);
    } else {
      console.error("Error describing table:", error);
      process.exit(1);
    }
  }

  // Create the table
  try {
    await client.send(
      new CreateTableCommand({
        TableName: tableName,
        AttributeDefinitions: [
          { AttributeName: "PK", AttributeType: "S" },
          { AttributeName: "SK", AttributeType: "S" },
        ],
        KeySchema: [
          { AttributeName: "PK", KeyType: "HASH" },
          { AttributeName: "SK", KeyType: "RANGE" },
        ],
        BillingMode: "PAY_PER_REQUEST",
        StreamSpecification: {
          StreamEnabled: true,
          StreamViewType: "NEW_AND_OLD_IMAGES",
        },
        GlobalSecondaryIndexes: [
          {
            IndexName: "gsi-sk-pk",
            KeySchema: [
              { AttributeName: "SK", KeyType: "HASH" },
              { AttributeName: "PK", KeyType: "RANGE" },
            ],
            Projection: {
              ProjectionType: "ALL",
            },
          },
        ],
      })
    );
    console.log("Create table command submitted.");
  } catch (error) {
    console.error("Error creating table:", error);
    process.exit(1);
  }

  // Poll table status until active
  console.log("Polling table status...");
  while (true) {
    try {
      const response = await client.send(new DescribeTableCommand({ TableName: tableName }));
      const status = response.Table?.TableStatus;
      console.log(`Table status: ${status}`);
      if (status === "ACTIVE") {
        console.log(`Table is now active.`);
        console.log(`Table ARN: ${response.Table?.TableArn}`);
        console.log(`Stream ARN: ${response.Table?.LatestStreamArn}`);
        break;
      }
    } catch (error) {
      console.error("Error polling table status:", error);
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

run().catch((err) => {
  console.error("Unhandled error running script:", err);
  process.exit(1);
});
