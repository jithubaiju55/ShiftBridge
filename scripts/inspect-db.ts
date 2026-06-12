import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import { ddbDocClient, TABLE } from "../src/lib/db";

async function inspect() {
  console.log(`Scanning DynamoDB table: "${TABLE}"...`);
  try {
    const res = await ddbDocClient.send(new ScanCommand({
      TableName: TABLE,
    }));
    console.log("Scan successful. Total items found:", res.Count);
    console.log(JSON.stringify(res.Items, null, 2));
  } catch (err) {
    console.error("Scan failed:", err);
  }
}

inspect();
