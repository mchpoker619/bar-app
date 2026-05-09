import * as SQLite from 'expo-sqlite';
import { format } from 'date-fns';
import type {
  Employee, Drink, Order, OrderLog, BonusRule,
  ManualAdjustment, DailySettlement, DailySummary, MonthlySummary,
  BonusLineItem, ParsedBonusRule, OrderStatus, Shift, ShiftType, ShiftStatus, AnomalyStatRow
} from '../types';

let db: SQLite.SQLiteDatabase | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    db = await SQLite.openDatabaseAsync('barapp.db');
  }
  return db;
}

export async function initDatabase(): Promise<void> {
  const database = await getDb();
  await database.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      pin TEXT NOT NULL,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS drinks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      bonus_per_cup REAL DEFAULT 0,
      active INTEGER DEFAULT 1,
      color TEXT DEFAULT '#6200ea'
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_no TEXT NOT NULL,
      bill_no TEXT DEFAULT '',
      waiter_id INTEGER NOT NULL,
      bartender_id INTEGER,
      drink_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      anomaly_type TEXT,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      made_at TEXT,
      picked_at TEXT,
      settled_at TEXT,
      FOREIGN KEY (waiter_id) REFERENCES employees(id),
      FOREIGN KEY (bartender_id) REFERENCES employees(id),
      FOREIGN KEY (drink_id) REFERENCES drinks(id)
    );

    CREATE TABLE IF NOT EXISTS order_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      changed_by INTEGER NOT NULL,
      old_data TEXT DEFAULT '{}',
      new_data TEXT DEFAULT '{}',
      reason TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (changed_by) REFERENCES employees(id)
    );

    CREATE TABLE IF NOT EXISTS bonus_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      start_date TEXT NOT NULL,
      end_date TEXT,
      rule_json TEXT NOT NULL,
      active INTEGER DEFAULT 1,
      version INTEGER DEFAULT 1,
      created_by INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS manual_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      reason TEXT NOT NULL,
      period TEXT NOT NULL,
      created_by INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (employee_id) REFERENCES employees(id),
      FOREIGN KEY (created_by) REFERENCES employees(id)
    );

    CREATE TABLE IF NOT EXISTS daily_settlements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL UNIQUE,
      settled_by INTEGER NOT NULL,
      settled_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (settled_by) REFERENCES employees(id)
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      shift_type TEXT NOT NULL DEFAULT 'full',
      check_in TEXT,
      check_out TEXT,
      notes TEXT DEFAULT '',
      created_by INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(employee_id, date),
      FOREIGN KEY (employee_id) REFERENCES employees(id),
      FOREIGN KEY (created_by) REFERENCES employees(id)
    );
  `);

  // Migrations
  try { await database.execAsync(`ALTER TABLE orders ADD COLUMN customer_name TEXT DEFAULT ''`); } catch {}
  try { await database.execAsync(`ALTER TABLE shifts ADD COLUMN status TEXT DEFAULT 'scheduled'`); } catch {}
  try { await database.execAsync(`ALTER TABLE shifts ADD COLUMN absence_reason TEXT`); } catch {}
  try { await database.execAsync(`ALTER TABLE shifts ADD COLUMN waiter_note TEXT`); } catch {}
  try { await database.execAsync(`ALTER TABLE shifts ADD COLUMN confirmed_at TEXT`); } catch {}

  await seedDefaultData(database);
}

async function seedDefaultData(database: SQLite.SQLiteDatabase): Promise<void> {
  const emp = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM employees'
  );
  if (emp && emp.count > 0) return;

  await database.execAsync(`
    INSERT INTO employees (name, role, pin) VALUES
      ('老闆 Admin', 'admin', '0000'),
      ('Emma 服務生', 'waiter', '1111'),
      ('Kevin 服務生', 'waiter', '2222'),
      ('Leo 調酒師', 'bartender', '3333'),
      ('Amy 主管', 'manager', '4444'),
      ('會計 Carol', 'accountant', '5555');

    INSERT INTO drinks (name, price, bonus_per_cup, color) VALUES
      ('A款調酒', 300, 30, '#2196F3'),
      ('B款調酒', 400, 50, '#FF9800'),
      ('C款調酒', 500, 80, '#F44336');
  `);

  const defaultRule: ParsedBonusRule = {
    perCupBonus: [],
    tiers: [
      { minSales: 0, maxSales: 29999, percent: 0, fixedBonus: 0 },
      { minSales: 30000, maxSales: 49999, percent: 3, fixedBonus: 0 },
      { minSales: 50000, maxSales: 79999, percent: 5, fixedBonus: 0 },
      { minSales: 80000, maxSales: null, percent: 8, fixedBonus: 0 },
    ],
    goalBonus: [
      { targetSales: 50000, bonus: 1000 },
    ],
  };

  await database.runAsync(
    `INSERT INTO bonus_rules (name, description, start_date, rule_json, active, created_by)
     VALUES (?, ?, ?, ?, 1, 1)`,
    ['預設獎金規則', '每杯固定獎金 + 業績級距分紅', '2026-01-01', JSON.stringify(defaultRule)]
  );
}

// ---- Employee ----
export async function getEmployees(): Promise<Employee[]> {
  const database = await getDb();
  return database.getAllAsync<Employee>('SELECT * FROM employees WHERE active = 1 ORDER BY role, name');
}

export async function getAllEmployees(): Promise<Employee[]> {
  const database = await getDb();
  return database.getAllAsync<Employee>('SELECT * FROM employees ORDER BY role, name');
}

export async function loginEmployee(pin: string): Promise<Employee | null> {
  const database = await getDb();
  return database.getFirstAsync<Employee>(
    'SELECT * FROM employees WHERE pin = ? AND active = 1',
    [pin]
  );
}

export async function createEmployee(
  name: string, role: string, pin: string
): Promise<number> {
  const database = await getDb();
  const result = await database.runAsync(
    'INSERT INTO employees (name, role, pin) VALUES (?, ?, ?)',
    [name, role, pin]
  );
  return result.lastInsertRowId;
}

export async function updateEmployee(
  id: number, name: string, role: string, pin: string, active: number
): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'UPDATE employees SET name=?, role=?, pin=?, active=? WHERE id=?',
    [name, role, pin, active, id]
  );
}

// ---- Drinks ----
export async function getDrinks(): Promise<Drink[]> {
  const database = await getDb();
  return database.getAllAsync<Drink>('SELECT * FROM drinks WHERE active = 1 ORDER BY price');
}

export async function getAllDrinks(): Promise<Drink[]> {
  const database = await getDb();
  return database.getAllAsync<Drink>('SELECT * FROM drinks ORDER BY price');
}

export async function createDrink(
  name: string, price: number, bonusPerCup: number, color: string
): Promise<number> {
  const database = await getDb();
  const result = await database.runAsync(
    'INSERT INTO drinks (name, price, bonus_per_cup, color) VALUES (?, ?, ?, ?)',
    [name, price, bonusPerCup, color]
  );
  return result.lastInsertRowId;
}

export async function updateDrink(
  id: number, name: string, price: number, bonusPerCup: number, color: string, active: number
): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'UPDATE drinks SET name=?, price=?, bonus_per_cup=?, color=?, active=? WHERE id=?',
    [name, price, bonusPerCup, color, active, id]
  );
}

// ---- Orders ----
const ORDER_WITH_NAMES = `
  SELECT o.*,
    e1.name as waiter_name,
    e2.name as bartender_name,
    d.name as drink_name,
    d.price as drink_price,
    d.color as drink_color
  FROM orders o
  LEFT JOIN employees e1 ON o.waiter_id = e1.id
  LEFT JOIN employees e2 ON o.bartender_id = e2.id
  LEFT JOIN drinks d ON o.drink_id = d.id
