import { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, TextInput, Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store/useStore';
import { getDrinks, createOrder } from '../../src/services/database';
import Header from '../../src/components/Header';
import { COLORS } from '../../src/utils/colors';
import type { Drink } from '../../src/types';

const TABLE_PRESETS = ['1','2','3','4','5','6','7','8','9','10','11','12','VIP1','VIP2','吧台'];

export default function CreateOrderScreen() {
  const router = useRouter();
  const { currentEmployee, triggerRefresh } = useStore();
  const [drinks, setDrinks] = useState<Drink[]>([]);
  const [selectedDrink, setSelectedDrink] = useState<Drink | null>(null);
  const [tableNo, setTableNo] = useState('');
  const [billNo, setBillNo] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getDrinks().then(setDrinks);
  }, []);

  function handleSubmit() {
    if (!selectedDrink || !tableNo.trim()) return;
    setShowConfirm(true);
  }

  async function handleConfirm() {
    if (!currentEmployee || !selectedDrink) return;
    setSubmitting(true);
    try {
      await createOrder(
        tableNo.trim(), billNo.trim(),
        currentEmployee.id,
        selectedDrink.id, quantity, selectedDrink.price, notes,
        customerName.trim()
      );
      triggerRefresh();
      setShowConfirm(false);
      setSelectedDrink(null); setTableNo(''); setBillNo('');
      setQuantity(1); setNotes(''); setCustomerName('');
    } catch (e) {
      setShowConfirm(false);
    } finally {
      setSubmitting(false);
    }
  }

  const total = selectedDrink ? selectedDrink.price * quantity : 0;

  return (
    <View style={styles.container}>
      <Header title="新增請酒單" showBack />
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Drink Selection */}
        <Text style={styles.label}>選擇酒款</Text>
        <View style={styles.drinkRow}>
          {drinks.map(d => (
            <TouchableOpacity
              key={d.id}
              style={[
                styles.drinkBtn,
                { borderColor: d.color },
                selectedDrink?.id === d.id && { backgroundColor: d.color },
              ]}
              onPress={() => setSelectedDrink(d)}
            >
              <Text style={[
                styles.drinkBtnName,
                selectedDrink?.id === d.id && { color: '#fff' },
              ]}>{d.name}</Text>
              <Text style={[
                styles.drinkBtnPrice,
                selectedDrink?.id === d.id && { color: '#fff' },
              ]}>${d.price}</Text>
              <Text style={[
                styles.drinkBtnBonus,
                selectedDrink?.id === d.id && { color: '#fff' },
              ]}>獎金 +${d.bonus_per_cup}/杯</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Table Selection */}
        <Text style={styles.label}>桌號</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScroll}>
          {TABLE_PRESETS.map(t => (
            <TouchableOpacity
              key={t}
              style={[styles.tableChip, tableNo === t && styles.tableChipActive]}
              onPress={() => setTableNo(t)}
            >
              <Text style={[styles.tableChipText, tableNo === t && styles.tableChipTextActive]}>
                {t}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TextInput
          style={styles.input}
          value={tableNo}
          onChangeText={setTableNo}
          placeholder="或手動輸入桌號"
          placeholderTextColor={COLORS.textMuted}
        />

        {/* Bill No */}
        <Text style={styles.label}>帳單號碼（選填）</Text>
        <TextInput
          style={styles.input}
          value={billNo}
          onChangeText={setBillNo}
          placeholder="客人帳單號"
          placeholderTextColor={COLORS.textMuted}
        />

        {/* Quantity */}
        <Text style={styles.label}>數量</Text>
        <View style={styles.qtyRow}>
          <TouchableOpacity
            style={styles.qtyBtn}
            onPress={() => setQuantity(q => Math.max(1, q - 1))}
          >
            <Text style={styles.qtyBtnText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.qtyValue}>{quantity}</Text>
          <TouchableOpacity
            style={styles.qtyBtn}
            onPress={() => setQuantity(q => q + 1)}
          >
            <Text style={styles.qtyBtnText}>+</Text>
          </TouchableOpacity>
        </View>

        {/* Notes */}
        <Text style={styles.label}>備註（選填）</Text>
        <TextInput
          style={[styles.input, styles.inputMulti]}
          value={notes}
          onChangeText={setNotes}
          placeholder="特殊需求或備注"
          placeholderTextColor={COLORS.textMuted}
          multiline
          numberOfLines={3}
        />

        {/* Summary */}
        {/* Customer Name */}
        <Text style={styles.label}>贈酒客人姓名（選填）</Text>
        <TextInput
          style={styles.input}
          value={customerName}
          onChangeText={setCustomerName}
          placeholder="請輸入客人姓名或稱呼"
          placeholderTextColor={COLORS.textMuted}
        />

        {selectedDrink && (
          <View style={styles.summary}>
            <Text style={styles.summaryTitle}>訂單確認</Text>
            <Text style={styles.summaryRow}>酒款：{selectedDrink.name}</Text>
            <Text style={styles.summaryRow}>桌號：{tableNo || '（未填）'}</Text>
            {customerName.trim() ? <Text style={styles.summaryRow}>客人：{customerName.trim()}</Text> : null}
            <Text style={styles.summaryRow}>數量：{quantity} 杯</Text>
            <Text style={styles.summaryRow}>單價：${selectedDrink.price}</Text>
            <Text style={styles.summaryTotal}>合計：${total.toLocaleString()}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.submitBtn, (!selectedDrink || !tableNo) && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={submitting || !selectedDrink || !tableNo.trim()}
        >
          <Text style={styles.submitBtnText}>
            {submitting ? '送出中...' : '送出請酒單'}
          </Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Order Confirmation Modal */}
      <Modal visible={showConfirm} transparent animationType="slide">
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>確認送出請酒單</Text>

            <View style={styles.confirmCard}>
              {selectedDrink && (
                <View style={[styles.confirmDrinkBadge, { backgroundColor: selectedDrink.color }]}>
                  <Text style={styles.confirmDrinkText}>{selectedDrink.name}</Text>
                  <Text style={styles.confirmDrinkPrice}>${selectedDrink.price} / 杯</Text>
                </View>
              )}
              <View style={styles.confirmRows}>
                <View style={styles.confirmRow}>
                  <Text style={styles.confirmLabel}>桌號</Text>
                  <Text style={styles.confirmValue}>{tableNo} 桌</Text>
                </View>
                <View style={styles.confirmRow}>
                  <Text style={styles.confirmLabel}>數量</Text>
                  <Text style={styles.confirmValue}>{quantity} 杯</Text>
                </View>
                <View style={[styles.confirmRow, styles.confirmTotalRow]}>
                  <Text style={styles.confirmLabel}>合計</Text>
                  <Text style={styles.confirmTotal}>${(selectedDrink ? selectedDrink.price * quantity : 0).toLocaleString()}</Text>
                </View>
                {customerName.trim() ? (
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>贈酒客人</Text>
                    <Text style={styles.confirmValue}>{customerName.trim()}</Text>
                  </View>
                ) : null}
                {billNo.trim() ? (
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>帳單號碼</Text>
                    <Text style={styles.confirmValue}>{billNo.trim()}</Text>
                  </View>
                ) : null}
                {notes.trim() ? (
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>備註</Text>
                    <Text style={styles.confirmValue}>{notes.trim()}</Text>
                  </View>
                ) : null}
              </View>
            </View>

            <TouchableOpacity
              style={[styles.confirmBtn, submitting && styles.submitBtnDisabled]}
              onPress={handleConfirm}
              disabled={submitting}
            >
              <Text style={styles.confirmBtnText}>
                {submitting ? '送出中...' : '✓ 確認送出'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.confirmCancelBtn}
              onPress={() => setShowConfirm(false)}
              disabled={submitting}
            >
              <Text style={styles.confirmCancelText}>返回修改</Text>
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
  label: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  drinkRow: { flexDirection: 'row', gap: 10 },
  drinkBtn: {
    flex: 1, borderWidth: 2, borderRadius: 14, padding: 14,
    alignItems: 'center', backgroundColor: COLORS.card,
  },
  drinkBtnName: { color: COLORS.text, fontWeight: 'bold', fontSize: 15 },
  drinkBtnPrice: { color: COLORS.textSecondary, fontSize: 18, fontWeight: 'bold', marginTop: 4 },
  drinkBtnBonus: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  tableScroll: { marginBottom: 8 },
  tableChip: {
    borderRadius: 20, borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 14, paddingVertical: 6, marginRight: 8,
    backgroundColor: COLORS.card,
  },
  tableChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tableChipText: { color: COLORS.textSecondary, fontSize: 13 },
  tableChipTextActive: { color: '#fff', fontWeight: 'bold' },
  input: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 15,
  },
  inputMulti: { height: 80, textAlignVertical: 'top' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  qtyBtn: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.border,
  },
  qtyBtnText: { color: COLORS.text, fontSize: 24, fontWeight: 'bold' },
  qtyValue: { color: COLORS.text, fontSize: 28, fontWeight: 'bold', minWidth: 40, textAlign: 'center' },
  summary: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: COLORS.primary, marginTop: 20,
  },
  summaryTitle: { color: COLORS.primary, fontWeight: 'bold', fontSize: 15, marginBottom: 8 },
  summaryRow: { color: COLORS.textSecondary, fontSize: 14, marginTop: 4 },
  summaryTotal: { color: COLORS.success, fontSize: 20, fontWeight: 'bold', marginTop: 8 },
  submitBtn: {
    backgroundColor: COLORS.primary, borderRadius: 14, padding: 18,
    alignItems: 'center', marginTop: 20,
  },
  submitBtnDisabled: { backgroundColor: COLORS.textMuted },
  submitBtnText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },

  // Confirmation Modal
  confirmOverlay: { flex: 1, backgroundColor: '#000000bb', justifyContent: 'flex-end' },
  confirmBox: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, padding: 24, paddingBottom: 36,
  },
  confirmTitle: {
    color: COLORS.text, fontSize: 20, fontWeight: 'bold',
    textAlign: 'center', marginBottom: 18,
  },
  confirmCard: {
    backgroundColor: COLORS.card, borderRadius: 14, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 18,
  },
  confirmDrinkBadge: {
    padding: 16, alignItems: 'center',
  },
  confirmDrinkText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  confirmDrinkPrice: { color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: 4 },
  confirmRows: { padding: 12, gap: 8 },
  confirmRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 4,
  },
  confirmTotalRow: {
    borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 10, marginTop: 4,
  },
  confirmLabel: { color: COLORS.textSecondary, fontSize: 14 },
  confirmValue: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  confirmTotal: { color: COLORS.success, fontSize: 22, fontWeight: 'bold' },
  confirmBtn: {
    backgroundColor: COLORS.primary, borderRadius: 14, padding: 16,
    alignItems: 'center', marginBottom: 10,
  },
  confirmBtnText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  confirmCancelBtn: {
    backgroundColor: COLORS.card, borderRadius: 14, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  confirmCancelText: { color: COLORS.textSecondary, fontSize: 15 },
});
