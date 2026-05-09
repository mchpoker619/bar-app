import * as XLSX from 'xlsx';
import { Platform } from 'react-native';
import { format } from 'date-fns';
import type { MonthlySummary, DailySummary, Order } from '../types';

// ---- 產生工作簿 (Workbook) ----

export function buildDailyWorkbook(
  date: string,
  summary: DailySummary[],
  orders: Order[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // Sheet 1: 業績彙總
  const summaryRows = [
    ['日期', date],
    [],
    ['服務生', 'A款杯數', 'B款杯數', 'C款杯數', '總杯數', '總業績 ($)', '異常數'],
    ...summary.map(r => [
      r.waiter_name,
      r.drink_a_qty,
      r.drink_b_qty,
      r.drink_c_qty,
      r.total_qty,
      r.total_sales,
      r.anomaly_count,
    ]),
    [],
    [
      '合計', '',
      summary.reduce((s, r) => s + r.drink_a_qty, 0),
      summary.reduce((s, r) => s + r.drink_b_qty, 0),
      summary.reduce((s, r) => s + r.drink_c_qty, 0),
      summary.reduce((s, r) => s + r.total_qty, 0),
      summary.reduce((s, r) => s + r.total_sales, 0),
    ],
  ];
  const ws1 = XLSX.utils.aoa_to_sheet(summaryRows);
  ws1['!cols'] = [{ wch: 16 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 12 }, { wch: 8 }];
  XLSX.utils.book_append_sheet(wb, ws1, '業績彙總');

  // Sheet 2: 訂單明細
  const orderRows = [
    ['建立時間', '桌號', '帳單號', '服務生', '調酒師', '酒款', '數量', '單價', '金額', '狀態', '備註'],
    ...orders.map(o => [
      o.created_at,
      o.table_no,
      o.bill_no,
      o.waiter_name ?? '',
      o.bartender_name ?? '',
      o.drink_name ?? '',
      o.quantity,
      o.unit_price,
      o.total_amount,
      statusLabel(o.status),
      o.notes,
    ]),
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(orderRows);
  ws2['!cols'] = [
    { wch: 20 }, { wch: 8 }, { wch: 10 }, { wch: 14 }, { wch: 14 },
    { wch: 12 }, { wch: 6 }, { wch: 8 }, { wch: 10 }, { wch: 10 }, { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, '訂單明細');

  return wb;
}

export function buildMonthlyWorkbook(
  period: string,
  summaries: MonthlySummary[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // Sheet 1: 月度業績總表
  const totalRow = ['合計',
    '', '', '',
    summaries.reduce((s, r) => s + r.total_qty, 0),
    summaries.reduce((s, r) => s + r.total_sales, 0),
    summaries.reduce((s, r) => s + r.per_cup_bonus, 0),
    summaries.reduce((s, r) => s + r.tier_bonus, 0),
    summaries.reduce((s, r) => s + r.goal_bonus, 0),
    summaries.reduce((s, r) => s + r.manual_bonus, 0),
    summaries.reduce((s, r) => s + r.total_bonus, 0),
  ];

  const summaryRows = [
    [`${period} 月度業績總表`],
    [`產製時間: ${format(new Date(), 'yyyy-MM-dd HH:mm')}`],
    [],
    ['服務生', '飲品銷售明細', '', '', '總杯數', '總業績', '每杯獎金', '業績分紅', '達標獎金', '手動調整', '總獎金'],
    ['', 'A款', 'B款', 'C款', '', '', '', '', '', '', ''],
    ...summaries.map(r => {
      const drinkCounts = r.drink_counts;
      return [
        r.waiter_name,
        drinkCounts[1] ?? 0,
        drinkCounts[2] ?? 0,
        drinkCounts[3] ?? 0,
        r.total_qty,
        r.total_sales,
        r.per_cup_bonus,
        r.tier_bonus,
        r.goal_bonus,
        r.manual_bonus,
        r.total_bonus,
      ];
    }),
    [],
    totalRow,
  ];

  const ws1 = XLSX.utils.aoa_to_sheet(summaryRows);
  ws1['!cols'] = [
    { wch: 16 }, { wch: 8 }, { wch: 8 }, { wch: 8 },
    { wch: 8 }, { wch: 12 }, { wch: 10 }, { wch: 10 },
    { wch: 10 }, { wch: 10 }, { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, '月度業績總表');

  // Sheet 2: 獎金明細（每人一個子表）
  const bonusDetailRows: (string | number)[][] = [
    [`${period} 獎金計算明細`],
    [],
  ];

  for (const s of summaries) {
    bonusDetailRows.push([`── ${s.waiter_name} ──`]);
    bonusDetailRows.push(['項目', '計算說明', '金額']);
    for (const d of s.bonus_details) {
      bonusDetailRows.push([d.label, d.calculation, d.amount]);
    }
    bonusDetailRows.push(['', '總獎金', s.total_bonus]);
    bonusDetailRows.push([]);
  }

  const ws2 = XLSX.utils.aoa_to_sheet(bonusDetailRows);
  ws2['!cols'] = [{ wch: 20 }, { wch: 30 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws2, '獎金明細');

  return wb;
}

// ---- 下載 / 儲存 ----

export async function saveWorkbook(
  wb: XLSX.WorkBook,
  filename: string
): Promise<{ base64: string; filename: string }> {
  const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });

  if (Platform.OS === 'web') {
    // 瀏覽器直接下載
    const bin = XLSX.write(wb, { type: 'binary', bookType: 'xlsx' });
    const buf = new ArrayBuffer(bin.length);
    const view = new Uint8Array(buf);
    for (let i = 0; i < bin.length; i++) {
      view[i] = bin.charCodeAt(i) & 0xff;
    }
    const blob = new Blob([buf], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } else {
    // Native: 寫入 DocumentDirectory 後用系統 Share
    const FileSystem = await import('expo-file-system');
    const Sharing = await import('expo-sharing');
    const path = `${FileSystem.documentDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(path, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(path, {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: `匯出 ${filename}`,
      });
    }
  }

  return { base64, filename };
}

function statusLabel(s: string): string {
  const map: Record<string, string> = {
    pending: '待製作', making: '製作中', ready: '待取酒',
    completed: '已完成', anomaly: '異常', cancelled: '已取消', settled: '已結算',
  };
  return map[s] ?? s;
}