`;

export async function createOrder(
  tableNo: string, billNo: string, waiterId: number,
  drinkId: number, quantity: number, unitPrice: number, notes: string,
  customerName: string = ''
): Promise<number> {
  const database = await getDb();
  const total = quantity * unitPrice;
  const result = await database.runAsync(
    `INSERT INTO orders (table_no, bill_no, waiter_id, drink_id, quantity, unit_price, total_amount, notes, customer_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [tableNo, billNo, waiterId, drinkId, quantity, unitPrice, total, notes, customerName]
  );
  await logOrderAction(result.lastInsertRowId, 'created', waiterId, {}, {
    tableNo, billNo, drinkId, quantity, unitPrice, customerName
  }, '服務生建立請酒單');
  return result.lastInsertRowId;
}

export async function getOrdersForWaiter(waiterId: number, date?: string): Promise<Order[]> {
  const database = await getDb();
  const today = date || format(new Date(), 'yyyy-MM-dd');
  return database.getAllAsync<Order>(
    `${ORDER_WITH_NAMES} WHERE o.waiter_id = ? AND date(o.created_at) = ? ORDER BY o.created_at DESC`,
    [waiterId, today]
  );
}

export async function getPendingOrders(): Promise<Order[]> {
  const database = await getDb();
  return database.getAllAsync<Order>(
    `${ORDER_WITH_NAMES} WHERE o.status IN ('pending','making') ORDER BY o.created_at ASC`
  );
}

