/**
 * Web implementation of the database service using localStorage for persistence.
 * This mirrors the same API as database.ts (native/SQLite version).
 */
import { format } from 'date-fns';
import type {
  Employee, Drink, Order, OrderLog, BonusRule,
  ManualAdjustment, DailySettlement, DailySummary, MonthlySummary,
  BonusLineItem, ParsedBonusRule, OrderStatus, Shift, ShiftType, AnomalyStatRow,
} from '../types';

// ---- Simple Storage Helpers ----
function load<T>(key: string, defaultVal: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultVal;
  } catch { return defaultVal; }
}

function save<T>(key: string, val: T): void {
  localStorage.setItem(key, JSON.stringify(val));
}

function nextId(items: { id: number }[]): number {
  return items.length === 0 ? 1 : Math.max(...items.map(i => i.id)) + 1;
}

function now(): string {
  return format(new Date(), 'yyyy-MM-dd HH:mm:ss');
}

// ---- Init ----
export async function initDatabase(): Promise<void> {
  if (load<boolean>('initialized', false)) return;

  const defaultEmployees: Employee[] = [
    { id: 1, name: '老闆 Admin', role: 'admin', pin: '0000', active: 1, created_at: now() },
    { id: 2, name: 'Emma 服務生', role: 'waiter', pin: '1111', active: 1, created_at: now() },
    { id: 3, name: 'Kevin 服務生', role: 'waiter', pin: '2222', active: 1, created_at: now() },
    { id: 4, name: 'Leo 調酒師', role: 'bartender', pin: '3333', active: 1, created_at: now() },
    { id: 5, name: 'Amy 主管', role: 'manager', pin: '4444', active: 1, created_at: now() },
    { id: 6, name: '會計 Carol', role: 'accountant', pin: '5555', active: 1, created_at: now() },
  ];

  const defaultDrinks: Drink[] = [
    { id: 1, name: 'A款調酒', price: 300, bonus_per_cup: 30, active: 1, color: '#2196F3' },
    { id: 2, name: 'B款調酒', price: 400, bonus_per_cup: 50, active: 1, color: '#FF9800' },
    { id: 3, name: 'C款調酒', price: 500, bonus_per_cup: 80, active: 1, color: '#F44336' },
  ];

  const defaultRule: ParsedBonusRule = {
    perCupBonus: [],
    tiers: [
      { minSales: 0, maxSales: 29999, percent: 0, fixedBonus: 0 },
      { minSales: 30000, maxSales: 49999, percent: 3, fixedBonus: 0 },
      { minSales: 50000, maxSales: 79999, percent: 5, fixedBonus: 0 },
      { minSales: 80000, maxSales: null, percent: 8, fixedBonus: 0 },
    ],
    goalBonus: [{ targetSales: 50000, bonus: 1000 }],
  };

  const defaultBonusRule: BonusRule = {
    id: 1, name: '預設獎金規則',
    description: '每杯固定獎金 + 業績級距分紅',
    start_date: '2026-01-01', end_date: null,
    rule_json: JSON.stringify(defaultRule),
    active: 1, version: 1,
    created_by: 1, created_at: now(),
  };

  save('employees', defaultEmployees);
  save('drinks', defaultDrinks);
  save('orders', [] as Order[]);
  save('order_logs', [] as OrderLog[]);
  save('bonus_rules', [defaultBonusRule]);
  save('manual_adjustments', [] as ManualAdjustment[]);
  save('daily_settlements', [] as DailySettlement[]);
  save('shifts', [] as Shift[]);
  save('initialized', true);
}

// ---- Employees ----
export async function getEmployees(): Promise<Employee[]> {
  return load<Employee[]>('employees', []).filter(e => e.active === 1);
}

export async function getAllEmployees(): Promise<Employee[]> {
  return load<Employee[]>('employees', []);
}

export async function loginEmployee(pin: string): Promise<Employee | null> {
  return load<Employee[]>('employees', []).find(e => e.pin === pin && e.active === 1) ?? null;
}

export async function createEmployee(name: string, role: string, pin: string): Promise<number> {
  const emps = load<Employee[]>('employees', []);
  const newEmp: Employee = {
    id: nextId(emps), name, role: role as any, pin, active: 1, created_at: now(),
  };
  emps.push(newEmp);
  save('employees', emps);
  return newEmp.id;
}

