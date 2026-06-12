import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ddbDocClient, TABLE, orgKey } from "@/lib/db";
import { LogAttendanceSchema } from "@/lib/validations";
import { QueryCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { parseISO, differenceInCalendarDays } from "date-fns";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Only managers may access attendance history
  if (!session.user.isManager) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = session.user.orgId;

  try {
    const { searchParams } = new URL(req.url);
    const targetStaffId = searchParams.get("staffId");
    if (!targetStaffId) {
      return NextResponse.json(
        { error: "Missing staffId query parameter" },
        { status: 400 }
      );
    }

    const daysParam = searchParams.get("days");
    const days = daysParam ? parseInt(daysParam, 10) : 90;

    const res = await ddbDocClient.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: {
          ":pk": orgKey(orgId),
          ":sk": `HISTORY#${targetStaffId}#`,
        },
      })
    );

    const items = res.Items || [];
    const today = new Date();

    const filteredItems = items.filter((item) => {
      if (!item.date) return false;
      const itemDateObj = parseISO(item.date);
      const diff = differenceInCalendarDays(today, itemDateObj);
      // Only return records within the past N days (including today)
      return diff >= 0 && diff <= days;
    });

    // Sort by date descending
    filteredItems.sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    return NextResponse.json(filteredItems, { status: 200 });
  } catch (error) {
    console.error("Error fetching attendance history:", error);
    return NextResponse.json(
      { error: "Failed to fetch attendance history" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Only managers may log attendance outcome
  if (!session.user.isManager) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = session.user.orgId;

  try {
    const body = await req.json();
    const parsed = LogAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.format() }, { status: 400 });
    }

    const { staffId, date, slot, outcome } = parsed.data;

    const attendanceItem = {
      PK: orgKey(orgId),
      SK: `HISTORY#${staffId}#${date}`,
      staffId,
      date,
      slot,
      outcome,
      loggedAt: new Date().toISOString(),
      loggedBy: session.user.email || "",
    };

    // NOTE TO DEVELOPERS:
    // This write operation to DynamoDB triggers the DynamoDB Streams pipeline.
    // The stream emits an event containing this new HISTORY# item, which is
    // automatically processed asynchronously by an AWS Lambda function.
    // The Lambda function recalculates the staff member's reliability score
    // and updates their active staff record. Therefore, you will not find
    // any score calculation or update logic written within this API handler.
    await ddbDocClient.send(
      new PutCommand({
        TableName: TABLE,
        Item: attendanceItem,
        ConditionExpression: "attribute_not_exists(SK)",
      })
    );

    return NextResponse.json(attendanceItem, { status: 201 });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return NextResponse.json(
        {
          error: "Attendance has already been logged for this staff member on this date.",
        },
        { status: 409 }
      );
    }
    console.error("Error logging attendance:", error);
    return NextResponse.json({ error: "Failed to log attendance" }, { status: 500 });
  }
}