export async function getReadyOrders(waiterId: number): Promise<Order[]> {
  const database = await getDb();
  return database.getAllAsync<Order>(
    `${ORDER_WITH_NAMES} WHERE o.status = 'ready' AND o.waiter_id = ? ORDER BY o.made_at DESC`,
    [waiterId]
  );
}

export async function getAllTodayOrders(date?: string): Promise<Order[]> {
  const database = await getDb();
  const today = date || format(new Date(), 'yyyy-MM-dd');
  return database.getAllAsync<Order>(
    `${ORDER_WITH_NAMES} WHERE date(o.created_at) = ? ORDER BY o.created_at DESC`,
    [today]
  );
}

export async function getBartenderTodayStats(bartenderId: number, date?: string): Promise<{
  made: number; madeCups: number; delivered: number; deliveredCups: number; waiting: number;
}> {
  const database = await getDb();
  const today = date || format(new Date(), 'yyyy-MM-dd');
  const rows = await database.getAllAsync<{ status: string; qty: number }>(`
    SELECT status, SUM(quantity) as qty
    FROM orders
    WHERE bartender_id = ? AND date(created_at) = ?
    GROUP BY status
  `, [bartenderId, today]);

  const map = new Map(rows.map(r => [r.status, r.qty]));
  const readyQty = map.get('ready') ?? 0;
  const completedQty = (map.get('completed') ?? 0) + (map.get('settled') ?? 0);

  const rowsCount = await database.getAllAsync<{ status: string; cnt: number }>(`
    SELECT status, COUNT(*) as cnt
    FROM orders
    WHERE bartender_id = ? AND date(created_at) = ?
    GROUP BY status
  `, [bartenderId, today]);
  const cntMap = new Map(rowsCount.map(r => [r.status, r.cnt]));

  const madeCnt = (cntMap.get('ready') ?? 0) + (cntMap.get('completed') ?? 0) + (cntMap.get('settled') ?? 0);
  const deliveredCnt = (cntMap.get('completed') ?? 0) + (cntMap.get('settled') ?? 0);

  return {
    made: madeCnt,
    madeCups: readyQty + completedQty,
    delivered: deliveredCnt,
    deliveredCups: completedQty,
    waiting: cntMap.get('ready') ?? 0,
  };
}

export async function getAnomalyOrders(): Promise<Order[]> {
  const database = await getDb();
  return database.getAllAsync<Order>(
    `${ORDER_WITH_NAMES} WHERE o.status = 'anomaly' ORDER BY o.created_at DESC`
  );
}

export async function updateOrderStatus(
  orderId: number, status: OrderStatus, changedBy: number,
  reason: string, extraFields?: Partial<Order>
): Promise<void> {
  const database = await getDb();
  const oldOrder = await database.getFirstAsync<Order>('SELECT * FROM orders WHERE id=?', [orderId]);

  const timeField = status === 'making' ? ', made_at = datetime(\'now\',\'localtime\')'
    : status === 'ready' ? ', made_at = datetime(\'now\',\'localtime\')'
    : status === 'completed' ? ', picked_at = datetime(\'now\',\'localtime\')'
    : status === 'settled' ? ', settled_at = datetime(\'now\',\'localtime\')'
    : '';

  await database.runAsync(
    `UPDATE orders SET status = ?${timeField} WHERE id = ?`,
    [status, orderId]
  );

  await logOrderAction(orderId, `status_changed_to_${status}`, changedBy,
    { status: oldOrder?.status }, { status }, reason);
}