export async function updateEmployee(id: number, name: string, role: string, pin: string, active: number): Promise<void> {
  const emps = load<Employee[]>('employees', []);
  const idx = emps.findIndex(e => e.id === id);
  if (idx >= 0) { emps[idx] = { ...emps[idx], name, role: role as any, pin, active }; }
  save('employees', emps);
}

// ---- Drinks ----
export async function getDrinks(): Promise<Drink[]> {
  return load<Drink[]>('drinks', []).filter(d => d.active === 1).sort((a, b) => a.price - b.price);
}

export async function getAllDrinks(): Promise<Drink[]> {
  return load<Drink[]>('drinks', []).sort((a, b) => a.price - b.price);
}

export async function createDrink(name: string, price: number, bonusPerCup: number, color: string): Promise<number> {
  const drinks = load<Drink[]>('drinks', []);
  const newDrink: Drink = { id: nextId(drinks), name, price, bonus_per_cup: bonusPerCup, active: 1, color };
  drinks.push(newDrink);
  save('drinks', drinks);
  return newDrink.id;
}

export async function updateDrink(id: number, name: string, price: number, bonusPerCup: number, color: string, active: number): Promise<void> {
  const drinks = load<Drink[]>('drinks', []);
  const idx = drinks.findIndex(d => d.id === id);
  if (idx >= 0) { drinks[idx] = { ...drinks[idx], name, price, bonus_per_cup: bonusPerCup, color, active }; }
  save('drinks', drinks);
}

// ---- Orders ----
function enrichOrder(order: Order): Order {
  const emps = load<Employee[]>('employees', []);
  const drinks = load<Drink[]>('drinks', []);
  const waiter = emps.find(e => e.id === order.waiter_id);
  const bartender = order.bartender_id ? emps.find(e => e.id === order.bartender_id) : null;
  const drink = drinks.find(d => d.id === order.drink_id);
  return {
    ...order,
    waiter_name: waiter?.name ?? '未知',
    bartender_name: bartender?.name,
    drink_name: drink?.name ?? '未知',
    drink_price: drink?.price,
    drink_color: drink?.color,
  } as any;
}

export async function createOrder(
  tableNo: string, billNo: string, waiterId: number,
  drinkId: number, quantity: number, unitPrice: number, notes: string,
  customerName: string = ''
): Promise<number> {
  const orders = load<Order[]>('orders', []);
  const id = nextId(orders);
  const newOrder: Order = {
    id, table_no: tableNo, bill_no: billNo, waiter_id: waiterId,
    bartender_id: null, drink_id: drinkId, quantity,
    unit_price: unitPrice, total_amount: quantity * unitPrice,
    status: 'pending', anomaly_type: null, notes, customer_name: customerName || null,
    created_at: now(), made_at: null, picked_at: null, settled_at: null,
  };
  orders.push(newOrder);
  save('orders', orders);
  logAction(id, 'created', waiterId, {}, { tableNo, drinkId, quantity, customerName }, '服務生建立請酒單');
  return id;
}

function logAction(orderId: number, action: string, changedBy: number, oldData: object, newData: object, reason: string): void {
  const logs = load<OrderLog[]>('order_logs', []);
  logs.push({
    id: nextId(logs), order_id: orderId, action, changed_by: changedBy,
    old_data: JSON.stringify(oldData), new_data: JSON.stringify(newData),
    reason, created_at: now(),
  });
  save('order_logs', logs);
}

