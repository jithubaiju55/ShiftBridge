import { z } from "zod";

const DayNameEnum = z.enum([
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
]);

const ShiftSlotEnum = z.enum(["MORNING", "EVENING", "NIGHT"]);

export const CreateStaffSchema = z.object({
  name: z.string().trim().min(1).max(100),
  role: z.string().trim().min(1).max(100),
  email: z.string().email(),
  availability: z.object({
    MORNING: z.boolean(),
    EVENING: z.boolean(),
    NIGHT: z.boolean(),
  }),
  daysOffRequested: z
    .array(DayNameEnum)
    .refine((arr) => new Set(arr).size === arr.length, {
      message: "No duplicates allowed in days off requests",
    }),
});

export const UpdateStaffSchema = CreateStaffSchema.partial().extend({
  active: z.boolean().optional(),
});

export const CreateShiftSchema = z.object({
  staffId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must match YYYY-MM-DD format"),
  slot: ShiftSlotEnum,
});

export const CreateSwapSchema = z.object({
  targetStaffId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must match YYYY-MM-DD format"),
  slot: ShiftSlotEnum,
});

export const ResolveSwapSchema = z.object({
  swapSK: z.string().min(1),
  action: z.enum(["APPROVED", "DECLINED"]),
});

export const LogAttendanceSchema = z.object({
  staffId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must match YYYY-MM-DD format"),
  slot: ShiftSlotEnum,
  outcome: z.enum(["SHOWED_UP", "NO_SHOW", "LATE"]),
});

export const WeekQuerySchema = z.object({
  week: z.string().regex(/^\d{4}-\d{2}$/, "Week must match YYYY-MM format"),
});
