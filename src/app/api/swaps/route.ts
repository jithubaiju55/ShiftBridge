import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ddbDocClient, TABLE, orgKey } from "@/lib/db";
import { CreateSwapSchema, ResolveSwapSchema } from "@/lib/validations";
import { GetCommand, QueryCommand, PutCommand, UpdateCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;

  try {
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status");

    const res = await ddbDocClient.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: {
          ":pk": orgKey(orgId),
          ":sk": "SWAP#",
        },
      })
    );

    let items = res.Items || [];

    if (statusParam) {
      items = items.filter((item) => item.status === statusParam);
    }

    return NextResponse.json(items, { status: 200 });
  } catch (error) {
    console.error("Error fetching swap requests:", error);
    return NextResponse.json(
      { error: "Failed to fetch swap requests" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId || !session.user?.staffId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;
  const requestingStaffId = session.user.staffId;

  try {
    const body = await req.json();
    const parsed = CreateSwapSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.format() }, { status: 400 });
    }

    const { targetStaffId, date, slot } = parsed.data;

    // Verify requesting staff member has an assigned shift on that date and slot
    const shiftRes = await ddbDocClient.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: orgKey(orgId),
          SK: `SHIFT#${date}#${slot}#${requestingStaffId}`,
        },
      })
    );

    const shiftItem = shiftRes.Item;
    if (!shiftItem || shiftItem.status !== "ASSIGNED") {
      return NextResponse.json(
        { error: "The requesting staff member is not scheduled for that shift." },
        { status: 400 }
      );
    }

    // Write SWAP# record
    const swapItem = {
      PK: orgKey(orgId),
      SK: `SWAP#${date}#${requestingStaffId}#${targetStaffId}`,
      requestingStaff: requestingStaffId,
      targetStaff: targetStaffId,
      targetStaffId: targetStaffId, // Save both for reliability
      date,
      slot,
      status: "PENDING",
      createdAt: new Date().toISOString(),
    };

    await ddbDocClient.send(
      new PutCommand({
        TableName: TABLE,
        Item: swapItem,
      })
    );

    return NextResponse.json(swapItem, { status: 201 });
  } catch (error) {
    console.error("Error creating swap request:", error);
    return NextResponse.json(
      { error: "Failed to create swap request" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;

  if (!session.user.isManager) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = ResolveSwapSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.format() }, { status: 400 });
    }

    const { swapSK, action } = parsed.data;

    // Fetch the existing swap request to inspect details
    const swapRes = await ddbDocClient.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: orgKey(orgId),
          SK: swapSK,
        },
      })
    );

    const swapItem = swapRes.Item;
    if (!swapItem) {
      return NextResponse.json({ error: "Swap request not found" }, { status: 404 });
    }

    const now = new Date().toISOString();
    const resolvedBy = session.user.email || "";

    if (action === "APPROVED") {
      // Execute the three operations atomically using TransactWriteItems
      const transactItems: any[] = [
        {
          Update: {
            TableName: TABLE,
            Key: {
              PK: orgKey(orgId),
              SK: swapSK,
            },
            UpdateExpression:
              "SET #status = :status, #resolvedAt = :resolvedAt, #resolvedBy = :resolvedBy",
            ExpressionAttributeNames: {
              "#status": "status",
              "#resolvedAt": "resolvedAt",
              "#resolvedBy": "resolvedBy",
            },
            ExpressionAttributeValues: {
              ":status": "APPROVED",
              ":resolvedAt": now,
              ":resolvedBy": resolvedBy,
            },
          },
        },
        {
          Update: {
            TableName: TABLE,
            Key: {
              PK: orgKey(orgId),
              SK: `SHIFT#${swapItem.date}#${swapItem.slot}#${swapItem.requestingStaff}`,
            },
            UpdateExpression: "SET #status = :status, #updatedAt = :updatedAt",
            ExpressionAttributeNames: {
              "#status": "status",
              "#updatedAt": "updatedAt",
            },
            ExpressionAttributeValues: {
              ":status": "SWAPPED",
              ":updatedAt": now,
            },
          },
        },
        {
          Put: {
            TableName: TABLE,
            Item: {
              PK: orgKey(orgId),
              SK: `SHIFT#${swapItem.date}#${swapItem.slot}#${swapItem.targetStaff}`,
              staffId: swapItem.targetStaff,
              staff_id: swapItem.targetStaff,
              date: swapItem.date,
              slot: swapItem.slot,
              status: "ASSIGNED",
              createdAt: now,
            },
          },
        },
      ];

      await ddbDocClient.send(
        new TransactWriteCommand({
          TransactItems: transactItems,
        })
      );
    } else {
      // DECLINED action
      await ddbDocClient.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: {
            PK: orgKey(orgId),
            SK: swapSK,
          },
          UpdateExpression:
            "SET #status = :status, #resolvedAt = :resolvedAt, #resolvedBy = :resolvedBy",
          ExpressionAttributeNames: {
            "#status": "status",
            "#resolvedAt": "resolvedAt",
            "#resolvedBy": "resolvedBy",
          },
          ExpressionAttributeValues: {
            ":status": "DECLINED",
            ":resolvedAt": now,
            ":resolvedBy": resolvedBy,
          },
          ConditionExpression: "attribute_exists(PK)",
        })
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Error resolving swap request:", error);
    return NextResponse.json(
      { error: "Failed to resolve swap request" },
      { status: 500 }
    );
  }
}
