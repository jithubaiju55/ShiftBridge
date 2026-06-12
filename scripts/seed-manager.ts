import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddbDocClient, TABLE } from "../src/lib/db";

const requiredEnv = ["AWS_REGION", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "DYNAMODB_TABLE"];
for (const key of requiredEnv) {
  if (!process.env[key]) {
    console.error(`Startup Error: Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

async function run() {
  console.log(`Seeding test manager into table "${TABLE}"...`);
  try {
    await ddbDocClient.send(new PutCommand({
      TableName: TABLE,
      Item: {
        PK: "ORG#demo-org",
        SK: "STAFF#test-manager",
        email: "jithubaiju124@gmail.com",
        name: "Jithu",
        isManager: true,
        role: "MANAGER",
        active: true,
        availability: {
          MORNING: true,
          EVENING: true,
          NIGHT: true,
        },
        daysOffRequested: [],
        reliabilityScore: 100,
      },
    }));
    console.log("Test manager successfully seeded.");
  } catch (error) {
    console.error("Error seeding test manager:", error);
    process.exit(1);
  }
}

run();
