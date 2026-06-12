import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ddbDocClient, TABLE, orgKey } from "@/lib/db";
import { UpdateStaffSchema } from "@/lib/validations";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ staffId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;
  const { staffId } = await params;

  try {
    const body = await req.json();
    const parsed = UpdateStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.format() }, { status: 400 });
    }

    const data = parsed.data;
    const updateParts: string[] = [];
    const expressionAttributeNames: Record<string, string> = {};
    const expressionAttributeValues: Record<string, any> = {};

    const fields = ["name", "role", "email", "availability", "daysOffRequested", "active"];
    for (const field of fields) {
      if (data[field as keyof typeof data] !== undefined) {
        updateParts.push(`#${field} = :${field}`);
        expressionAttributeNames[`#${field}`] = field;
        expressionAttributeValues[`:${field}`] = data[field as keyof typeof data];
      }
    }

    // Always include/update updatedAt timestamp
    updateParts.push("#updatedAt = :updatedAt");
    expressionAttributeNames["#updatedAt"] = "updatedAt";
    expressionAttributeValues[":updatedAt"] = new Date().toISOString();

    const response = await ddbDocClient.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: orgKey(orgId),
          SK: `STAFF#${staffId}`,
        },
        UpdateExpression: `SET ${updateParts.join(", ")}`,
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
        ConditionExpression: "attribute_exists(PK)",
        ReturnValues: "ALL_NEW",
      })
    );

    return NextResponse.json(response.Attributes, { status: 200 });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
    }
    console.error("Error updating staff:", error);
    return NextResponse.json({ error: "Failed to update staff" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ staffId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;
  const { staffId } = await params;

  try {
    await ddbDocClient.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: orgKey(orgId),
          SK: `STAFF#${staffId}`,
        },
        UpdateExpression: "SET #active = :active, #updatedAt = :updatedAt",
        ExpressionAttributeNames: {
          "#active": "active",
          "#updatedAt": "updatedAt",
        },
        ExpressionAttributeValues: {
          ":active": false,
          ":updatedAt": new Date().toISOString(),
        },
        ConditionExpression: "attribute_exists(PK)",
      })
    );

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
    }
    console.error("Error soft-deleting staff:", error);
    return NextResponse.json({ error: "Failed to delete staff" }, { status: 500 });
  }
}
