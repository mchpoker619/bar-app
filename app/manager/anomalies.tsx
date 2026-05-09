import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Modal, TextInput,
} from 'react-native';
import { useStore } from '../../src/store/useStore';
import { getAnomalyOrders, managerEditOrder, getDrinks } from '../../src/services/database';
import Header from '../../src/components/Header';
import OrderCard from '../../src/components/OrderCard';
import { COLORS } from '../../src/utils/colors';
import type { Order, Drink } from '../../src/types';

export default function AnomaliesScreen() {
  const { currentEmployee, triggerRefresh, refreshTrigger } = useStore();
  const [anomalies, setAnomalies] = useState<Order[]>([]);
  const [drinks, setDrinks] = useState<Drink[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [editModal, setEditModal] = useState<Order | null>(null);
  const [editReason, setEditReason] = useState('');
  const [editAction, setEditAction] = useState<'cancel' | 'approve' | 'edit'>('approve');
  const [newDrinkId, setNewDrinkId] = useState<number | null>(null);
  const [newQty, setNewQty] = useState('');

  const load = useCallback(async () => {
    const [orders, d] = await Promise.all([getAnomalyOrders(), getDrinks()]);
    setAnomalies(orders);
    setDrinks(d);
  }, []);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  function openEdit(order: Order) {
    setEditModal(order);
    setEditReason('');
    setEditAction('approve');
    setNewDrinkId(order.drink_id);
    setNewQty(String(order.quantity));
  }

  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmitEdit() {
    if (!editModal || !currentEmployee) return;
    if (!editReason.trim()) { setErrorMsg('請填寫處理原因'); return; }
    setErrorMsg('');

    // Keep anomaly_type for historical stats — only clear when truly irrelevant
    if (editAction === 'cancel') {
      await managerEditOrder(editModal.id, { status: 'cancelled' }, currentEmployee.id, editReason);
    } else if (editAction === 'approve') {
      // Keep anomaly_type so stats can track it; status='completed' means it counts in performance
      await managerEditOrder(editModal.id, { status: 'completed' }, currentEmployee.id, editReason);
    } else {
      const qty = parseInt(newQty) || editModal.quantity;
      const drink = drinks.find(d => d.id === newDrinkId);
      const price = drink?.price ?? editModal.unit_price;
      await managerEditOrder(editModal.id, {
        status: 'completed',
        drink_id: newDrinkId ?? editModal.drink_id,
        quantity: qty,
        unit_price: price,
      }, currentEmployee.id, editReason);
    }
    triggerRefresh();
    setEditModal(null);
    await load();
  }

  return (
    <View style={styles.container}>
      <Header title={`異常審核 (${anomalies.length})`} showBack />

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {anomalies.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>✓</Text>
            <Text style={styles.emptyText}>目前沒有異常單</Text>
          </View>
        ) : (
          anomalies.map(o => (
            <OrderCard
              key={o.id}
              order={o}
              actions={
                <TouchableOpacity style={styles.handleBtn} onPress={() => openEdit(o)}>
                  <Text style={styles.handleBtnText}>處理異常</Text>
                </TouchableOpacity>
              }
            />
          ))
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Edit Modal */}
      <Modal visible={!!editModal} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>處理異常單</Text>
            {editModal && (
              <Text style={styles.modalSub}>
                #{editModal.id} · {editModal.table_no}桌 · {editModal.drink_name} × {editModal.quantity}
              </Text>
            )}

            {/* Action Type */}
            <Text style={styles.sectionLabel}>處理方式</Text>
            <View style={styles.actionBtns}>
              {([
                { key: 'approve', label: '直接核准', color: COLORS.success },
                { key: 'edit', label: '修改後核准', color: COLORS.warning },
                { key: 'cancel', label: '取消此單', color: COLORS.error },
              ] as const).map(a => (
                <TouchableOpacity
                  key={a.key}
                  style={[styles.actionChoice, editAction === a.key && { borderColor: a.color, backgroundColor: a.color + '22' }]}
                  onPress={() => setEditAction(a.key)}
                >
                  <Text style={[styles.actionChoiceText, editAction === a.key && { color: a.color }]}>
                    {a.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Edit Fields */}
            {editAction === 'edit' && (
              <>
                <Text style={styles.sectionLabel}>更改酒款</Text>
                <View style={styles.drinkRow}>
                  {drinks.map(d => (
                    <TouchableOpacity
                      key={d.id}
                      style={[styles.drinkChip, newDrinkId === d.id && { borderColor: d.color, backgroundColor: d.color + '33' }]}
                      onPress={() => setNewDrinkId(d.id)}
                    >
                      <Text style={[styles.drinkChipText, newDrinkId === d.id && { color: d.color }]}>
                        {d.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.sectionLabel}>更改數量</Text>
                <TextInput
                  style={styles.input}
                  value={newQty}
                  onChangeText={setNewQty}
                  keyboardType="numeric"
                  placeholder="數量"
                  placeholderTextColor={COLORS.textMuted}
                />
              </>
            )}

            {/* Reason */}
            <Text style={styles.sectionLabel}>處理原因（必填）</Text>
            <TextInput
              style={[styles.input, styles.inputMulti]}
              value={editReason}
              onChangeText={v => { setEditReason(v); setErrorMsg(''); }}
              placeholder="請說明處理原因..."
              placeholderTextColor={COLORS.textMuted}
              multiline
              numberOfLines={3}
            />
            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditModal(null)}>
                <Text style={styles.cancelBtnText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleSubmitEdit}>
                <Text style={styles.confirmBtnText}>確認處理</Text>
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
  emptyBox: { alignItems: 'center', padding: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: COLORS.success, fontSize: 16 },
  handleBtn: { backgroundColor: COLORS.manager || '#9C27B0', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  handleBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  overlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'flex-end' },
  modal: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 20,
    borderTopRightRadius: 20, padding: 24,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: 'bold', marginBottom: 4 },
  modalSub: { color: COLORS.textMuted, fontSize: 13, marginBottom: 16 },
  sectionLabel: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  actionBtns: { flexDirection: 'row', gap: 8 },
  actionChoice: {
    flex: 1, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 10, padding: 10, alignItems: 'center',
    backgroundColor: COLORS.card,
  },
  actionChoiceText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  drinkRow: { flexDirection: 'row', gap: 8 },
  drinkChip: {
    flex: 1, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 8, padding: 8, alignItems: 'center',
  },
  drinkChipText: { color: COLORS.textSecondary, fontSize: 12 },
  input: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border,
  },
  inputMulti: { height: 80, textAlignVertical: 'top', marginBottom: 4 },
  errorText: { color: COLORS.error, fontSize: 12, marginTop: 4 },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  cancelBtnText: { color: COLORS.textSecondary, fontWeight: 'bold' },
  confirmBtn: {
    flex: 2, backgroundColor: COLORS.primary, borderRadius: 10,
    padding: 14, alignItems: 'center',
  },
  confirmBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});
