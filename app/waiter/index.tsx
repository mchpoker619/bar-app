import { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, RefreshControl, Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store/useStore';
import {
  getOrdersForWaiter, getReadyOrders, getDrinks, updateOrderStatus,
} from '../../src/services/database';
import Header from '../../src/components/Header';
import OrderCard from '../../src/components/OrderCard';
import { playReadySound } from '../../src/services/soundService';
import { COLORS } from '../../src/utils/colors';
import type { Order } from '../../src/types';
import { format } from 'date-fns';

export default function WaiterHome() {
  const router = useRouter();
  const { currentEmployee, refreshTrigger, triggerRefresh } = useStore();
  const setDrinks = useStore((s) => s.setDrinks);
  const [todayOrders, setTodayOrders] = useState<Order[]>([]);
  const [readyOrders, setReadyOrders] = useState<Order[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [pickupModal, setPickupModal] = useState<Order | null>(null);
  const [successModal, setSuccessModal] = useState<Order | null>(null);
  const autoRefreshRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevReadyCountRef = useRef<number>(-1);

  const today = format(new Date(), 'yyyy-MM-dd');

  const load = useCallback(async () => {
    if (!currentEmployee) return;
    const [orders, ready, drinks] = await Promise.all([
      getOrdersForWaiter(currentEmployee.id),
      getReadyOrders(currentEmployee.id),
      getDrinks(),
    ]);
    setTodayOrders(orders);
    setReadyOrders(ready);
    setDrinks(drinks);
    // Play sound when new ready orders appear
    if (prevReadyCountRef.current >= 0 && ready.length > prevReadyCountRef.current) {
      playReadySound();
    }
    prevReadyCountRef.current = ready.length;
  }, [currentEmployee]);

  // 每 8 秒自動刷新，讓服務生即時看到調酒師完成的訂單
  useEffect(() => {
    load();
    autoRefreshRef.current = setInterval(load, 8000);
    return () => {
      if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
    };
  }, [load, refreshTrigger]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  function handleConfirmPickup(order: Order) {
    setPickupModal(order);
  }

  async function doPickup() {
    if (!pickupModal || !currentEmployee) return;
    const order = pickupModal;
    setPickupModal(null);
    await updateOrderStatus(order.id, 'completed', currentEmployee.id, '服務生確認取酒送達');
    triggerRefresh();
    await load();
    setSuccessModal(order);
  }

  const completed = todayOrders.filter(o => ['completed', 'settled'].includes(o.status));
  const totalSales = completed.reduce((s, o) => s + o.total_amount, 0);
  const totalQty = completed.reduce((s, o) => s + o.quantity, 0);
  const pendingQty = todayOrders.filter(o => ['pending', 'making'].includes(o.status)).length;

  return (
    <View style={styles.container}>
      <Header title="服務生" subtitle={currentEmployee?.name} />

      <ScrollView
        style={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
        }
      >
        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>${totalSales.toLocaleString()}</Text>
            <Text style={styles.statLabel}>今日業績</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{totalQty}</Text>
            <Text style={styles.statLabel}>已送達杯數</Text>
          </View>
          <View style={[styles.statCard, pendingQty > 0 && { borderColor: '#FF9800' }]}>
            <Text style={[styles.statValue, { color: '#FF9800' }]}>{pendingQty}</Text>
            <Text style={styles.statLabel}>製作中</Text>
          </View>
          <View style={[styles.statCard, readyOrders.length > 0 && { borderColor: COLORS.success }]}>
            <Text style={[styles.statValue, { color: COLORS.success }]}>{readyOrders.length}</Text>
            <Text style={styles.statLabel}>待取酒</Text>
          </View>
        </View>

        {/* ===== 待取酒 — 最優先顯示，直接確認按鈕 ===== */}
        {readyOrders.length > 0 && (
          <View style={styles.readySection}>
            <View style={styles.readyHeader}>
              <Text style={styles.readyIcon}>🍹</Text>
              <Text style={styles.readyTitle}>
                酒已製作完成！請取酒送達客人 ({readyOrders.length} 筆)
              </Text>
            </View>

            {readyOrders.map(o => (
              <View key={o.id} style={styles.readyCard}>
                <View style={styles.readyInfo}>
                  <View style={styles.readyTopRow}>
                    <Text style={styles.readyTable}>{o.table_no} 桌</Text>
                    <View style={[
                      styles.drinkBadge,
                      { backgroundColor: (o as any).drink_color || COLORS.primary },
                    ]}>
                      <Text style={styles.drinkBadgeText}>{o.drink_name}</Text>
                    </View>
                    <Text style={styles.readyQty}>× {o.quantity} 杯</Text>
                  </View>
                  <Text style={styles.readyMeta}>
                    調酒師：{o.bartender_name ?? '未知'} ·
                    ${o.total_amount.toLocaleString()}
                  </Text>
                  {o.notes ? (
                    <Text style={styles.readyNotes}>備註：{o.notes}</Text>
                  ) : null}
                </View>

                <TouchableOpacity
                  style={styles.confirmBtn}
                  onPress={() => handleConfirmPickup(o)}
                >
                  <Text style={styles.confirmBtnIcon}>✓</Text>
                  <Text style={styles.confirmBtnText}>確認{'\n'}送達</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.mainBtn}
            onPress={() => router.push('/waiter/create')}
          >
            <Text style={styles.mainBtnIcon}>+</Text>
            <Text style={styles.mainBtnText}>新增請酒單</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondBtn}
            onPress={() => router.push('/waiter/orders')}
          >
            <Text style={styles.secondBtnText}>訂單記錄</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.scheduleBtn}
            onPress={() => router.push('/waiter/schedule')}
          >
            <Text style={styles.scheduleBtnText}>📅{'\n'}我的排班</Text>
          </TouchableOpacity>
        </View>

        {/* Today's Orders — 只顯示非 ready（ready 已在上方） */}
        <Text style={styles.sectionTitle}>今日其他訂單</Text>
        {todayOrders.filter(o => o.status !== 'ready').length === 0 ? (
          <Text style={styles.empty}>今日尚無其他訂單</Text>
        ) : (
          todayOrders
            .filter(o => o.status !== 'ready')
            .map(o => <OrderCard key={o.id} order={o} />)
        )}
      </ScrollView>

      {/* 取酒確認 Modal */}
      <Modal visible={!!pickupModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>確認送達客人？</Text>
            <View style={styles.modalOrderInfo}>
              <Text style={styles.modalTable}>{pickupModal?.table_no} 桌</Text>
              <View style={[styles.modalDrinkBadge, { backgroundColor: (pickupModal as any)?.drink_color || COLORS.primary }]}>
                <Text style={styles.modalDrinkText}>{pickupModal?.drink_name}</Text>
              </View>
              <Text style={styles.modalQty}>× {pickupModal?.quantity} 杯</Text>
            </View>
            <Text style={styles.modalMeta}>
              金額：${pickupModal?.total_amount.toLocaleString()}
              調酒師：{pickupModal?.bartender_name ?? ''}
            </Text>
            <TouchableOpacity style={styles.pickupConfirmBtn} onPress={doPickup}>
              <Text style={styles.pickupConfirmText}>✓ 確認已送達客人</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setPickupModal(null)}>
              <Text style={styles.modalCancelText}>取消</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 送達成功 Modal */}
      <Modal visible={!!successModal} transparent animationType="fade">
        <View style={styles.successOverlay}>
          <View style={styles.successBox}>
            <Text style={styles.successIcon}>🎉</Text>
            <Text style={styles.successTitle}>已成功送達！</Text>
            <View style={styles.successOrderCard}>
              <View style={[styles.successDrinkBadge, { backgroundColor: (successModal as any)?.drink_color || COLORS.primary }]}>
                <Text style={styles.successDrinkText}>{successModal?.drink_name}</Text>
              </View>
              <Text style={styles.successDetail}>
                {successModal?.table_no} 桌　× {successModal?.quantity} 杯
              </Text>
              <Text style={styles.successAmount}>
                +${successModal?.total_amount.toLocaleString()}
              </Text>
              <Text style={styles.successSubtext}>已計入今日業績</Text>
            </View>
            <View style={styles.successStatsRow}>
              <View style={styles.successStatItem}>
                <Text style={styles.successStatVal}>${totalSales.toLocaleString()}</Text>
                <Text style={styles.successStatLabel}>今日總業績</Text>
              </View>
              <View style={styles.successStatItem}>
                <Text style={styles.successStatVal}>{totalQty}</Text>
                <Text style={styles.successStatLabel}>今日送達杯數</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.successCloseBtn} onPress={() => setSuccessModal(null)}>
              <Text style={styles.successCloseBtnText}>繼續服務</Text>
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

  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  statCard: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 12,
    padding: 10, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  statValue: { color: COLORS.success, fontSize: 18, fontWeight: 'bold' },
  statLabel: { color: COLORS.textMuted, fontSize: 10, marginTop: 2, textAlign: 'center' },

  // ===== 待取酒區塊 =====
  readySection: {
    backgroundColor: '#0a2a10',
    borderRadius: 14,
    padding: 14,
    borderWidth: 2,
    borderColor: COLORS.success,
    marginBottom: 16,
  },
  readyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  readyIcon: { fontSize: 24 },
  readyTitle: {
    color: COLORS.success,
    fontWeight: 'bold',
    fontSize: 15,
    flex: 1,
  },
  readyCard: {
    backgroundColor: '#112a18',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1a4a28',
  },
  readyInfo: { flex: 1 },
  readyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  readyTable: { color: COLORS.text, fontSize: 18, fontWeight: 'bold' },
  drinkBadge: {
    borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3,
  },
  drinkBadgeText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  readyQty: { color: COLORS.textSecondary, fontSize: 14 },
  readyMeta: { color: COLORS.textSecondary, fontSize: 12 },
  readyNotes: { color: COLORS.textMuted, fontSize: 11, marginTop: 3 },

  confirmBtn: {
    backgroundColor: COLORS.success,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    minWidth: 64,
  },
  confirmBtnIcon: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
  confirmBtnText: { color: '#fff', fontSize: 11, fontWeight: 'bold', textAlign: 'center' },

  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  mainBtn: {
    flex: 2, backgroundColor: COLORS.primary, borderRadius: 14,
    padding: 16, alignItems: 'center', flexDirection: 'row',
    justifyContent: 'center', gap: 8,
  },
  mainBtnIcon: { color: '#fff', fontSize: 24, fontWeight: 'bold' },
  mainBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  secondBtn: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 14, padding: 16,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.border,
  },
  secondBtnText: { color: COLORS.text, fontSize: 13 },
  scheduleBtn: {
    flex: 1, backgroundColor: '#0a1a2a', borderRadius: 14, padding: 12,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.primary + '66',
  },
  scheduleBtnText: { color: COLORS.primary, fontSize: 11, fontWeight: 'bold', textAlign: 'center' },
  sectionTitle: {
    color: COLORS.textSecondary, fontSize: 14,
    fontWeight: '600', marginBottom: 10,
  },
  empty: { color: COLORS.textMuted, textAlign: 'center', padding: 20 },

  // 取酒確認 Modal
  modalOverlay: { flex: 1, backgroundColor: '#000000bb', justifyContent: 'flex-end' },
  modalBox: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, padding: 24, paddingBottom: 36,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: 'bold', marginBottom: 14, textAlign: 'center' },
  modalOrderInfo: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', marginBottom: 8 },
  modalTable: { color: COLORS.text, fontSize: 22, fontWeight: 'bold' },
  modalDrinkBadge: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
  modalDrinkText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  modalQty: { color: COLORS.textSecondary, fontSize: 16 },
  modalMeta: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', marginBottom: 20 },
  pickupConfirmBtn: {
    backgroundColor: COLORS.success, borderRadius: 14, padding: 16,
    alignItems: 'center', marginBottom: 10,
  },
  pickupConfirmText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  modalCancelBtn: {
    backgroundColor: COLORS.card, borderRadius: 14, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  modalCancelText: { color: COLORS.textSecondary, fontSize: 15 },

  // 送達成功 Modal
  successOverlay: { flex: 1, backgroundColor: '#000000cc', justifyContent: 'center', alignItems: 'center', padding: 24 },
  successBox: {
    backgroundColor: COLORS.surface, borderRadius: 24, padding: 28,
    width: '100%', alignItems: 'center',
    borderWidth: 2, borderColor: COLORS.success,
  },
  successIcon: { fontSize: 52, marginBottom: 8 },
  successTitle: { color: COLORS.success, fontSize: 24, fontWeight: 'bold', marginBottom: 16 },
  successOrderCard: {
    backgroundColor: '#0a2a10', borderRadius: 14, padding: 16,
    width: '100%', alignItems: 'center', marginBottom: 16,
    borderWidth: 1, borderColor: COLORS.success,
  },
  successDrinkBadge: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 6, marginBottom: 8 },
  successDrinkText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  successDetail: { color: COLORS.textSecondary, fontSize: 15, marginBottom: 6 },
  successAmount: { color: COLORS.success, fontSize: 32, fontWeight: 'bold' },
  successSubtext: { color: COLORS.textMuted, fontSize: 12, marginTop: 4 },
  successStatsRow: {
    flexDirection: 'row', gap: 16, width: '100%',
    justifyContent: 'center', marginBottom: 20,
  },
  successStatItem: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 12, padding: 12,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  successStatVal: { color: COLORS.success, fontSize: 22, fontWeight: 'bold' },
  successStatLabel: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  successCloseBtn: {
    backgroundColor: COLORS.primary, borderRadius: 14, paddingHorizontal: 32, paddingVertical: 14,
  },
  successCloseBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
