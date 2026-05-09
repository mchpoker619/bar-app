import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, RefreshControl, Modal,
} from 'react-native';
import { format } from 'date-fns';
import { useStore } from '../../src/store/useStore';
import {
  getPendingOrders, assignBartender, updateOrderStatus, flagAnomaly,
  getAllTodayOrders,
} from '../../src/services/database';
import Header from '../../src/components/Header';
import OrderCard from '../../src/components/OrderCard';
import { playNewOrderSound } from '../../src/services/soundService';
import { COLORS, STATUS_COLORS } from '../../src/utils/colors';
import type { Order } from '../../src/types';

const ANOMALY_TYPES = [
  '品項錯誤',
  '數量不符',
  '客人取消',
  '重複下單',
  '無付款紀錄',
  '其他問題',
];

type TabKey = 'pending' | 'making' | 'waiting' | 'done';

export default function BartenderHome() {
  const { currentEmployee, refreshTrigger, triggerRefresh } = useStore();
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [anomalyModal, setAnomalyModal] = useState<Order | null>(null);
  const [completeModal, setCompleteModal] = useState<Order | null>(null);
  const [tab, setTab] = useState<TabKey>('pending');
  const [stats, setStats] = useState({
    made: 0, madeCups: 0, delivered: 0, deliveredCups: 0, waiting: 0,
  });
  const autoRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevPendingCountRef = useRef<number>(-1);
  const today = format(new Date(), 'yyyy-MM-dd');

  const load = useCallback(async () => {
    const [pending, todayAll] = await Promise.all([
      getPendingOrders(),
      getAllTodayOrders(today),
    ]);

    // All orders: pending/making from global + today's ready/completed for bartender
    const bartenderId = currentEmployee?.id;
    const myTodayOrders = todayAll.filter(
      o => o.bartender_id === bartenderId || o.status === 'pending'
    );

    // Merge: pending (no bartender yet) + my today orders
    const merged = new Map<number, Order>();
    pending.forEach(o => merged.set(o.id, o));
    myTodayOrders.forEach(o => merged.set(o.id, o));
    setAllOrders(Array.from(merged.values()));

    // Stats for today (this bartender)
    const myMade = todayAll.filter(
      o => o.bartender_id === bartenderId && ['ready','completed','settled'].includes(o.status)
    );
    const myDelivered = todayAll.filter(
      o => o.bartender_id === bartenderId && ['completed','settled'].includes(o.status)
    );
    const myWaiting = todayAll.filter(
      o => o.bartender_id === bartenderId && o.status === 'ready'
    );
    setStats({
      made: myMade.length,
      madeCups: myMade.reduce((s, o) => s + o.quantity, 0),
      delivered: myDelivered.length,
      deliveredCups: myDelivered.reduce((s, o) => s + o.quantity, 0),
      waiting: myWaiting.length,
    });

    // Play sound when new pending orders arrive
    const newPendingCount = pending.length;
    if (prevPendingCountRef.current >= 0 && newPendingCount > prevPendingCountRef.current) {
      playNewOrderSound();
    }
    prevPendingCountRef.current = newPendingCount;
  }, [currentEmployee, today]);

  useEffect(() => {
    load();
    autoRef.current = setInterval(load, 8000);
    return () => { if (autoRef.current) clearInterval(autoRef.current); };
  }, [load, refreshTrigger]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  async function handleAccept(order: Order) {
    if (!currentEmployee) return;
    await assignBartender(order.id, currentEmployee.id);
    triggerRefresh();
    await load();
  }

  function handleComplete(order: Order) {
    setCompleteModal(order);
  }

  async function doComplete() {
    if (!completeModal || !currentEmployee) return;
    await updateOrderStatus(completeModal.id, 'ready', currentEmployee.id, '調酒師製作完成，等待服務生取酒');
    setCompleteModal(null);
    triggerRefresh();
    await load();
  }

  async function handleAnomaly(order: Order, type: string) {
    if (!currentEmployee) return;
    await flagAnomaly(order.id, type, currentEmployee.id, `調酒師標記異常: ${type}`);
    setAnomalyModal(null);
    triggerRefresh();
    await load();
  }

  const pending = allOrders.filter(o => o.status === 'pending');
  const making = allOrders.filter(o => o.status === 'making' && o.bartender_id === currentEmployee?.id);
  const waiting = allOrders.filter(o => o.status === 'ready' && o.bartender_id === currentEmployee?.id);
  const done = allOrders.filter(o =>
    ['completed','settled'].includes(o.status) &&
    o.bartender_id === currentEmployee?.id
  );

  const tabData: Record<TabKey, Order[]> = { pending, making, waiting, done };

  const TABS: { key: TabKey; label: string; color: string }[] = [
    { key: 'pending', label: `待接單 ${pending.length}`, color: STATUS_COLORS.pending },
    { key: 'making', label: `製作中 ${making.length}`, color: STATUS_COLORS.making },
    { key: 'waiting', label: `待取酒 ${waiting.length}`, color: '#9C27B0' },
    { key: 'done', label: `已完成 ${done.length}`, color: COLORS.success },
  ];

  function timeStr(ts: string | null): string {
    if (!ts) return '—';
    try { return format(new Date(ts), 'HH:mm'); } catch { return ts; }
  }

  return (
    <View style={styles.container}>
      <Header title="吧台" subtitle={currentEmployee?.name} />

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {/* 今日統計 */}
        <View style={styles.statsSection}>
          <Text style={styles.statsTitle}>今日製作紀錄 · {today}</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: '#2196F3' }]}>{stats.made}</Text>
              <Text style={styles.statSub}>{stats.madeCups} 杯</Text>
              <Text style={styles.statLabel}>已製作單數</Text>
            </View>
            <View style={[styles.statBox, waiting.length > 0 && { borderColor: '#9C27B0' }]}>
              <Text style={[styles.statNum, { color: '#9C27B0' }]}>{stats.waiting}</Text>
              <Text style={styles.statSub}>等待中</Text>
              <Text style={styles.statLabel}>待取酒</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: COLORS.success }]}>{stats.delivered}</Text>
              <Text style={styles.statSub}>{stats.deliveredCups} 杯</Text>
              <Text style={styles.statLabel}>已送達</Text>
            </View>
          </View>
        </View>

        {/* 待取酒提示 */}
        {stats.waiting > 0 && (
          <View style={styles.waitingAlert}>
            <Text style={styles.waitingAlertText}>
              🕐 有 {stats.waiting} 筆訂單已完成，等待服務生取酒中...
            </Text>
          </View>
        )}

        {/* Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll}>
          {TABS.map(t => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, tab === t.key && { borderColor: t.color, backgroundColor: t.color + '22' }]}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabText, tab === t.key && { color: t.color, fontWeight: 'bold' }]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Order List */}
        {tabData[tab].length === 0 ? (
          <Text style={styles.empty}>
            {tab === 'pending' ? '目前沒有待接訂單'
              : tab === 'making' ? '目前沒有製作中訂單'
              : tab === 'waiting' ? '沒有等待取酒的訂單'
              : '今日尚無已完成訂單'}
          </Text>
        ) : (
          tabData[tab].map(o => (
            <View key={o.id} style={styles.orderWrapper}>
              {/* 時間軸 */}
              <View style={styles.timeline}>
                <View style={styles.timeRow}>
                  <Text style={styles.timeLabel}>建立</Text>
                  <Text style={styles.timeVal}>{timeStr(o.created_at)}</Text>
                </View>
                {o.made_at && (
                  <View style={styles.timeRow}>
                    <Text style={styles.timeLabel}>製作</Text>
                    <Text style={[styles.timeVal, { color: '#2196F3' }]}>{timeStr(o.made_at)}</Text>
                  </View>
                )}
                {o.picked_at && (
                  <View style={styles.timeRow}>
                    <Text style={styles.timeLabel}>送達</Text>
                    <Text style={[styles.timeVal, { color: COLORS.success }]}>{timeStr(o.picked_at)}</Text>
                  </View>
                )}
              </View>

              <View style={styles.orderCardWrapper}>
                <OrderCard
                  order={o}
                  actions={
                    <>
                      {o.status === 'pending' && (
                        <TouchableOpacity style={styles.acceptBtn} onPress={() => handleAccept(o)}>
                          <Text style={styles.actionText}>接單製作</Text>
                        </TouchableOpacity>
                      )}
                      {o.status === 'making' && (
                        <TouchableOpacity style={styles.doneBtnLarge} onPress={() => handleComplete(o)}>
                          <Text style={styles.doneBtnText}>✓ 製作完成</Text>
                        </TouchableOpacity>
                      )}
                      {o.status === 'ready' && (
                        <View style={styles.waitingBadge}>
                          <Text style={styles.waitingBadgeText}>等待服務生取酒...</Text>
                        </View>
                      )}
                      {['pending','making'].includes(o.status) && (
                        <TouchableOpacity
                          style={styles.anomalyBtn}
                          onPress={() => setAnomalyModal(o)}
                        >
                          <Text style={styles.actionText}>異常</Text>
                        </TouchableOpacity>
                      )}
                    </>
                  }
                />
              </View>
            </View>
          ))
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Complete Confirmation Modal */}
      <Modal visible={!!completeModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>確認製作完成？</Text>
            <Text style={styles.modalSub}>
              {completeModal?.table_no}桌 · {completeModal?.drink_name} × {completeModal?.quantity} 杯
            </Text>
            <Text style={[styles.modalSub, { marginBottom: 20 }]}>
              完成後將通知服務生取酒
            </Text>
            <TouchableOpacity style={styles.doneBtnLarge} onPress={doComplete}>
              <Text style={styles.doneBtnText}>✓ 確認製作完成</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.cancelBtn, { marginTop: 10 }]} onPress={() => setCompleteModal(null)}>
              <Text style={styles.cancelBtnText}>取消</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Anomaly Modal */}
      <Modal visible={!!anomalyModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>標記異常類型</Text>
            <Text style={styles.modalSub}>
              {anomalyModal?.table_no}桌 · {anomalyModal?.drink_name} × {anomalyModal?.quantity}
            </Text>
            {ANOMALY_TYPES.map(type => (
              <TouchableOpacity
                key={type}
                style={styles.anomalyOption}
                onPress={() => anomalyModal && handleAnomaly(anomalyModal, type)}
              >
                <Text style={styles.anomalyOptionText}>{type}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setAnomalyModal(null)}>
              <Text style={styles.cancelBtnText}>取消</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1, padding: 16 },

  statsSection: {
    backgroundColor: COLORS.card, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  statsTitle: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 10 },
  statsGrid: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1, backgroundColor: COLORS.bg, borderRadius: 10, padding: 10,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  statNum: { fontSize: 26, fontWeight: 'bold' },
  statSub: { color: COLORS.textSecondary, fontSize: 11 },
  statLabel: { color: COLORS.textMuted, fontSize: 10, marginTop: 2 },

  waitingAlert: {
    backgroundColor: '#2a0a2a', borderRadius: 10, padding: 10,
    borderWidth: 1, borderColor: '#9C27B0', marginBottom: 12,
  },
  waitingAlertText: { color: '#CE93D8', fontSize: 13 },

  tabScroll: { maxHeight: 48, marginBottom: 12 },
  tab: {
    borderRadius: 20, borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 14, paddingVertical: 8, marginRight: 8,
    backgroundColor: COLORS.card,
  },
  tabText: { color: COLORS.textSecondary, fontSize: 13 },

  empty: { color: COLORS.textMuted, textAlign: 'center', padding: 40 },

  orderWrapper: { flexDirection: 'row', marginBottom: 10 },
  timeline: {
    width: 52, paddingTop: 14, paddingRight: 6,
    alignItems: 'flex-end', gap: 2,
  },
  timeRow: { alignItems: 'flex-end' },
  timeLabel: { color: COLORS.textMuted, fontSize: 9 },
  timeVal: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  orderCardWrapper: { flex: 1 },

  acceptBtn: { backgroundColor: COLORS.primary, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  doneBtnLarge: {
    backgroundColor: COLORS.success, borderRadius: 12,
    paddingVertical: 16, alignItems: 'center', justifyContent: 'center',
    width: '100%', marginBottom: 8,
  },
  doneBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 18, letterSpacing: 1 },
  anomalyBtn: { backgroundColor: '#4a1010', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  actionText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  waitingBadge: {
    backgroundColor: '#2a0a2a', borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1, borderColor: '#9C27B0',
  },
  waitingBadgeText: { color: '#CE93D8', fontSize: 12 },

  modalOverlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'flex-end' },
  modalBox: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 20,
    borderTopRightRadius: 20, padding: 24,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: 'bold', marginBottom: 6 },
  modalSub: { color: COLORS.textMuted, marginBottom: 16 },
  anomalyOption: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    marginBottom: 8, borderWidth: 1, borderColor: COLORS.border,
  },
  anomalyOptionText: { color: COLORS.text, fontSize: 15 },
  cancelBtn: {
    backgroundColor: '#2a0000', borderRadius: 10, padding: 14,
    alignItems: 'center', marginTop: 4,
  },
  cancelBtnText: { color: COLORS.error, fontWeight: 'bold', fontSize: 15 },
});
