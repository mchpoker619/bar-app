import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  RefreshControl, Alert, TouchableOpacity,
} from 'react-native';
import { getOrdersForWaiter, updateOrderStatus } from '../../src/services/database';
import { useStore } from '../../src/store/useStore';
import Header from '../../src/components/Header';
import OrderCard from '../../src/components/OrderCard';
import { COLORS } from '../../src/utils/colors';
import type { Order } from '../../src/types';

export default function WaiterOrders() {
  const { currentEmployee, triggerRefresh, refreshTrigger } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>('all');

  const load = useCallback(async () => {
    if (!currentEmployee) return;
    const data = await getOrdersForWaiter(currentEmployee.id);
    setOrders(data);
  }, [currentEmployee]);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  async function handlePickup(order: Order) {
    if (!currentEmployee) return;
    Alert.alert('確認取酒', `確認已取 ${order.drink_name} × ${order.quantity} 杯？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '確認取酒',
        onPress: async () => {
          await updateOrderStatus(order.id, 'completed', currentEmployee.id, '服務生確認取酒');
          triggerRefresh();
          await load();
        },
      },
    ]);
  }

  const FILTERS = [
    { key: 'all', label: '全部' },
    { key: 'pending', label: '待製作' },
    { key: 'making', label: '製作中' },
    { key: 'ready', label: '待取酒' },
    { key: 'completed', label: '已完成' },
    { key: 'anomaly', label: '異常' },
  ];

  const filtered = filter === 'all' ? orders : orders.filter(o => o.status === filter);

  return (
    <View style={styles.container}>
      <Header title="我的訂單" showBack />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
        {FILTERS.map(f => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
            onPress={() => setFilter(f.key)}
          >
            <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
              {f.label}
              {f.key !== 'all' && ` (${orders.filter(o => o.status === f.key).length})`}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {filtered.length === 0 ? (
          <Text style={styles.empty}>沒有符合的訂單</Text>
        ) : (
          filtered.map(o => (
            <OrderCard
              key={o.id}
              order={o}
              actions={
                o.status === 'ready' ? (
                  <TouchableOpacity
                    style={styles.pickupBtn}
                    onPress={() => handlePickup(o)}
                  >
                    <Text style={styles.pickupBtnText}>確認取酒</Text>
                  </TouchableOpacity>
                ) : undefined
              }
            />
          ))
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  filterScroll: { paddingHorizontal: 12, paddingVertical: 10, maxHeight: 54 },
  filterChip: {
    borderRadius: 20, borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 14, paddingVertical: 6, marginRight: 8,
    backgroundColor: COLORS.card,
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { color: COLORS.textSecondary, fontSize: 12 },
  filterTextActive: { color: '#fff', fontWeight: 'bold' },
  scroll: { flex: 1, padding: 16 },
  empty: { color: COLORS.textMuted, textAlign: 'center', padding: 40 },
  pickupBtn: {
    backgroundColor: COLORS.success, borderRadius: 10,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  pickupBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
});
