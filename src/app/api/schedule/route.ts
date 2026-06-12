import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ddbDocClient, TABLE, orgKey } from "@/lib/db";
import { WeekQuerySchema } from "@/lib/validations";
import { QueryCommand } from "@aws-sdk/lib-dynamodb";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;

  try {
    const { searchParams } = new URL(req.url);
    const week = searchParams.get("week");

    const parsed = WeekQuerySchema.safeParse({ week });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.format() }, { status: 400 });
    }

    const weekVal = parsed.data.week;

    const [shiftsRes, staffRes] = await Promise.all([
      ddbDocClient.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: {
            ":pk": orgKey(orgId),
            ":sk": `SHIFT#${weekVal}`,
          },
        })
      ),
      ddbDocClient.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: {
            ":pk": orgKey(orgId),
            ":sk": "STAFF#",
          },
        })
      ),
    ]);

    return NextResponse.json(
      {
        shifts: shiftsRes.Items || [],
        staff: staffRes.Items || [],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error fetching schedule data:", error);
    return NextResponse.json(
      { error: "Failed to fetch schedule data" },
      { status: 500 }
    );
  }
}