export async function assignBartender(
  orderId: number, bartenderId: number
): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'UPDATE orders SET bartender_id = ?, status = \'making\', made_at = datetime(\'now\',\'localtime\') WHERE id = ?',
    [bartenderId, orderId]
  );
  await logOrderAction(orderId, 'bartender_assigned', bartenderId, {}, { bartenderId }, '調酒師接單');
}

export async function flagAnomaly(
  orderId: number, anomalyType: string, changedBy: number, reason: string
): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'UPDATE orders SET status = \'anomaly\', anomaly_type = ? WHERE id = ?',
    [anomalyType, orderId]
  );
  await logOrderAction(orderId, 'anomaly_flagged', changedBy, {}, { anomalyType }, reason);
}

export async function managerEditOrder(
  orderId: number, changes: Partial<Order>, managerId: number, reason: string
): Promise<void> {
  const database = await getDb();
  const oldOrder = await database.getFirstAsync<Order>('SELECT * FROM orders WHERE id=?', [orderId]);

  const setClauses: string[] = [];
  const values: (string | number | null)[] = [];

  if (changes.drink_id !== undefined) { setClauses.push('drink_id=?'); values.push(changes.drink_id); }
  if (changes.quantity !== undefined) { setClauses.push('quantity=?'); values.push(changes.quantity); }
  if (changes.unit_price !== undefined) {
    setClauses.push('unit_price=?'); values.push(changes.unit_price);
    const qty = changes.quantity ?? oldOrder?.quantity ?? 1;
    setClauses.push('total_amount=?'); values.push(qty * changes.unit_price);
  }
  if (changes.status !== undefined) { setClauses.push('status=?'); values.push(changes.status); }
  if (changes.anomaly_type !== undefined) { setClauses.push('anomaly_type=?'); values.push(changes.anomaly_type); }

  if (setClauses.length === 0) return;

  values.push(orderId);
  await database.runAsync(
    `UPDATE orders SET ${setClauses.join(', ')} WHERE id=?`,
    values
  );

  await logOrderAction(orderId, 'manager_edit', managerId, oldOrder as object, changes, reason);
}

// ---- Daily Settlement ----
export async function isDaySettled(date: string): Promise<boolean> {
  const database = await getDb();
  const row = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM daily_settlements WHERE date=?', [date]
  );
  return (row?.count ?? 0) > 0;
}

export async function settleDayOrders(date: string, managerId: number): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    `UPDATE orders SET status='settled', settled_at=datetime('now','localtime')
     WHERE date(created_at)=? AND status='completed'`,
    [date]
  );
  await database.runAsync(
    'INSERT OR IGNORE INTO daily_settlements (date, settled_by) VALUES (?, ?)',
    [date, managerId]
  );
}

export async function getDailySummary(date: string): Promise<DailySummary[]> {
  const database = await getDb();
  return database.getAllAsync<DailySummary>(`
    SELECT
      o.waiter_id,
      e.name as waiter_name,
      SUM(CASE WHEN o.drink_id=1 AND o.status IN ('completed','settled') THEN o.quantity ELSE 0 END) as drink_a_qty,
      SUM(CASE WHEN o.drink_id=2 AND o.status IN ('completed','settled') THEN o.quantity ELSE 0 END) as drink_b_qty,
      SUM(CASE WHEN o.drink_id=3 AND o.status IN ('completed','settled') THEN o.quantity ELSE 0 END) as drink_c_qty,
      SUM(CASE WHEN o.status IN ('completed','settled') THEN o.quantity ELSE 0 END) as total_qty,
      SUM(CASE WHEN o.status IN ('completed','settled') THEN o.total_amount ELSE 0 END) as total_sales,
      SUM(CASE WHEN o.anomaly_type IS NOT NULL THEN 1 ELSE 0 END) as anomaly_count
    FROM orders o
    JOIN employees e ON o.waiter_id = e.id
    WHERE date(o.created_at) = ?
      AND o.status != 'pending'
    GROUP BY o.waiter_id
    ORDER BY total_sales DESC
  `, [date]);
}

