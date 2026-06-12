import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ddbDocClient, TABLE, orgKey } from "@/lib/db";
import { CreateStaffSchema } from "@/lib/validations";
import { QueryCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { nanoid } from "nanoid";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;

  try {
    const res = await ddbDocClient.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: {
          ":pk": orgKey(orgId),
          ":sk": "STAFF#",
        },
      })
    );

    const items = res.Items || [];
    // Sort alphabetically by name
    items.sort((a, b) => (a.name || "").localeCompare(b.name || ""));

    return NextResponse.json(items, { status: 200 });
  } catch (error) {
    console.error("Error fetching staff:", error);
    return NextResponse.json({ error: "Failed to fetch staff" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;

  try {
    const body = await req.json();
    const parsed = CreateStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.format() }, { status: 400 });
    }

    const { name, role, email, availability, daysOffRequested } = parsed.data;

    // Generate unique staffId using name slug and a 10-char nanoid
    const slug = name.toLowerCase().replace(/\s+/g, "-");
    const uniqueSuffix = nanoid(10);
    const staffId = `${slug}-${uniqueSuffix}`;

    const item = {
      PK: orgKey(orgId),
      SK: `STAFF#${staffId}`,
      staffId,
      name,
      role,
      email,
      availability,
      daysOffRequested,
      reliabilityScore: 100,
      active: true,
      createdAt: new Date().toISOString(),
    };

    await ddbDocClient.send(
      new PutCommand({
        TableName: TABLE,
        Item: item,
        ConditionExpression: "attribute_not_exists(PK)",
      })
    );

    return NextResponse.json(item, { status: 201 });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return NextResponse.json({ error: "Staff member already exists" }, { status: 409 });
    }
    console.error("Error creating staff:", error);
    return NextResponse.json({ error: "Failed to create staff" }, { status: 500 });
  }
}
