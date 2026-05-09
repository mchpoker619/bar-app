export type EmployeeRole = 'waiter' | 'bartender' | 'manager' | 'accountant' | 'admin';

export interface Employee {
  id: number;
  name: string;
  role: EmployeeRole;
  pin: string;
  active: number; // 1 = active, 0 = inactive
  created_at: string;
}

export interface Drink {
  id: number;
  name: string;
  price: number;
  bonus_per_cup: number;
  active: number;
  color: string;
}

export type OrderStatus =
  | 'pending'
  | 'making'
  | 'ready'
  | 'completed'
  | 'anomaly'
  | 'cancelled'
  | 'settled';

export interface Order {
  id: number;
  table_no: string;
  bill_no: string;
  waiter_id: number;
  waiter_name?: string;
  bartender_id: number | null;
  bartender_name?: string;
  drink_id: number;
  drink_name?: string;
  drink_price?: number;
  quantity: number;
  unit_price: number;
  total_amount: number;
  status: OrderStatus;
  anomaly_type: string | null;
  notes: string;
  customer_name: string | null;
  created_at: string;
  made_at: string | null;
  picked_at: string | null;
  settled_at: string | null;
}

export type ShiftType = 'morning' | 'evening' | 'full';
export type ShiftStatus = 'scheduled' | 'confirmed' | 'absent' | 'blocked';

export interface Shift {
  id: number;
  employee_id: number;
  employee_name?: string;
  date: string;
  shift_type: ShiftType;
  check_in: string | null;
  check_out: string | null;
  notes: string;
  created_by: number;
  created_by_name?: string;
  created_at: string;
  status: ShiftStatus;
  absence_reason: string | null;
  waiter_note: string | null;
  confirmed_at: string | null;
}

export interface OrderLog {
  id: number;
  order_id: number;
  action: string;
  changed_by: number;
  changed_by_name?: string;
  old_data: string;
  new_data: string;
  reason: string;
  created_at: string;
}

export interface BonusRule {
  id: number;
  name: string;
  description: string;
  start_date: string;
  end_date: string | null;
  rule_json: string;
  active: number;
  version: number;
  created_by: number;
  created_at: string;
}

export interface ParsedBonusRule {
  perCupBonus: {
    drinkId: number;
    bonusPerCup: number;
  }[];
  tiers: {
    minSales: number;
    maxSales: number | null;
    percent: number;
    fixedBonus: number;
  }[];
  goalBonus: {
    targetSales: number;
    bonus: number;
  }[];
}

export interface ManualAdjustment {
  id: number;
  employee_id: number;
  employee_name?: string;
  amount: number;
  reason: string;
  period: string; // YYYY-MM
  created_by: number;
  created_at: string;
}

export interface DailySettlement {
  id: number;
  date: string;
  settled_by: number;
  settled_at: string;
}

export interface DailySummary {
  waiter_id: number;
  waiter_name: string;
  drink_a_qty: number;
  drink_b_qty: number;
  drink_c_qty: number;
  total_qty: number;
  total_sales: number;
  anomaly_count: number;
}

export interface MonthlySummary {
  waiter_id: number;
  waiter_name: string;
  total_sales: number;
  total_qty: number;
  drink_counts: Record<number, number>;
  drink_sales: Record<number, number>;
  per_cup_bonus: number;
  tier_bonus: number;
  goal_bonus: number;
  manual_bonus: number;
  total_bonus: number;
  bonus_details: BonusLineItem[];
}

export interface BonusLineItem {
  label: string;
  calculation: string;
  amount: number;
}

export interface AnomalyStatRow {
  waiter_id: number;
  waiter_name: string;
  anomaly_type: string;
  total: number;
  approved: number;
  cancelled: number;
  pending: number;
}
