import { BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import { ddbDocClient, TABLE } from "../src/lib/db";
import { nanoid } from "nanoid";
import { subDays, format, startOfWeek, addDays } from "date-fns";

interface StaffSeed {
  name: string;
  role: string;
  showRate: number;
  availability: {
    MORNING: boolean;
    EVENING: boolean;
    NIGHT: boolean;
  };
  daysOffRequested: string[];
}

const staffTemplates: StaffSeed[] = [
  // Head Chef (1)
  {
    name: "Arun Patel",
    role: "Head Chef",
    showRate: 0.98,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["MONDAY"],
  },
  // Sous Chef (2)
  {
    name: "Rahul Sharma",
    role: "Sous Chef",
    showRate: 0.95,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["TUESDAY"],
  },
  {
    name: "Priyanka Sen",
    role: "Sous Chef",
    showRate: 0.96,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["WEDNESDAY"],
  },
  // Line Cook (4)
  {
    name: "Vikram Singh",
    role: "Line Cook",
    showRate: 0.88,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["THURSDAY"],
  },
  {
    name: "Amit Mishra",
    role: "Line Cook",
    showRate: 0.90,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["FRIDAY"],
  },
  {
    name: "Sneha Reddy",
    role: "Line Cook",
    showRate: 0.85,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["SATURDAY"],
  },
  {
    name: "Sanjay Gupta",
    role: "Line Cook",
    showRate: 0.89,
    availability: { MORNING: false, EVENING: true, NIGHT: true },
    daysOffRequested: ["SUNDAY"],
  },
  // Server (7)
  {
    name: "Rohan Das",
    role: "Server",
    showRate: 0.94,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["MONDAY", "TUESDAY"],
  },
  {
    name: "Anjali Nair",
    role: "Server",
    showRate: 0.88,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["TUESDAY", "WEDNESDAY"],
  },
  {
    name: "Manish Verma",
    role: "Server",
    showRate: 0.72,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["WEDNESDAY", "THURSDAY"],
  },
  {
    name: "Pooja Rao",
    role: "Server",
    showRate: 0.80,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["THURSDAY", "FRIDAY"],
  },
  {
    name: "Deepak Joshi",
    role: "Server",
    showRate: 0.68,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["FRIDAY", "SATURDAY"],
  },
  {
    name: "Neha Kapoor",
    role: "Server",
    showRate: 0.85,
    availability: { MORNING: false, EVENING: true, NIGHT: true },
    daysOffRequested: ["SATURDAY", "SUNDAY"],
  },
  {
    name: "Arjun Saxena",
    role: "Server",
    showRate: 0.91,
    availability: { MORNING: true, EVENING: false, NIGHT: false },
    daysOffRequested: ["SUNDAY", "MONDAY"],
  },
  // Host (2)
  {
    name: "Kirti Sharma",
    role: "Host",
    showRate: 0.87,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["MONDAY"],
  },
  {
    name: "Aditya Roy",
    role: "Host",
    showRate: 0.92,
    availability: { MORNING: true, EVENING: false, NIGHT: false },
    daysOffRequested: ["TUESDAY"],
  },
  // Bartender (2)
  {
    name: "Sameer Fernandez",
    role: "Bartender",
    showRate: 0.86,
    availability: { MORNING: false, EVENING: true, NIGHT: true },
    daysOffRequested: ["WEDNESDAY"],
  },
  {
    name: "Divya Krishnan",
    role: "Bartender",
    showRate: 0.93,
    availability: { MORNING: false, EVENING: true, NIGHT: true },
    daysOffRequested: ["THURSDAY"],
  },
  // Dishwasher (4)
  {
    name: "Rajesh Kumar",
    role: "Dishwasher",
    showRate: 0.78,
    availability: { MORNING: true, EVENING: true, NIGHT: false },
    daysOffRequested: ["FRIDAY"],
  },
  {
    name: "Suresh Yadav",
    role: "Dishwasher",
    showRate: 0.82,
    availability: { MORNING: false, EVENING: true, NIGHT: true },
    daysOffRequested: ["SATURDAY"],
  },
  {
    name: "Ramesh Gond",
    role: "Dishwasher",
    showRate: 0.75,
    availability: { MORNING: false, EVENING: true, NIGHT: true },
    daysOffRequested: ["SUNDAY"],
  },
  {
    name: "Anil Paswan",
    role: "Dishwasher",
    showRate: 0.80,
    availability: { MORNING: true, EVENING: false, NIGHT: false },
    daysOffRequested: ["MONDAY"],
  },
];

async function batchWriteAll(items: any[]) {
  const chunkSize = 25;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const putRequests = chunk.map((item) => ({
      PutRequest: { Item: item },
    }));

    await ddbDocClient.send(
      new BatchWriteCommand({
        RequestItems: {
          [TABLE]: putRequests,
        },
      })
    );
  }
}

