import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store/useStore';
import {
  getDailySummary, getAnomalyOrders, getAllTodayOrders, isDaySettled,
} from '../../src/services/database';
import Header from '../../src/components/Header';
import { COLORS } from '../../src/utils/colors';
import type { DailySummary, Order } from '../../src/types';
import { format } from 'date-fns';

export default function ManagerHome() {
  const router = useRouter();
  const { currentEmployee, refreshTrigger } = useStore();
  const [summary, setSummary] = useState<DailySummary[]>([]);
  const [anomalies, setAnomalies] = useState<Order[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [settled, setSettled] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const today = format(new Date(), 'yyyy-MM-dd');

  const load = useCallback(async () => {
    const [s, a, all, isSettled] = await Promise.all([
      getDailySummary(today),
      getAnomalyOrders(),
      getAllTodayOrders(today),
      isDaySettled(today),
    ]);
    setSummary(s);
    setAnomalies(a);
    setTotalOrders(all.length);
    setSettled(isSettled);
  }, [today]);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const totalSales = summary.reduce((s, r) => s + r.total_sales, 0);
  const totalQty = summary.reduce((s, r) => s + r.total_qty, 0);

  return (
    <View style={styles.container}>
      <Header title="主管管理中心" subtitle={today} />
      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {/* Day Stats */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statVal}>${totalSales.toLocaleString()}</Text>
            <Text style={styles.statLabel}>今日 Staff Drink</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statVal}>{totalQty}</Text>
            <Text style={styles.statLabel}>總杯數</Text>
          </View>
          <View style={[styles.statCard, anomalies.length > 0 && { borderColor: COLORS.error }]}>
            <Text style={[styles.statVal, anomalies.length > 0 && { color: COLORS.error }]}>
              {anomalies.length}
            </Text>
            <Text style={styles.statLabel}>異常單</Text>
          </View>
          <View style={[styles.statCard, { borderColor: settled ? COLORS.success : COLORS.warning }]}>
            <Text style={[styles.statVal, { color: settled ? COLORS.success : COLORS.warning }]}>
              {settled ? '已日結' : '未日結'}
            </Text>
            <Text style={styles.statLabel}>結算狀態</Text>
          </View>
        </View>

        {/* Anomaly Alert */}
        {anomalies.length > 0 && (
          <TouchableOpacity
            style={styles.alertBox}
            onPress={() => router.push('/manager/anomalies')}
          >
            <Text style={styles.alertText}>⚠ 有 {anomalies.length} 筆異常單需要處理</Text>
            <Text style={styles.alertArrow}>→</Text>
          </TouchableOpacity>
        )}

        {/* Quick Actions */}
        <View style={styles.actionGrid}>
          <TouchableOpacity style={styles.actionBtn} onPress={() => router.push('/manager/reconcile')}>
            <Text style={styles.actionIcon}>📊</Text>
            <Text style={styles.actionLabel}>每日對帳</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => router.push('/manager/anomalies')}>
            <Text style={styles.actionIcon}>⚠️</Text>
            <Text style={styles.actionLabel}>異常審核</Text>
          </TouchableOpacity>
        </View>

        {/* Per-Waiter Summary */}
        <Text style={styles.sectionTitle}>各服務生今日業績</Text>
        {summary.length === 0 ? (
          <Text style={styles.empty}>今日尚無已完成訂單</Text>
        ) : (
          summary.map(row => (
            <View key={row.waiter_id} style={styles.waiterCard}>
              <View style={styles.waiterTop}>
                <Text style={styles.waiterName}>{row.waiter_name}</Text>
                <Text style={styles.waiterSales}>${row.total_sales.toLocaleString()}</Text>
              </View>
              <View style={styles.drinkRow}>
                <View style={styles.drinkCell}>
                  <Text style={[styles.drinkNum, { color: '#2196F3' }]}>{row.drink_a_qty}</Text>
                  <Text style={styles.drinkLabel}>A款</Text>
                </View>
                <View style={styles.drinkCell}>
                  <Text style={[styles.drinkNum, { color: '#FF9800' }]}>{row.drink_b_qty}</Text>
                  <Text style={styles.drinkLabel}>B款</Text>
                </View>
                <View style={styles.drinkCell}>
                  <Text style={[styles.drinkNum, { color: '#F44336' }]}>{row.drink_c_qty}</Text>
                  <Text style={styles.drinkLabel}>C款</Text>
                </View>
                <View style={styles.drinkCell}>
                  <Text style={styles.drinkNum}>{row.total_qty}</Text>
                  <Text style={styles.drinkLabel}>總計</Text>
                </View>
                {row.anomaly_count > 0 && (
                  <View style={styles.drinkCell}>
                    <Text style={[styles.drinkNum, { color: COLORS.error }]}>{row.anomaly_count}</Text>
                    <Text style={styles.drinkLabel}>異常</Text>
                  </View>
                )}
              </View>
            </View>
          ))
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1, padding: 16 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  statCard: {
    flex: 1, minWidth: '45%', backgroundColor: COLORS.card,
    borderRadius: 12, padding: 14, alignItems: 'center',
    borderWidth: 1, borderColor: COLORS.border,
  },
  statVal: { color: COLORS.text, fontSize: 20, fontWeight: 'bold' },
  statLabel: { color: COLORS.textMuted, fontSize: 11, marginTop: 4 },
  alertBox: {
    backgroundColor: '#3a0000', borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: COLORS.error,
    flexDirection: 'row', alignItems: 'center', marginBottom: 16,
  },
  alertText: { color: COLORS.error, flex: 1, fontWeight: 'bold' },
  alertArrow: { color: COLORS.error, fontSize: 18 },
  actionGrid: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  actionBtn: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 14, padding: 18,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  actionIcon: { fontSize: 28, marginBottom: 6 },
  actionLabel: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  sectionTitle: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600', marginBottom: 10 },
  empty: { color: COLORS.textMuted, textAlign: 'center', padding: 20 },
  waiterCard: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
  },
  waiterTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  waiterName: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  waiterSales: { color: COLORS.success, fontSize: 18, fontWeight: 'bold' },
  drinkRow: { flexDirection: 'row', gap: 8 },
  drinkCell: { flex: 1, alignItems: 'center' },
  drinkNum: { color: COLORS.text, fontSize: 20, fontWeight: 'bold' },
  drinkLabel: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
});
