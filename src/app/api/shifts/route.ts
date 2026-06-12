import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ddbDocClient, TABLE, orgKey } from "@/lib/db";
import { CreateShiftSchema } from "@/lib/validations";
import { GetCommand, QueryCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { parseISO, format, isSameWeek } from "date-fns";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;

  try {
    const body = await req.json();
    const parsed = CreateShiftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.format() }, { status: 400 });
    }

    const { staffId, date, slot } = parsed.data;

    // 1. Conflict Check: Day Off
    const staffRes = await ddbDocClient.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: orgKey(orgId),
          SK: `STAFF#${staffId}`,
        },
      })
    );

    const staffItem = staffRes.Item;
    if (!staffItem) {
      return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
    }

    const dateObj = parseISO(date);
    const dayName = format(dateObj, "EEEE").toUpperCase();
    const daysOffRequested: string[] = staffItem.daysOffRequested || [];

    if (daysOffRequested.includes(dayName)) {
      return NextResponse.json(
        {
          conflict: "DAY_OFF",
          message: `${staffItem.name || staffId} has requested ${dayName} off.`,
        },
        { status: 409 }
      );
    }

    // 2. Conflict Check: Weekly Threshold (Overtime)
    const yearMonth = date.substring(0, 7); // e.g., "2026-06"
    const shiftsQueryRes = await ddbDocClient.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: {
          ":pk": orgKey(orgId),
          ":sk": `SHIFT#${yearMonth}`,
        },
      })
    );

    const monthlyShifts = shiftsQueryRes.Items || [];

    // Filter shifts in the same calendar week matching the staff member (excluding cancelled shifts)
    const currentWeekShifts = monthlyShifts.filter((shift) => {
      const isTargetStaff = shift.staff_id === staffId || shift.staffId === staffId;
      if (!isTargetStaff) return false;
      if (shift.status === "CANCELLED") return false;

      return isSameWeek(parseISO(shift.date), dateObj, { weekStartsOn: 1 });
    });

    // Fetch the organization record to retrieve weekly threshold
    const orgRes = await ddbDocClient.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: orgKey(orgId),
          SK: orgKey(orgId),
        },
      })
    );

    const orgItem = orgRes.Item;
    const threshold = orgItem?.shiftThresholdWeekly ?? 5; // Fallback threshold of 5

    if (currentWeekShifts.length >= threshold) {
      return NextResponse.json(
        {
          conflict: "OVERTIME",
          message: `Staff member has reached the weekly threshold of ${threshold} shifts.`,
        },
        { status: 409 }
      );
    }

    // 3. Save the Shift record
    const shiftItem = {
      PK: orgKey(orgId),
      SK: `SHIFT#${date}#${slot}#${staffId}`,
      staffId,
      staff_id: staffId, // Save staff_id for compatibility
      date,
      slot,
      status: "ASSIGNED",
      createdAt: new Date().toISOString(),
    };

    await ddbDocClient.send(
      new PutCommand({
        TableName: TABLE,
        Item: shiftItem,
        ConditionExpression: "attribute_not_exists(SK)",
      })
    );

    return NextResponse.json(shiftItem, { status: 201 });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return NextResponse.json(
        { error: "Shift already assigned for this staff member at this time" },
        { status: 409 }
      );
    }
    console.error("Error assigning shift:", error);
    return NextResponse.json({ error: "Failed to assign shift" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = session.user.orgId;

  try {
    const { searchParams } = new URL(req.url);
    const sk = searchParams.get("sk");
    if (!sk) {
      return NextResponse.json({ error: "Missing sk parameter" }, { status: 400 });
    }

    await ddbDocClient.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: orgKey(orgId),
          SK: sk,
        },
        UpdateExpression: "SET #status = :status, #updatedAt = :updatedAt",
        ExpressionAttributeNames: {
          "#status": "status",
          "#updatedAt": "updatedAt",
        },
        ExpressionAttributeValues: {
          ":status": "CANCELLED",
          ":updatedAt": new Date().toISOString(),
        },
        ConditionExpression: "attribute_exists(PK)",
      })
    );

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return NextResponse.json({ error: "Shift not found" }, { status: 404 });
    }
    console.error("Error cancelling shift:", error);
    return NextResponse.json({ error: "Failed to cancel shift" }, { status: 500 });
  }
}