async function main() {
  const orgId = "arun-restaurant";
  const orgPK = `ORG#${orgId}`;
  console.log(`Starting to seed ShiftBridge database table "${TABLE}"...`);

  // 1. Organization Record
  const orgItem = {
    PK: orgPK,
    SK: orgPK,
    orgId,
    name: "Arun's Kitchen",
    timezone: "Asia/Kolkata",
    ownerEmail: "arun@demo.shiftbridge.app",
    planTier: "pro",
    shiftThresholdWeekly: 4,
  };

  const staffItems: any[] = [];
  const historyItems: any[] = [];
  const shiftItems: any[] = [];

  const today = new Date();

  // 2. Generate Staff & History Records
  for (const template of staffTemplates) {
    const staffId = nanoid(8);
    const slug = template.name.toLowerCase().replace(/\s+/g, "-");
    const email = `${slug}@demo.shiftbridge.app`;

    const staffHistory: any[] = [];

    // Generate 90 days of attendance history going backwards from yesterday
    for (let day = 1; day <= 90; day++) {
      const targetDateObj = subDays(today, day);
      const dateStr = format(targetDateObj, "yyyy-MM-dd");

      const randomValue = Math.random();
      let outcome: "SHOWED_UP" | "NO_SHOW" | "LATE" = "NO_SHOW";

      if (randomValue < template.showRate) {
        outcome = "SHOWED_UP";
        if (Math.random() < 0.1) {
          outcome = "LATE";
        }
      }

      // Pick a slot matching their availability
      const availableSlots = Object.entries(template.availability)
        .filter(([_, available]) => available)
        .map(([slot, _]) => slot);
      const slot = availableSlots[Math.floor(Math.random() * availableSlots.length)] || "MORNING";

      staffHistory.push({
        PK: orgPK,
        SK: `HISTORY#${staffId}#${dateStr}`,
        staffId,
        date: dateStr,
        slot,
        outcome,
        loggedAt: new Date(targetDateObj.getTime() + 12 * 60 * 60 * 1000).toISOString(),
        loggedBy: "arun@demo.shiftbridge.app",
      });
    }

    // Compute reliability score
    const showedUpOrLate = staffHistory.filter(
      (e) => e.outcome === "SHOWED_UP" || e.outcome === "LATE"
    ).length;
    const computedReliabilityScore = Math.round((showedUpOrLate / 90) * 100);

    const staffItem = {
      PK: orgPK,
      SK: `STAFF#${staffId}`,
      staffId,
      name: template.name,
      role: template.role,
      email,
      availability: template.availability,
      daysOffRequested: template.daysOffRequested,
      reliabilityScore: computedReliabilityScore,
      active: true,
      createdAt: new Date().toISOString(),
    };

    staffItems.push(staffItem);
    historyItems.push(...staffHistory);
  }

  // 3. Generate shift schedule for the current week and the next week (14 days)
  const currentMonday = startOfWeek(today, { weekStartsOn: 1 });
  const weekShiftsCount: Record<string, number>[] = [{}, {}];

  const slots = ["MORNING", "EVENING", "NIGHT"];

  for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
    const targetDateObj = addDays(currentMonday, dayOffset);
    const dateStr = format(targetDateObj, "yyyy-MM-dd");
    const dayName = format(targetDateObj, "EEEE").toUpperCase();

    const weekIndex = dayOffset < 7 ? 0 : 1;

    for (const slot of slots) {
      // Find staff available for this slot, whose daysOffRequested does not contain dayName,
      // and who have not exceeded the 4 shifts weekly limit
      const eligibleStaff = staffItems.filter((staff) => {
        const count = weekShiftsCount[weekIndex][staff.staffId] || 0;
        if (count >= 4) return false;
        if (staff.daysOffRequested.includes(dayName)) return false;
        if (!staff.availability[slot as "MORNING" | "EVENING" | "NIGHT"]) return false;
        return true;
      });

      if (eligibleStaff.length > 0) {
        // Sort to distribute shifts fairly (select the person with the fewest shifts assigned in this week)
        eligibleStaff.sort((a, b) => {
          const countA = weekShiftsCount[weekIndex][a.staffId] || 0;
          const countB = weekShiftsCount[weekIndex][b.staffId] || 0;
          return countA - countB;
        });

        const selected = eligibleStaff[0];
        weekShiftsCount[weekIndex][selected.staffId] = (weekShiftsCount[weekIndex][selected.staffId] || 0) + 1;

        shiftItems.push({
          PK: orgPK,
          SK: `SHIFT#${dateStr}#${slot}#${selected.staffId}`,
          staffId: selected.staffId,
          staff_id: selected.staffId,
          date: dateStr,
          slot,
          status: "ASSIGNED",
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  // 4. Batch write all records to DynamoDB
  console.log("Writing organization record to DynamoDB...");
  await batchWriteAll([orgItem]);

  console.log(`Writing ${staffItems.length} staff records to DynamoDB...`);
  await batchWriteAll(staffItems);

  console.log(`Writing ${historyItems.length} history records to DynamoDB...`);
  await batchWriteAll(historyItems);

  console.log(`Writing ${shiftItems.length} shift schedule records to DynamoDB...`);
  await batchWriteAll(shiftItems);

  console.log("\n================ SEED SUMMARY ================");
  console.log(`Organisations written : 1`);
  console.log(`Staff members written : ${staffItems.length}`);
  console.log(`History records written: ${historyItems.length}`);
  console.log(`Shift records written  : ${shiftItems.length}`);
  console.log("==============================================\n");
}

main().catch((err) => {
  console.error("Fatal error running seed script:", err);
  process.exit(1);
});
