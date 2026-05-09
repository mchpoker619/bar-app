import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { COLORS, STATUS_COLORS, STATUS_LABELS } from '../utils/colors';
import type { Order } from '../types';
import { format } from 'date-fns';

interface Props {
  order: Order;
  onPress?: () => void;
  actions?: React.ReactNode;
}

export default function OrderCard({ order, onPress, actions }: Props) {
  const statusColor = STATUS_COLORS[order.status] || '#888';
  const timeStr = order.created_at
    ? format(new Date(order.created_at), 'HH:mm')
    : '';

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
    >
      <View style={styles.top}>
        <View style={styles.leftCol}>
          <Text style={styles.table}>{order.table_no} 桌</Text>
          <Text style={styles.waiter}>{order.waiter_name}</Text>
        </View>
        <View style={styles.centerCol}>
          <View style={[styles.drinkBadge, { backgroundColor: (order as any).drink_color || COLORS.primary }]}>
            <Text style={styles.drinkText}>{order.drink_name}</Text>
          </View>
          <Text style={styles.qty}>× {order.quantity} 杯</Text>
        </View>
        <View style={styles.rightCol}>
          <Text style={styles.amount}>${order.total_amount.toLocaleString()}</Text>
          <Text style={styles.time}>{timeStr}</Text>
        </View>
      </View>

      <View style={styles.bottom}>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '33' }]}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[styles.statusText, { color: statusColor }]}>
            {STATUS_LABELS[order.status]}
          </Text>
        </View>
        {order.anomaly_type && order.status === 'anomaly' && (
          <Text style={styles.anomalyText}>⚠ {order.anomaly_type}</Text>
        )}
        {order.anomaly_type && order.status !== 'anomaly' && (
          <Text style={styles.anomalyResolved}>
            {order.status === 'cancelled' ? '✗ 已取消' : '✓ 異常已處理'} ({order.anomaly_type})
          </Text>
        )}
        {order.customer_name ? (
          <Text style={styles.customerName}>客人: {order.customer_name}</Text>
        ) : null}
        {order.notes ? (
          <Text style={styles.notes}>備註: {order.notes}</Text>
        ) : null}
        {actions && <View style={styles.actionsRow}>{actions}</View>}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  leftCol: { flex: 1 },
  centerCol: { flex: 2, alignItems: 'center' },
  rightCol: { flex: 1, alignItems: 'flex-end' },
  table: { color: COLORS.text, fontSize: 18, fontWeight: 'bold' },
  waiter: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  drinkBadge: {
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, marginBottom: 4,
  },
  drinkText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  qty: { color: COLORS.textSecondary, fontSize: 13 },
  amount: { color: COLORS.success, fontSize: 18, fontWeight: 'bold' },
  time: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  bottom: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 8 },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center',
    alignSelf: 'flex-start', borderRadius: 10,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 5 },
  statusText: { fontSize: 12, fontWeight: '600' },
  anomalyText: { color: COLORS.error, fontSize: 12, marginTop: 4 },
  anomalyResolved: { color: COLORS.textMuted, fontSize: 11, marginTop: 4, fontStyle: 'italic' },
  customerName: { color: '#CE93D8', fontSize: 12, marginTop: 4 },
  notes: { color: COLORS.textMuted, fontSize: 12, marginTop: 4 },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
});
