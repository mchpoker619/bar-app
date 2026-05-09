import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { format, addDays, subDays, addMonths, subMonths } from 'date-fns';
import { getAnomalyStats } from '../../src/services/database';
import Header from '../../src/components/Header';
import { COLORS } from '../../src/utils/colors';
import type { AnomalyStatRow } from '../../src/types';

type ViewMode = 'day' | 'month';

const STATUS_COLOR = {
  approved: COLORS.success,
  cancelled: '#9E9E9E',
  pending: '#F44336',
};

export default function AnomalyStatsScreen() {
  const [mode, setMode] = useState<ViewMode>('day');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [period, setPeriod] = useState(format(new Date(), 'yyyy-MM'));
  const [rows, setRows] = useState<AnomalyStatRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const data = await getAnomalyStats(
      mode === 'day' ? { date } : { period }
    );
    setRows(data);
  }, [mode, date, period]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Group rows by waiter
  const byWaiter = new Map<number, { name: string; rows: AnomalyStatRow[] }>();
  for (const r of rows) {
    if (!byWaiter.has(r.waiter_id)) {
      byWaiter.set(r.waiter_id, { name: r.waiter_name, rows: [] });
    }
    byWaiter.get(r.waiter_id)!.rows.push(r);
  }

  const totalAnomalies = rows.reduce((s, r) => s + r.total, 0);
  const totalPending = rows.reduce((s, r) => s + r.pending, 0);

  const displayLabel = mode === 'day' ? date : period;

  return (
    <View style={styles.container}>
      <Header title="異常統計" showBack />

      {/* Mode Toggle */}
      <View style={styles.modeRow}>
        <TouchableOpacity
          style={[styles.modeBtn, mode === 'day' && styles.modeBtnActive]}
          onPress={() => setMode('day')}
        >
          <Text style={[styles.modeBtnText, mode === 'day' && styles.modeBtnTextActive]}>按日</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeBtn, mode === 'month' && styles.modeBtnActive]}
          onPress={() => setMode('month')}
        >
          <Text style={[styles.modeBtnText, mode === 'month' && styles.modeBtnTextActive]}>按月</Text>
        </TouchableOpacity>
      </View>

      {/* Date / Month Navigator */}
      <View style={styles.navRow}>
        <TouchableOpacity style={styles.navBtn} onPress={() => {
          if (mode === 'day') setDate(d => format(subDays(new Date(d), 1), 'yyyy-MM-dd'));
          else setPeriod(p => format(subMonths(new Date(p + '-01'), 1), 'yyyy-MM'));
        }}>
          <Text style={styles.navBtnText}>◀</Text>
        </TouchableOpacity>
        <View style={styles.navMid}>
          <Text style={styles.navLabel}>{displayLabel}</Text>
          <Text style={styles.navSub}>共 {totalAnomalies} 筆異常</Text>
        </View>
        <TouchableOpacity style={styles.navBtn} onPress={() => {
          if (mode === 'day') setDate(d => format(addDays(new Date(d), 1), 'yyyy-MM-dd'));
          else setPeriod(p => format(addMonths(new Date(p + '-01'), 1), 'yyyy-MM'));
        }}>
          <Text style={styles.navBtnText}>▶</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {/* Summary Banner */}
        {totalAnomalies > 0 && (
          <View style={styles.banner}>
            <View style={styles.bannerItem}>
              <Text style={styles.bannerVal}>{totalAnomalies}</Text>
              <Text style={styles.bannerLabel}>總異常筆數</Text>
            </View>
            <View style={styles.bannerItem}>
              <Text style={[styles.bannerVal, { color: COLORS.success }]}>
                {rows.reduce((s, r) => s + r.approved, 0)}
              </Text>
              <Text style={styles.bannerLabel}>已核准計業績</Text>
            </View>
            <View style={styles.bannerItem}>
              <Text style={[styles.bannerVal, { color: '#9E9E9E' }]}>
                {rows.reduce((s, r) => s + r.cancelled, 0)}
              </Text>
              <Text style={styles.bannerLabel}>已取消</Text>
            </View>
            <View style={styles.bannerItem}>
              <Text style={[styles.bannerVal, { color: COLORS.error }]}>{totalPending}</Text>
              <Text style={styles.bannerLabel}>待處理</Text>
            </View>
          </View>
        )}

        {byWaiter.size === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>✓</Text>
            <Text style={styles.emptyText}>此期間無異常記錄</Text>
          </View>
        ) : (
          Array.from(byWaiter.entries()).map(([waiterId, { name, rows: wRows }]) => {
            const waiterTotal = wRows.reduce((s, r) => s + r.total, 0);
            const waiterPending = wRows.reduce((s, r) => s + r.pending, 0);
            return (
              <View key={waiterId} style={styles.waiterCard}>
                <View style={styles.waiterHeader}>
                  <Text style={styles.waiterName}>{name}</Text>
                  <View style={styles.waiterBadgeRow}>
                    <View style={[styles.countBadge, { backgroundColor: '#3a0000' }]}>
                      <Text style={[styles.countBadgeText, { color: COLORS.error }]}>
                        共 {waiterTotal} 筆
                      </Text>
                    </View>
                    {waiterPending > 0 && (
                      <View style={[styles.countBadge, { backgroundColor: '#3a1a00' }]}>
                        <Text style={[styles.countBadgeText, { color: '#FF9800' }]}>
                          ⚠ {waiterPending} 待處理
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {wRows.map(r => (
                  <View key={r.anomaly_type} style={styles.typeRow}>
                    <View style={styles.typeLeft}>
                      <Text style={styles.typeName}>{r.anomaly_type}</Text>
                      <Text style={styles.typeTotal}>共 {r.total} 次</Text>
                    </View>
                    <View style={styles.typeRight}>
                      {r.approved > 0 && (
                        <View style={[styles.statusChip, { backgroundColor: COLORS.success + '22' }]}>
                          <Text style={[styles.statusChipText, { color: COLORS.success }]}>
                            核准 {r.approved}
                          </Text>
                        </View>
                      )}
                      {r.cancelled > 0 && (
                        <View style={[styles.statusChip, { backgroundColor: '#33333355' }]}>
                          <Text style={[styles.statusChipText, { color: '#9E9E9E' }]}>
                            取消 {r.cancelled}
                          </Text>
                        </View>
                      )}
                      {r.pending > 0 && (
                        <View style={[styles.statusChip, { backgroundColor: COLORS.error + '22' }]}>
                          <Text style={[styles.statusChipText, { color: COLORS.error }]}>
                            待處理 {r.pending}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            );
          })
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1, padding: 16 },

  modeRow: {
    flexDirection: 'row', backgroundColor: COLORS.card,
    padding: 6, gap: 6,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
  },
  modeBtn: {
    flex: 1, borderRadius: 10, padding: 8, alignItems: 'center',
    backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border,
  },
  modeBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  modeBtnText: { color: COLORS.textSecondary, fontWeight: '600', fontSize: 13 },
  modeBtnTextActive: { color: '#fff' },

  navRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card,
    paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  navBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.border,
  },
  navBtnText: { color: COLORS.text, fontSize: 14 },
  navMid: { flex: 1, alignItems: 'center' },
  navLabel: { color: COLORS.text, fontSize: 17, fontWeight: 'bold' },
  navSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },

  banner: {
    flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 12,
    padding: 14, marginBottom: 16, borderWidth: 1, borderColor: COLORS.border,
  },
  bannerItem: { flex: 1, alignItems: 'center' },
  bannerVal: { color: COLORS.error, fontSize: 20, fontWeight: 'bold' },
  bannerLabel: { color: COLORS.textMuted, fontSize: 10, marginTop: 3, textAlign: 'center' },

  emptyBox: { alignItems: 'center', padding: 60 },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyText: { color: COLORS.success, fontSize: 15 },

  waiterCard: {
    backgroundColor: COLORS.card, borderRadius: 14, padding: 14,
    marginBottom: 12, borderWidth: 1, borderColor: COLORS.border,
  },
  waiterHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', marginBottom: 10,
  },
  waiterName: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  waiterBadgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' },
  countBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  countBadgeText: { fontSize: 12, fontWeight: '700' },

  typeRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 8, borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  typeLeft: { flex: 1 },
  typeName: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  typeTotal: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  typeRight: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' },
  statusChip: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  statusChipText: { fontSize: 12, fontWeight: '600' },
});