export async function getAnomalyStats(filter: { date?: string; period?: string }): Promise<AnomalyStatRow[]> {
  const database = await getDb();
  let whereClause = 'WHERE o.anomaly_type IS NOT NULL';
  const params: string[] = [];
  if (filter.date) {
    whereClause += ' AND date(o.created_at) = ?';
    params.push(filter.date);
  } else if (filter.period) {
    const [y, m] = filter.period.split('-');
    whereClause += ' AND date(o.created_at) BETWEEN ? AND ?';
    params.push(`${y}-${m}-01`, `${y}-${m}-31`);
  }
  return database.getAllAsync<AnomalyStatRow>(`
    SELECT
      o.waiter_id,
      e.name as waiter_name,
      o.anomaly_type,
      COUNT(*) as total,
      SUM(CASE WHEN o.status IN ('completed','settled') THEN 1 ELSE 0 END) as approved,
      SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END) as cancelled,
      SUM(CASE WHEN o.status = 'anomaly' THEN 1 ELSE 0 END) as pending
    FROM orders o
    JOIN employees e ON o.waiter_id = e.id
    ${whereClause}
    GROUP BY o.waiter_id, o.anomaly_type
    ORDER BY e.name, COUNT(*) DESC
  `, params);
}

// ---- Monthly Report & Bonus ----
export async function getMonthlySummaries(
  period: string
): Promise<MonthlySummary[]> {
  const database = await getDb();
  const [year, month] = period.split('-');
  const startDate = `${year}-${month}-01`;
  const endDate = `${year}-${month}-31`;

  const rows = await database.getAllAsync<{
    waiter_id: number;
    waiter_name: string;
    drink_id: number;
    drink_name: string;
    qty: number;
    sales: number;
  }>(`
    SELECT
      o.waiter_id,
      e.name as waiter_name,
      o.drink_id,
      d.name as drink_name,
      SUM(o.quantity) as qty,
      SUM(o.total_amount) as sales
    FROM orders o
    JOIN employees e ON o.waiter_id = e.id
    JOIN drinks d ON o.drink_id = d.id
    WHERE date(o.created_at) BETWEEN ? AND ?
      AND o.status IN ('completed','settled')
    GROUP BY o.waiter_id, o.drink_id
    ORDER BY o.waiter_id, o.drink_id
  `, [startDate, endDate]);

  const drinks = await getAllDrinks();
  const drinkMap = new Map(drinks.map(d => [d.id, d]));

  const manualAdjs = await database.getAllAsync<ManualAdjustment>(
    'SELECT * FROM manual_adjustments WHERE period=?', [period]
  );

  const activeRule = await database.getFirstAsync<BonusRule>(
    'SELECT * FROM bonus_rules WHERE active=1 ORDER BY version DESC LIMIT 1'
  );
  const parsedRule: ParsedBonusRule = activeRule
    ? JSON.parse(activeRule.rule_json)
    : { perCupBonus: [], tiers: [], goalBonus: [] };

  const waiterMap = new Map<number, MonthlySummary>();

  for (const row of rows) {
    if (!waiterMap.has(row.waiter_id)) {
      waiterMap.set(row.waiter_id, {
        waiter_id: row.waiter_id,
        waiter_name: row.waiter_name,
        total_sales: 0,
        total_qty: 0,
        drink_counts: {},
        drink_sales: {},
        per_cup_bonus: 0,
        tier_bonus: 0,
        goal_bonus: 0,
        manual_bonus: 0,
        total_bonus: 0,
        bonus_details: [],
      });
    }
    const s = waiterMap.get(row.waiter_id)!;
    s.drink_counts[row.drink_id] = (s.drink_counts[row.drink_id] || 0) + row.qty;
    s.drink_sales[row.drink_id] = (s.drink_sales[row.drink_id] || 0) + row.sales;
    s.total_sales += row.sales;
    s.total_qty += row.qty;
  }

  for (const summary of waiterMap.values()) {
    const details: BonusLineItem[] = [];

    // Per-cup bonus from drink settings
    let perCupTotal = 0;
    for (const [drinkIdStr, qty] of Object.entries(summary.drink_counts)) {
      const drinkId = Number(drinkIdStr);
      const drink = drinkMap.get(drinkId);
      if (!drink) continue;
      const bonus = qty * drink.bonus_per_cup;
      perCupTotal += bonus;
      details.push({
        label: `${drink.name} 每杯獎金`,
        calculation: `${qty}杯 × $${drink.bonus_per_cup}`,
        amount: bonus,
      });
    }
    summary.per_cup_bonus = perCupTotal;

    // Tier bonus
    const totalSales = summary.total_sales;
    let tierBonus = 0;
    for (const tier of parsedRule.tiers) {
      if (totalSales >= tier.minSales && (tier.maxSales === null || totalSales <= tier.maxSales)) {
        if (tier.percent > 0) {
          tierBonus = totalSales * (tier.percent / 100);
          details.push({
            label: `業績分紅 ${tier.percent}%`,
            calculation: `$${totalSales.toLocaleString()} × ${tier.percent}%`,
            amount: tierBonus,
          });
        }
        if (tier.fixedBonus > 0) {
          tierBonus += tier.fixedBonus;
          details.push({
            label: '固定業績獎金',
            calculation: `固定 $${tier.fixedBonus}`,
            amount: tier.fixedBonus,
          });
        }
        break;
      }
    }
    summary.tier_bonus = tierBonus;

    // Goal bonus
    let goalBonus = 0;
    for (const goal of parsedRule.goalBonus) {
      if (totalSales >= goal.targetSales) {
        goalBonus += goal.bonus;
        details.push({
          label: '達標獎金',
          calculation: `業績滿 $${goal.targetSales.toLocaleString()}`,
          amount: goal.bonus,
        });
      }
    }
    summary.goal_bonus = goalBonus;

    // Manual adjustments
    const manualAdj = manualAdjs
      .filter(a => a.employee_id === summary.waiter_id)
      .reduce((sum, a) => sum + a.amount, 0);
    if (manualAdj !== 0) {
      details.push({
        label: manualAdj > 0 ? '主管加給' : '主管扣款',
        calculation: `手動調整`,
        amount: manualAdj,
      });
    }
    summary.manual_bonus = manualAdj;

    summary.bonus_details = details;
    summary.total_bonus = Math.max(0, perCupTotal + tierBonus + goalBonus + manualAdj);
  }

  return Array.from(waiterMap.values()).sort((a, b) => b.total_sales - a.total_sales);
}

