import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, RefreshControl,
} from 'react-native';
import { useStore } from '../../src/store/useStore';
import {
  getAllTodayOrders, getDailySummary, settleDayOrders, isDaySettled,
} from '../../src/services/database';
import Header from '../../src/components/Header';
import OrderCard from '../../src/components/OrderCard';
import ExportEmailModal from '../../src/components/ExportEmailModal';
import { buildDailyWorkbook, saveWorkbook } from '../../src/services/excelExport';
import { COLORS } from '../../src/utils/colors';
import type { Order, DailySummary } from '../../src/types';
import { format } from 'date-fns';

export default function ReconcileScreen() {
  const { currentEmployee, triggerRefresh } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<DailySummary[]>([]);
  const [settled, setSettled] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [exportModal, setExportModal] = useState(false);
  const [settleConfirm, setSettleConfirm] = useState<'normal' | 'anomaly' | null>(null);
  const [tab, setTab] = useState<'summary' | 'orders'>('summary');
  const today = format(new Date(), 'yyyy-MM-dd');

  const load = useCallback(async () => {
    const [all, s, isSettled] = await Promise.all([
      getAllTodayOrders(today),
      getDailySummary(today),
      isDaySettled(today),
    ]);
    setOrders(all);
    setSummary(s);
    setSettled(isSettled);
  }, [today]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  async function handleExport() {
    const filename = `每日報表_${today}.xlsx`;
    const wb = buildDailyWorkbook(today, summary, orders);
    return saveWorkbook(wb, filename);
  }

  function buildDailyReportBody(): string {
    const total = summary.reduce((s, r) => s + r.total_sales, 0);
    const rows = summary.map(r =>
      `${r.waiter_name}: A${r.drink_a_qty}杯 B${r.drink_b_qty}杯 C${r.drink_c_qty}杯 業績$${r.total_sales}`
    ).join('\n');
    return `日期：${today}\n總業績：$${total.toLocaleString()}\n\n各服務生業績：\n${rows}\n\n詳見附件 Excel 報表。`;
  }

  function handleSettle() {
    if (!currentEmployee) return;
    const pendingAnomalies = orders.filter(o => o.status === 'anomaly').length;
    setSettleConfirm(pendingAnomalies > 0 ? 'anomaly' : 'normal');
  }

  async function doSettle() {
    if (!currentEmployee) return;
    setSettleConfirm(null);
    await settleDayOrders(today, currentEmployee.id);
    triggerRefresh();
    await load();
  }

  const completedOrders = orders.filter(o => ['completed','settled'].includes(o.status));
  const totalSales = summary.reduce((s, r) => s + r.total_sales, 0);

  return (
    <View style={styles.container}>
      <Header
        title="每日對帳"
        subtitle={today}
        showBack
        rightAction={
          <TouchableOpacity style={styles.exportBtn} onPress={() => setExportModal(true)}>
            <Text style={styles.exportBtnText}>📊 匯出</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {/* Summary Banner */}
        <View style={styles.banner}>
          <View style={styles.bannerItem}>
            <Text style={styles.bannerVal}>${totalSales.toLocaleString()}</Text>
            <Text style={styles.bannerLabel}>今日總業績</Text>
          </View>
          <View style={styles.bannerItem}>
            <Text style={styles.bannerVal}>{completedOrders.length}</Text>
            <Text style={styles.bannerLabel}>已完成訂單</Text>
          </View>
          <View style={styles.bannerItem}>
            <Text style={[styles.bannerVal, { color: orders.filter(o=>o.status==='anomaly').length>0 ? COLORS.error : COLORS.success }]}>
              {orders.filter(o=>o.status==='anomaly').length}
            </Text>
            <Text style={styles.bannerLabel}>待處理異常</Text>
          </View>
        </View>

        {/* Settle Button */}
        {!settled ? (
          <TouchableOpacity style={styles.settleBtn} onPress={handleSettle}>
            <Text style={styles.settleBtnText}>執行日結鎖定</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.settledBadge}>
            <Text style={styles.settledText}>今日已完成日結</Text>
          </View>
        )}

        {/* Tabs */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tab, tab === 'summary' && styles.tabActive]}
            onPress={() => setTab('summary')}
          >
            <Text style={[styles.tabText, tab === 'summary' && styles.tabTextActive]}>業績彙總</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, tab === 'orders' && styles.tabActive]}
            onPress={() => setTab('orders')}
          >
            <Text style={[styles.tabText, tab === 'orders' && styles.tabTextActive]}>
              所有訂單 ({orders.length})
            </Text>
          </TouchableOpacity>
        </View>

        {tab === 'summary' ? (
          <>
            {summary.length === 0 ? (
              <Text style={styles.empty}>今日尚無已完成訂單</Text>
            ) : (
              summary.map(row => (
                <View key={row.waiter_id} style={styles.waiterCard}>
                  <View style={styles.waiterHeader}>
                    <Text style={styles.waiterName}>{row.waiter_name}</Text>
                    <Text style={styles.waiterTotal}>${row.total_sales.toLocaleString()}</Text>
                  </View>
                  <View style={styles.drinkGrid}>
                    {[
                      { label: 'A款 (×$300)', qty: row.drink_a_qty, color: '#2196F3', sales: row.drink_a_qty * 300 },
                      { label: 'B款 (×$400)', qty: row.drink_b_qty, color: '#FF9800', sales: row.drink_b_qty * 400 },
                      { label: 'C款 (×$500)', qty: row.drink_c_qty, color: '#F44336', sales: row.drink_c_qty * 500 },
                    ].map(d => (
                      <View key={d.label} style={styles.drinkRow}>
                        <View style={[styles.drinkDot, { backgroundColor: d.color }]} />
                        <Text style={styles.drinkLabel}>{d.label}</Text>
                        <Text style={styles.drinkQty}>{d.qty} 杯</Text>
                        <Text style={styles.drinkSales}>${d.sales.toLocaleString()}</Text>
                      </View>
                    ))}
                  </View>
                  {row.anomaly_count > 0 && (
                    <Text style={styles.anomalyWarn}>⚠ {row.anomaly_count} 筆異常</Text>
                  )}
                </View>
              ))
            )}
          </>
        ) : (
          orders.map(o => <OrderCard key={o.id} order={o} />)
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <ExportEmailModal
        visible={exportModal}
        onClose={() => setExportModal(false)}
        onExcelDownload={handleExport}
        reportTitle={`每日業績報表 ${today}`}
        reportBody={buildDailyReportBody()}
      />

      {/* Settle Confirmation Modal */}
      <Modal visible={!!settleConfirm} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={styles.confirmBox}>
            {settleConfirm === 'anomaly' ? (
              <>
                <Text style={styles.confirmIcon}>⚠️</Text>
                <Text style={styles.confirmTitle}>尚有異常單未處理</Text>
                <Text style={styles.confirmMsg}>
                  還有 {orders.filter(o => o.status === 'anomaly').length} 筆異常單未處理，確定仍要執行日結？
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.confirmIcon}>🔒</Text>
                <Text style={styles.confirmTitle}>確認日結</Text>
                <Text style={styles.confirmMsg}>日結後今日已完成訂單將被鎖定，確定嗎？</Text>
              </>
            )}
            <View style={styles.confirmBtns}>
              <TouchableOpacity style={styles.confirmCancel} onPress={() => setSettleConfirm(null)}>
                <Text style={styles.confirmCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmOk, settleConfirm === 'anomaly' && { backgroundColor: COLORS.error }]}
                onPress={doSettle}
              >
                <Text style={styles.confirmOkText}>{settleConfirm === 'anomaly' ? '仍然日結' : '確認日結'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1, padding: 16 },
  exportBtn: {
    backgroundColor: '#1a3a1a', borderRadius: 16,
    paddingHorizontal: 12, paddingVertical: 5,
    borderWidth: 1, borderColor: COLORS.success,
  },
  exportBtnText: { color: COLORS.success, fontWeight: 'bold', fontSize: 12 },
  banner: {
    flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 12,
    padding: 14, marginBottom: 16, borderWidth: 1, borderColor: COLORS.border,
  },
  bannerItem: { flex: 1, alignItems: 'center' },
  bannerVal: { color: COLORS.success, fontSize: 20, fontWeight: 'bold' },
  bannerLabel: { color: COLORS.textMuted, fontSize: 11, marginTop: 4 },
  settleBtn: {
    backgroundColor: COLORS.primary, borderRadius: 12, padding: 16,
    alignItems: 'center', marginBottom: 16,
  },
  settleBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  settledBadge: {
    backgroundColor: '#0a2a0a', borderRadius: 12, padding: 16,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.success, marginBottom: 16,
  },
  settledText: { color: COLORS.success, fontSize: 15, fontWeight: 'bold' },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tab: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 10,
    padding: 12, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  tabActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { color: COLORS.textSecondary, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  empty: { color: COLORS.textMuted, textAlign: 'center', padding: 30 },
  waiterCard: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
  },
  waiterHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  waiterName: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  waiterTotal: { color: COLORS.success, fontSize: 18, fontWeight: 'bold' },
  drinkGrid: { gap: 6 },
  drinkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  drinkDot: { width: 8, height: 8, borderRadius: 4 },
  drinkLabel: { color: COLORS.textSecondary, fontSize: 13, flex: 1 },
  drinkQty: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  drinkSales: { color: COLORS.success, fontSize: 13, fontWeight: '600', minWidth: 70, textAlign: 'right' },
  anomalyWarn: { color: COLORS.error, fontSize: 12, marginTop: 8 },
  overlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'center', alignItems: 'center' },
  confirmBox: {
    backgroundColor: COLORS.surface, borderRadius: 16, padding: 24,
    width: '85%', alignItems: 'center',
  },
  confirmIcon: { fontSize: 40, marginBottom: 12 },
  confirmTitle: { color: COLORS.text, fontSize: 18, fontWeight: 'bold', marginBottom: 8, textAlign: 'center' },
  confirmMsg: { color: COLORS.textMuted, fontSize: 14, textAlign: 'center', marginBottom: 20, lineHeight: 20 },
  confirmBtns: { flexDirection: 'row', gap: 10, width: '100%' },
  confirmCancel: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  confirmCancelText: { color: COLORS.textSecondary, fontWeight: 'bold' },
  confirmOk: {
    flex: 2, backgroundColor: COLORS.primary, borderRadius: 10, padding: 14, alignItems: 'center',
  },
  confirmOkText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});
