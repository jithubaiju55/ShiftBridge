import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// Startup check for required AWS environment variables
const requiredEnv = ["AWS_REGION", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"];
for (const key of requiredEnv) {
  if (!process.env[key]) {
    throw new Error(`Startup Error: Missing required environment variable: ${key}`);
  }
}

const region = process.env.AWS_REGION;
const accessKeyId = process.env.AWS_ACCESS_KEY_ID!;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY!;

export const TABLE = process.env.DYNAMODB_TABLE || "shiftbridge";

export function orgKey(orgId: string): string {
  return `ORG#${orgId}`;
}

export function buildSK(prefix: string, ...segments: string[]): string {
  return [prefix, ...segments].join("#");
}

const globalForDdb = global as unknown as {
  ddbClient: DynamoDBClient | undefined;
  ddbDocClient: DynamoDBDocumentClient | undefined;
};

if (!globalForDdb.ddbClient) {
  globalForDdb.ddbClient = new DynamoDBClient({
    region,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

if (!globalForDdb.ddbDocClient) {
  globalForDdb.ddbDocClient = DynamoDBDocumentClient.from(globalForDdb.ddbClient, {
    marshallOptions: {
      removeUndefinedValues: true,
    },
  });
}

export const ddbDocClient = globalForDdb.ddbDocClient;
export default ddbDocClient;