// ---- Bonus Rules ----
export async function getBonusRules(): Promise<BonusRule[]> {
  const database = await getDb();
  return database.getAllAsync<BonusRule>(
    'SELECT * FROM bonus_rules ORDER BY version DESC'
  );
}

export async function getActiveBonusRule(): Promise<BonusRule | null> {
  const database = await getDb();
  return database.getFirstAsync<BonusRule>(
    'SELECT * FROM bonus_rules WHERE active=1 ORDER BY version DESC LIMIT 1'
  );
}

export async function saveBonusRule(
  rule: Omit<BonusRule, 'id' | 'created_at'>
): Promise<number> {
  const database = await getDb();
  await database.runAsync('UPDATE bonus_rules SET active=0');
  const result = await database.runAsync(
    `INSERT INTO bonus_rules (name, description, start_date, end_date, rule_json, active, version, created_by)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    [rule.name, rule.description, rule.start_date, rule.end_date ?? null,
      rule.rule_json, rule.version, rule.created_by]
  );
  return result.lastInsertRowId;
}

// ---- Manual Adjustments ----
export async function addManualAdjustment(
  employeeId: number, amount: number, reason: string,
  period: string, createdBy: number
): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'INSERT INTO manual_adjustments (employee_id, amount, reason, period, created_by) VALUES (?,?,?,?,?)',
    [employeeId, amount, reason, period, createdBy]
  );
}

export async function getManualAdjustments(period: string): Promise<ManualAdjustment[]> {
  const database = await getDb();
  return database.getAllAsync<ManualAdjustment>(`
    SELECT ma.*, e.name as employee_name
    FROM manual_adjustments ma
    JOIN employees e ON ma.employee_id = e.id
    WHERE ma.period = ?
    ORDER BY ma.created_at DESC
  `, [period]);
}

// ---- Order Logs ----
async function logOrderAction(
  orderId: number, action: string, changedBy: number,
  oldData: object, newData: object, reason: string
): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'INSERT INTO order_logs (order_id, action, changed_by, old_data, new_data, reason) VALUES (?,?,?,?,?,?)',
    [orderId, action, changedBy, JSON.stringify(oldData), JSON.stringify(newData), reason]
  );
}

export async function getOrderLogs(orderId: number): Promise<OrderLog[]> {
  const database = await getDb();
  return database.getAllAsync<OrderLog>(`
    SELECT ol.*, e.name as changed_by_name
    FROM order_logs ol
    LEFT JOIN employees e ON ol.changed_by = e.id
    WHERE ol.order_id = ?
    ORDER BY ol.created_at DESC
  `, [orderId]);
}

// ---- Shifts ----
export async function getShiftsForDate(date: string): Promise<Shift[]> {
  const database = await getDb();
  return database.getAllAsync<Shift>(`
    SELECT s.*, e.name as employee_name, c.name as created_by_name
    FROM shifts s
    JOIN employees e ON s.employee_id = e.id
    LEFT JOIN employees c ON s.created_by = c.id
    WHERE s.date = ?
    ORDER BY e.name
  `, [date]);
}

export async function getShiftsForEmployee(employeeId: number, month: string): Promise<Shift[]> {
  const database = await getDb();
  return database.getAllAsync<Shift>(`
    SELECT s.*, e.name as employee_name
    FROM shifts s
    JOIN employees e ON s.employee_id = e.id
    WHERE s.employee_id = ? AND s.date LIKE ?
    ORDER BY s.date
  `, [employeeId, `${month}%`]);
}

export async function createShift(
  employeeId: number, date: string, shiftType: ShiftType,
  checkIn: string | null, checkOut: string | null, notes: string, createdBy: number
): Promise<number> {
  const database = await getDb();
  const result = await database.runAsync(
    `INSERT OR REPLACE INTO shifts (employee_id, date, shift_type, check_in, check_out, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [employeeId, date, shiftType, checkIn, checkOut, notes, createdBy]
  );
  return result.lastInsertRowId;
}

export async function updateShift(
  id: number, shiftType: ShiftType, checkIn: string | null, checkOut: string | null, notes: string
): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'UPDATE shifts SET shift_type=?, check_in=?, check_out=?, notes=? WHERE id=?',
    [shiftType, checkIn, checkOut, notes, id]
  );
}