export async function getOrdersForWaiter(waiterId: number, date?: string): Promise<Order[]> {
  const today = date || format(new Date(), 'yyyy-MM-dd');
  return load<Order[]>('orders', [])
    .filter(o => o.waiter_id === waiterId && o.created_at.startsWith(today))
    .map(enrichOrder)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getPendingOrders(): Promise<Order[]> {
  return load<Order[]>('orders', [])
    .filter(o => o.status === 'pending' || o.status === 'making')
    .map(enrichOrder)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function getReadyOrders(waiterId: number): Promise<Order[]> {
  return load<Order[]>('orders', [])
    .filter(o => o.status === 'ready' && o.waiter_id === waiterId)
    .map(enrichOrder);
}

export async function getAllTodayOrders(date?: string): Promise<Order[]> {
  const today = date || format(new Date(), 'yyyy-MM-dd');
  return load<Order[]>('orders', [])
    .filter(o => o.created_at.startsWith(today))
    .map(enrichOrder)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getBartenderTodayStats(bartenderId: number, date?: string): Promise<{
  made: number; madeCups: number; delivered: number; deliveredCups: number; waiting: number;
}> {
  const today = date || format(new Date(), 'yyyy-MM-dd');
  const orders = load<Order[]>('orders', []).filter(
    o => o.bartender_id === bartenderId && o.created_at.startsWith(today)
  );
  const made = orders.filter(o => ['ready','completed','settled'].includes(o.status));
  const delivered = orders.filter(o => ['completed','settled'].includes(o.status));
  const waiting = orders.filter(o => o.status === 'ready');
  return {
    made: made.length,
    madeCups: made.reduce((s, o) => s + o.quantity, 0),
    delivered: delivered.length,
    deliveredCups: delivered.reduce((s, o) => s + o.quantity, 0),
    waiting: waiting.length,
  };
}

export async function getAnomalyOrders(): Promise<Order[]> {
  return load<Order[]>('orders', [])
    .filter(o => o.status === 'anomaly')
    .map(enrichOrder)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function updateOrderStatus(
  orderId: number, status: OrderStatus, changedBy: number, reason: string
): Promise<void> {
  const orders = load<Order[]>('orders', []);
  const idx = orders.findIndex(o => o.id === orderId);
  if (idx < 0) return;
  const old = { ...orders[idx] };
  const ts = now();
  orders[idx] = {
    ...orders[idx],
    status,
    made_at: status === 'ready' ? ts : orders[idx].made_at,
    picked_at: status === 'completed' ? ts : orders[idx].picked_at,
    settled_at: status === 'settled' ? ts : orders[idx].settled_at,
  };
  save('orders', orders);
  logAction(orderId, `status_changed_to_${status}`, changedBy, { status: old.status }, { status }, reason);
}

export async function assignBartender(orderId: number, bartenderId: number): Promise<void> {
  const orders = load<Order[]>('orders', []);
  const idx = orders.findIndex(o => o.id === orderId);
  if (idx < 0) return;
  orders[idx] = { ...orders[idx], bartender_id: bartenderId, status: 'making', made_at: now() };
  save('orders', orders);
  logAction(orderId, 'bartender_assigned', bartenderId, {}, { bartenderId }, '調酒師接單');
}

export async function flagAnomaly(orderId: number, anomalyType: string, changedBy: number, reason: string): Promise<void> {
  const orders = load<Order[]>('orders', []);
  const idx = orders.findIndex(o => o.id === orderId);
  if (idx < 0) return;
  orders[idx] = { ...orders[idx], status: 'anomaly', anomaly_type: anomalyType };
  save('orders', orders);
  logAction(orderId, 'anomaly_flagged', changedBy, {}, { anomalyType }, reason);
}

export async function managerEditOrder(
  orderId: number, changes: Partial<Order>, managerId: number, reason: string
): Promise<void> {
  const orders = load<Order[]>('orders', []);
  const idx = orders.findIndex(o => o.id === orderId);
  if (idx < 0) return;
  const old = { ...orders[idx] };
  const qty = changes.quantity ?? orders[idx].quantity;
  const price = changes.unit_price ?? orders[idx].unit_price;
  orders[idx] = {
    ...orders[idx],
    ...changes,
    total_amount: qty * price,
    anomaly_type: changes.anomaly_type !== undefined ? changes.anomaly_type : orders[idx].anomaly_type,
  };
  save('orders', orders);
  logAction(orderId, 'manager_edit', managerId, old, changes, reason);
}

// ---- Settlement ----
export async function isDaySettled(date: string): Promise<boolean> {
  return load<DailySettlement[]>('daily_settlements', []).some(s => s.date === date);
}

export async function settleDayOrders(date: string, managerId: number): Promise<void> {
  const orders = load<Order[]>('orders', []);
  const ts = now();
  orders.forEach(o => {
    if (o.created_at.startsWith(date) && o.status === 'completed') {
      o.status = 'settled';
      o.settled_at = ts;
    }
  });
  save('orders', orders);

  const settlements = load<DailySettlement[]>('daily_settlements', []);
  if (!settlements.find(s => s.date === date)) {
    settlements.push({ id: nextId(settlements), date, settled_by: managerId, settled_at: ts });
    save('daily_settlements', settlements);
  }
}

export async function getDailySummary(date: string): Promise<DailySummary[]> {
  // Include all non-pending orders to correctly count anomalies per waiter
  const orders = load<Order[]>('orders', [])
    .filter(o => o.created_at.startsWith(date) && o.status !== 'pending');
  const emps = load<Employee[]>('employees', []);

  const map = new Map<number, DailySummary>();
  for (const o of orders) {
    if (!map.has(o.waiter_id)) {
      const emp = emps.find(e => e.id === o.waiter_id);
      map.set(o.waiter_id, {
        waiter_id: o.waiter_id, waiter_name: emp?.name ?? '未知',
        drink_a_qty: 0, drink_b_qty: 0, drink_c_qty: 0,
        total_qty: 0, total_sales: 0, anomaly_count: 0,
      });
    }
    const s = map.get(o.waiter_id)!;
    if (['completed', 'settled'].includes(o.status)) {
      if (o.drink_id === 1) s.drink_a_qty += o.quantity;
      if (o.drink_id === 2) s.drink_b_qty += o.quantity;
      if (o.drink_id === 3) s.drink_c_qty += o.quantity;
      s.total_qty += o.quantity;
      s.total_sales += o.total_amount;
    }
    if (o.anomaly_type) s.anomaly_count += 1;
  }
  return Array.from(map.values()).sort((a, b) => b.total_sales - a.total_sales);
}

export async function getAnomalyStats(filter: { date?: string; period?: string }): Promise<AnomalyStatRow[]> {
  const emps = load<Employee[]>('employees', []);
  let orders = load<Order[]>('orders', []).filter(o => !!o.anomaly_type);

  if (filter.date) {
    orders = orders.filter(o => o.created_at.startsWith(filter.date!));
  } else if (filter.period) {
    orders = orders.filter(o => o.created_at.startsWith(filter.period!));
  }

  const map = new Map<string, AnomalyStatRow>();
  for (const o of orders) {
    const key = `${o.waiter_id}__${o.anomaly_type}`;
    if (!map.has(key)) {
      const emp = emps.find(e => e.id === o.waiter_id);
      map.set(key, {
        waiter_id: o.waiter_id,
        waiter_name: emp?.name ?? '未知',
        anomaly_type: o.anomaly_type!,
        total: 0, approved: 0, cancelled: 0, pending: 0,
      });
    }
    const row = map.get(key)!;
    row.total += 1;
    if (['completed', 'settled'].includes(o.status)) row.approved += 1;
    else if (o.status === 'cancelled') row.cancelled += 1;
    else if (o.status === 'anomaly') row.pending += 1;
  }
  return Array.from(map.values()).sort((a, b) =>
    a.waiter_name.localeCompare(b.waiter_name) || b.total - a.total
  );
}

// ---- Monthly Summary ----
export async function getMonthlySummaries(period: string): Promise<MonthlySummary[]> {
  const [year, month] = period.split('-');
  const prefix = `${year}-${month}`;
  const orders = load<Order[]>('orders', [])
    .filter(o => o.created_at.startsWith(prefix) && ['completed','settled'].includes(o.status));

  const drinks = await getAllDrinks();
  const drinkMap = new Map(drinks.map(d => [d.id, d]));
  const adjs = load<ManualAdjustment[]>('manual_adjustments', []).filter(a => a.period === period);
  const emps = load<Employee[]>('employees', []);

  const activeRule = (await getBonusRules()).find(r => r.active === 1);
  const parsedRule: ParsedBonusRule = activeRule
    ? JSON.parse(activeRule.rule_json)
    : { perCupBonus: [], tiers: [], goalBonus: [] };

  const waiterMap = new Map<number, MonthlySummary>();

  for (const o of orders) {
    if (!waiterMap.has(o.waiter_id)) {
      const emp = emps.find(e => e.id === o.waiter_id);
      waiterMap.set(o.waiter_id, {
        waiter_id: o.waiter_id, waiter_name: emp?.name ?? '未知',
        total_sales: 0, total_qty: 0,
        drink_counts: {}, drink_sales: {},
        per_cup_bonus: 0, tier_bonus: 0, goal_bonus: 0,
        manual_bonus: 0, total_bonus: 0, bonus_details: [],
      });
    }
    const s = waiterMap.get(o.waiter_id)!;
    s.drink_counts[o.drink_id] = (s.drink_counts[o.drink_id] || 0) + o.quantity;
    s.drink_sales[o.drink_id] = (s.drink_sales[o.drink_id] || 0) + o.total_amount;
    s.total_sales += o.total_amount;
    s.total_qty += o.quantity;
  }

  for (const summary of waiterMap.values()) {
    const details: BonusLineItem[] = [];
    let perCupTotal = 0;

    for (const [drinkIdStr, qty] of Object.entries(summary.drink_counts)) {
      const drink = drinkMap.get(Number(drinkIdStr));
      if (!drink) continue;
      const bonus = qty * drink.bonus_per_cup;
      perCupTotal += bonus;
      details.push({ label: `${drink.name} 每杯獎金`, calculation: `${qty}杯 × $${drink.bonus_per_cup}`, amount: bonus });
    }
    summary.per_cup_bonus = perCupTotal;

    let tierBonus = 0;
    for (const tier of parsedRule.tiers) {
      if (summary.total_sales >= tier.minSales && (tier.maxSales === null || summary.total_sales <= tier.maxSales)) {
        if (tier.percent > 0) {
          tierBonus = summary.total_sales * (tier.percent / 100);
          details.push({ label: `業績分紅 ${tier.percent}%`, calculation: `$${summary.total_sales.toLocaleString()} × ${tier.percent}%`, amount: tierBonus });
        }
        if (tier.fixedBonus > 0) {
          tierBonus += tier.fixedBonus;
          details.push({ label: '固定業績獎金', calculation: `固定 $${tier.fixedBonus}`, amount: tier.fixedBonus });
        }
        break;
      }
    }
    summary.tier_bonus = tierBonus;

    let goalBonus = 0;
    for (const goal of parsedRule.goalBonus) {
      if (summary.total_sales >= goal.targetSales) {
        goalBonus += goal.bonus;
        details.push({ label: '達標獎金', calculation: `業績滿 $${goal.targetSales.toLocaleString()}`, amount: goal.bonus });
      }
    }
    summary.goal_bonus = goalBonus;

    const manualAdj = adjs.filter(a => a.employee_id === summary.waiter_id).reduce((s, a) => s + a.amount, 0);
    if (manualAdj !== 0) {
      details.push({ label: manualAdj > 0 ? '主管加給' : '主管扣款', calculation: '手動調整', amount: manualAdj });
    }
    summary.manual_bonus = manualAdj;
    summary.bonus_details = details;
    summary.total_bonus = Math.max(0, perCupTotal + tierBonus + goalBonus + manualAdj);
  }

  return Array.from(waiterMap.values()).sort((a, b) => b.total_sales - a.total_sales);
}

// ---- Bonus Rules ----
export async function getBonusRules(): Promise<BonusRule[]> {
  return load<BonusRule[]>('bonus_rules', []).sort((a, b) => b.version - a.version);
}

export async function getActiveBonusRule(): Promise<BonusRule | null> {
  return load<BonusRule[]>('bonus_rules', []).find(r => r.active === 1) ?? null;
}

export async function saveBonusRule(rule: Omit<BonusRule, 'id' | 'created_at'>): Promise<number> {
  const rules = load<BonusRule[]>('bonus_rules', []).map(r => ({ ...r, active: 0 }));
  const newRule: BonusRule = { ...rule, id: nextId(rules), created_at: now() };
  rules.push(newRule);
  save('bonus_rules', rules);
  return newRule.id;
}

// ---- Manual Adjustments ----
export async function addManualAdjustment(
  employeeId: number, amount: number, reason: string, period: string, createdBy: number
): Promise<void> {
  const adjs = load<ManualAdjustment[]>('manual_adjustments', []);
  adjs.push({ id: nextId(adjs), employee_id: employeeId, amount, reason, period, created_by: createdBy, created_at: now() });
  save('manual_adjustments', adjs);
}

export async function getManualAdjustments(period: string): Promise<ManualAdjustment[]> {
  const adjs = load<ManualAdjustment[]>('manual_adjustments', []).filter(a => a.period === period);
  const emps = load<Employee[]>('employees', []);
  return adjs.map(a => ({
    ...a,
    employee_name: emps.find(e => e.id === a.employee_id)?.name ?? '未知',
  }));
}

// ---- Order Logs ----
export async function getOrderLogs(orderId: number): Promise<OrderLog[]> {
  const logs = load<OrderLog[]>('order_logs', []).filter(l => l.order_id === orderId);
  const emps = load<Employee[]>('employees', []);
  return logs.map(l => ({
    ...l,
    changed_by_name: emps.find(e => e.id === l.changed_by)?.name ?? '未知',
  })).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// ---- Shifts ----
export async function getShiftsForDate(date: string): Promise<Shift[]> {
  const shifts = load<Shift[]>('shifts', []).filter(s => s.date === date);
  const emps = load<Employee[]>('employees', []);
  return shifts.map(s => ({
    ...s,
    employee_name: emps.find(e => e.id === s.employee_id)?.name ?? '未知',
    created_by_name: emps.find(e => e.id === s.created_by)?.name ?? '未知',
  })).sort((a, b) => (a.employee_name ?? '').localeCompare(b.employee_name ?? ''));
}

export async function getShiftsForEmployee(employeeId: number, month: string): Promise<Shift[]> {
  return load<Shift[]>('shifts', [])
    .filter(s => s.employee_id === employeeId && s.date.startsWith(month))
    .map(s => ({ ...s, status: s.status ?? 'scheduled' }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function createShift(
  employeeId: number, date: string, shiftType: ShiftType,
  checkIn: string | null, checkOut: string | null, notes: string, createdBy: number
): Promise<number> {
  const shifts = load<Shift[]>('shifts', []);
  const existing = shifts.findIndex(s => s.employee_id === employeeId && s.date === date);
  if (existing >= 0) {
    shifts[existing] = { ...shifts[existing], shift_type: shiftType, check_in: checkIn, check_out: checkOut, notes, created_by: createdBy, status: 'scheduled', absence_reason: null, waiter_note: null, confirmed_at: null };
    save('shifts', shifts);
    return shifts[existing].id;
  }
  const newShift: Shift = {
    id: nextId(shifts), employee_id: employeeId, date, shift_type: shiftType,
    check_in: checkIn, check_out: checkOut, notes, created_by: createdBy, created_at: now(),
    status: 'scheduled', absence_reason: null, waiter_note: null, confirmed_at: null,
  };
  shifts.push(newShift);
  save('shifts', shifts);
  return newShift.id;
}

export async function updateShift(
  id: number, shiftType: ShiftType, checkIn: string | null, checkOut: string | null, notes: string
): Promise<void> {
  const shifts = load<Shift[]>('shifts', []);
  const idx = shifts.findIndex(s => s.id === id);
  if (idx >= 0) {
    shifts[idx] = { ...shifts[idx], shift_type: shiftType, check_in: checkIn, check_out: checkOut, notes };
    save('shifts', shifts);
  }
}

export async function deleteShift(id: number): Promise<void> {
  const shifts = load<Shift[]>('shifts', []).filter(s => s.id !== id);
  save('shifts', shifts);
}

export async function getShiftsForMonth(month: string): Promise<Shift[]> {
  const shifts = load<Shift[]>('shifts', []).filter(s => s.date.startsWith(month));
  const emps = load<Employee[]>('employees', []);
  return shifts.map(s => ({
    ...s,
    status: s.status ?? 'scheduled',
    employee_name: emps.find(e => e.id === s.employee_id)?.name ?? '未知',
    created_by_name: emps.find(e => e.id === s.created_by)?.name ?? '未知',
  })).sort((a, b) => a.date.localeCompare(b.date));
}

export async function confirmShift(id: number): Promise<void> {
  const shifts = load<Shift[]>('shifts', []);
  const idx = shifts.findIndex(s => s.id === id);
  if (idx >= 0) {
    shifts[idx] = { ...shifts[idx], status: 'confirmed', confirmed_at: now() };
    save('shifts', shifts);
  }
}

export async function waiterBlockDay(employeeId: number, date: string, reason: string): Promise<void> {
  const shifts = load<Shift[]>('shifts', []);
  const existing = shifts.findIndex(s => s.employee_id === employeeId && s.date === date);
  if (existing >= 0) {
    shifts[existing] = { ...shifts[existing], status: 'blocked', waiter_note: reason };
    save('shifts', shifts);
  } else {
    const newShift: Shift = {
      id: nextId(shifts), employee_id: employeeId, date, shift_type: 'full',
      check_in: null, check_out: null, notes: '', created_by: employeeId, created_at: now(),
      status: 'blocked', absence_reason: null, waiter_note: reason, confirmed_at: null,
    };
    shifts.push(newShift);
    save('shifts', shifts);
  }
}

export async function markShiftAbsent(id: number, reason: string): Promise<void> {
  const shifts = load<Shift[]>('shifts', []);
  const idx = shifts.findIndex(s => s.id === id);
  if (idx >= 0) {
    shifts[idx] = { ...shifts[idx], status: 'absent', absence_reason: reason };
    save('shifts', shifts);
  }
}

export async function resetShiftStatus(id: number): Promise<void> {
  const shifts = load<Shift[]>('shifts', []);
  const idx = shifts.findIndex(s => s.id === id);
  if (idx >= 0) {
    shifts[idx] = { ...shifts[idx], status: 'scheduled', absence_reason: null, waiter_note: null, confirmed_at: null };
    save('shifts', shifts);
  }
}
