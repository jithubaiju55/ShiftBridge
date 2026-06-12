export interface Organisation {
  orgId: string;
  name: string;
  timezone: string;
  ownerEmail: string;
  planTier: 'free' | 'pro' | 'business';
  shiftThresholdWeekly: number;
}

export interface StaffMember {
  orgId: string;
  staffId: string;
  name: string;
  role: string;
  email: string;
  reliabilityScore: number;
  availability: {
    MORNING: boolean;
    EVENING: boolean;
    NIGHT: boolean;
  };
  daysOffRequested: string[];
  active: boolean;
}

export interface ShiftAssignment {
  orgId: string;
  sk: string;
  staffId: string;
  date: string;
  slot: 'MORNING' | 'EVENING' | 'NIGHT';
  status: 'ASSIGNED' | 'CANCELLED';
}

export interface SwapRequest {
  orgId: string;
  sk: string;
  requestingStaff: string;
  targetStaff: string;
  date: string;
  slot: 'MORNING' | 'EVENING' | 'NIGHT';
  status: 'PENDING' | 'APPROVED' | 'DECLINED';
  createdAt: string;
}

export interface AttendanceEvent {
  orgId: string;
  sk: string;
  staffId: string;
  date: string;
  slot: 'MORNING' | 'EVENING' | 'NIGHT';
  outcome: 'SHOWED_UP' | 'NO_SHOW' | 'LATE';
  loggedAt: string;
}

export interface PublishedSchedule {
  orgId: string;
  weekId: string;
  publishedAt: string;
  status: 'DRAFT' | 'PUBLISHED';
}