export async function deleteShift(id: number): Promise<void> {
  const database = await getDb();
  await database.runAsync('DELETE FROM shifts WHERE id=?', [id]);
}

export async function getShiftsForMonth(month: string): Promise<Shift[]> {
  const database = await getDb();
  return database.getAllAsync<Shift>(`
    SELECT s.*, e.name as employee_name, c.name as created_by_name
    FROM shifts s
    JOIN employees e ON s.employee_id = e.id
    LEFT JOIN employees c ON s.created_by = c.id
    WHERE s.date LIKE ?
    ORDER BY s.date, e.name
  `, [`${month}%`]);
}

export async function confirmShift(id: number): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    `UPDATE shifts SET status='confirmed', confirmed_at=datetime('now','localtime') WHERE id=?`,
    [id]
  );
}

export async function waiterBlockDay(employeeId: number, date: string, reason: string): Promise<void> {
  const database = await getDb();
  const existing = await database.getFirstAsync<{ id: number }>(
    'SELECT id FROM shifts WHERE employee_id=? AND date=?', [employeeId, date]
  );
  if (existing) {
    await database.runAsync(
      `UPDATE shifts SET status='blocked', waiter_note=? WHERE id=?`, [reason, existing.id]
    );
  } else {
    await database.runAsync(
      `INSERT INTO shifts (employee_id, date, shift_type, notes, created_by, status, waiter_note)
       VALUES (?, ?, 'full', '', ?, 'blocked', ?)`,
      [employeeId, date, employeeId, reason]
    );
  }
}

export async function markShiftAbsent(id: number, reason: string): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    `UPDATE shifts SET status='absent', absence_reason=? WHERE id=?`, [reason, id]
  );
}

export async function resetShiftStatus(id: number): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    `UPDATE shifts SET status='scheduled', absence_reason=NULL, waiter_note=NULL, confirmed_at=NULL WHERE id=?`,
    [id]
  );
}
