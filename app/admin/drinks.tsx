import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, RefreshControl,
} from 'react-native';
import { getAllDrinks, createDrink, updateDrink } from '../../src/services/database';
import Header from '../../src/components/Header';
import { COLORS } from '../../src/utils/colors';
import type { Drink } from '../../src/types';

const PRESET_COLORS = [
  '#2196F3', '#FF9800', '#F44336', '#9C27B0',
  '#009688', '#4CAF50', '#E91E63', '#FF5722',
];

export default function DrinksScreen() {
  const [drinks, setDrinks] = useState<Drink[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Drink | null>(null);
  const [dName, setDName] = useState('');
  const [price, setPrice] = useState('');
  const [bonus, setBonus] = useState('');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [active, setActive] = useState(1);
  const [errMsg, setErrMsg] = useState('');

  const load = useCallback(async () => {
    setDrinks(await getAllDrinks());
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  function openNew() {
    setEditing(null);
    setDName(''); setPrice(''); setBonus(''); setColor(PRESET_COLORS[0]); setActive(1); setErrMsg('');
    setModal(true);
  }

  function openEdit(d: Drink) {
    setEditing(d);
    setDName(d.name); setPrice(String(d.price)); setBonus(String(d.bonus_per_cup));
    setColor(d.color); setActive(d.active); setErrMsg('');
    setModal(true);
  }

  async function handleSave() {
    if (!dName.trim()) { setErrMsg('請輸入酒款名稱'); return; }
    const p = parseFloat(price);
    const b = parseFloat(bonus);
    if (isNaN(p) || p <= 0) { setErrMsg('請輸入有效售價'); return; }
    if (isNaN(b) || b < 0) { setErrMsg('請輸入有效獎金'); return; }
    setErrMsg('');

    if (editing) {
      await updateDrink(editing.id, dName, p, b, color, active);
    } else {
      await createDrink(dName, p, b, color);
    }
    setModal(false);
    await load();
  }

  return (
    <View style={styles.container}>
      <Header
        title="酒款管理"
        showBack
        rightAction={
          <TouchableOpacity style={styles.addBtn} onPress={openNew}>
            <Text style={styles.addBtnText}>+ 新增</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {drinks.map(d => (
          <TouchableOpacity
            key={d.id}
            style={[styles.drinkCard, !d.active && styles.cardInactive]}
            onPress={() => openEdit(d)}
          >
            <View style={[styles.colorBadge, { backgroundColor: d.color }]} />
            <View style={styles.drinkInfo}>
              <Text style={[styles.drinkName, !d.active && styles.inactive]}>
                {d.name} {!d.active && '(已下架)'}
              </Text>
              <Text style={styles.drinkDetails}>
                售價 ${d.price} · 每杯獎金 ${d.bonus_per_cup}
              </Text>
            </View>
            <View style={styles.drinkRight}>
              <Text style={styles.drinkPrice}>${d.price}</Text>
              <Text style={styles.editHint}>編輯</Text>
            </View>
          </TouchableOpacity>
        ))}

        {/* Formula Preview */}
        <View style={styles.formulaBox}>
          <Text style={styles.formulaTitle}>業績計算公式</Text>
          {drinks.filter(d => d.active).map(d => (
            <Text key={d.id} style={styles.formulaRow}>
              {d.name} × ${d.price}/杯 = 業績金額（每杯獎金 ${d.bonus_per_cup}）
            </Text>
          ))}
          <Text style={styles.formulaNote}>每杯獎金在獎金公式管理中另行設定</Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={modal} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>{editing ? '編輯酒款' : '新增酒款'}</Text>

            <Text style={styles.fieldLabel}>酒款名稱</Text>
            <TextInput
              style={styles.input}
              value={dName}
              onChangeText={setDName}
              placeholder="例如: A款調酒"
              placeholderTextColor={COLORS.textMuted}
            />

            <Text style={styles.fieldLabel}>售價（元）</Text>
            <TextInput
              style={styles.input}
              value={price}
              onChangeText={setPrice}
              placeholder="例如: 300"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
            />

            <Text style={styles.fieldLabel}>每杯服務生獎金（元）</Text>
            <TextInput
              style={styles.input}
              value={bonus}
              onChangeText={setBonus}
              placeholder="例如: 30"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
            />

            <Text style={styles.fieldLabel}>顏色標籤</Text>
            <View style={styles.colorRow}>
              {PRESET_COLORS.map(c => (
                <TouchableOpacity
                  key={c}
                  style={[styles.colorDot, { backgroundColor: c }, color === c && styles.colorDotSelected]}
                  onPress={() => setColor(c)}
                />
              ))}
            </View>

            {editing && (
              <>
                <Text style={styles.fieldLabel}>狀態</Text>
                <View style={styles.statusRow}>
                  <TouchableOpacity
                    style={[styles.statusBtn, active === 1 && { backgroundColor: COLORS.success, borderColor: COLORS.success }]}
                    onPress={() => setActive(1)}
                  >
                    <Text style={[styles.statusBtnText, active === 1 && { color: '#fff' }]}>上架</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.statusBtn, active === 0 && { backgroundColor: COLORS.error, borderColor: COLORS.error }]}
                    onPress={() => setActive(0)}
                  >
                    <Text style={[styles.statusBtnText, active === 0 && { color: '#fff' }]}>下架</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {errMsg ? <Text style={styles.errText}>{errMsg}</Text> : null}
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModal(false)}>
                <Text style={styles.cancelBtnText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
                <Text style={styles.saveBtnText}>儲存</Text>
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
  addBtn: { backgroundColor: COLORS.primary, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 },
  addBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  drinkCard: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    flexDirection: 'row', alignItems: 'center',
    marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
  },
  cardInactive: { opacity: 0.5 },
  colorBadge: { width: 12, height: 48, borderRadius: 6, marginRight: 14 },
  drinkInfo: { flex: 1 },
  drinkName: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  inactive: { color: COLORS.textMuted },
  drinkDetails: { color: COLORS.textMuted, fontSize: 12, marginTop: 3 },
  drinkRight: { alignItems: 'flex-end' },
  drinkPrice: { color: COLORS.success, fontSize: 20, fontWeight: 'bold' },
  editHint: { color: COLORS.primary, fontSize: 12, marginTop: 4 },
  formulaBox: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginTop: 10,
  },
  formulaTitle: { color: COLORS.primary, fontWeight: 'bold', marginBottom: 8 },
  formulaRow: { color: COLORS.textSecondary, fontSize: 13, marginBottom: 4 },
  formulaNote: { color: COLORS.textMuted, fontSize: 11, marginTop: 8 },
  overlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'flex-end' },
  modalBox: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 20,
    borderTopRightRadius: 20, padding: 24,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: 'bold', marginBottom: 16 },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 15,
  },
  colorRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  colorDot: { width: 32, height: 32, borderRadius: 16 },
  colorDotSelected: { borderWidth: 3, borderColor: '#fff' },
  statusRow: { flexDirection: 'row', gap: 10 },
  statusBtn: {
    flex: 1, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 10, padding: 10, alignItems: 'center', backgroundColor: COLORS.card,
  },
  statusBtnText: { color: COLORS.textSecondary, fontWeight: 'bold' },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 20 },
  cancelBtn: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  cancelBtnText: { color: COLORS.textSecondary, fontWeight: 'bold' },
  saveBtn: { flex: 2, backgroundColor: COLORS.primary, borderRadius: 10, padding: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  errText: { color: COLORS.error, fontSize: 12, marginTop: 8 },
});
