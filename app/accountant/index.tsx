import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Modal, TextInput,
} from 'react-native';
import { useStore } from '../../src/store/useStore';
import {
  getMonthlySummaries, getEmployees, addManualAdjustment, getManualAdjustments,
} from '../../src/services/database';
import Header from '../../src/components/Header';
import ExportEmailModal from '../../src/components/ExportEmailModal';
import { buildMonthlyWorkbook, saveWorkbook } from '../../src/services/excelExport';
import { COLORS } from '../../src/utils/colors';
import type { MonthlySummary, Employee, ManualAdjustment } from '../../src/types';
import { format, subMonths, addMonths } from 'date-fns';

export default function AccountantHome() {
  const currentEmployee = useStore((s) => s.currentEmployee);
  const [period, setPeriod] = useState(format(new Date(), 'yyyy-MM'));
  const [summaries, setSummaries] = useState<MonthlySummary[]>([]);
  const [adjustments, setAdjustments] = useState<ManualAdjustment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [exportModal, setExportModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [detailEmp, setDetailEmp] = useState<MonthlySummary | null>(null);
  const [adjModal, setAdjModal] = useState(false);
  const [adjEmpId, setAdjEmpId] = useState<number>(0);
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjErr, setAdjErr] = useState('');

  const load = useCallback(async () => {
    const [s, emps, adjs] = await Promise.all([
      getMonthlySummaries(period),
      getEmployees(),
      getManualAdjustments(period),
    ]);
    setSummaries(s);
    setEmployees(emps.filter(e => e.role === 'waiter'));
    setAdjustments(adjs);
  }, [period]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  async function handleAddAdjustment() {
    if (!currentEmployee) return;
    if (!adjEmpId) { setAdjErr('請選擇員工'); return; }
    const amount = parseFloat(adjAmount);
    if (isNaN(amount) || amount === 0) { setAdjErr('請輸入有效金額（正數加給，負數扣款）'); return; }
    if (!adjReason.trim()) { setAdjErr('請填寫原因'); return; }
    setAdjErr('');
    await addManualAdjustment(adjEmpId, amount, adjReason, period, currentEmployee.id);
    setAdjModal(false);
    setAdjAmount(''); setAdjReason(''); setAdjEmpId(0);
    await load();
  }

  const totalSales = summaries.reduce((s, r) => s + r.total_sales, 0);
  const totalBonus = summaries.reduce((s, r) => s + r.total_bonus, 0);

  function prevMonth() { setPeriod(format(subMonths(new Date(period + '-01'), 1), 'yyyy-MM')); }
  function nextMonth() { setPeriod(format(addMonths(new Date(period + '-01'), 1), 'yyyy-MM')); }

  async function handleMonthlyExport() {
    const filename = `月度報表_${period}.xlsx`;
    const wb = buildMonthlyWorkbook(period, summaries);
    return saveWorkbook(wb, filename);
  }

  function buildMonthlyReportBody(): string {
    const rows = summaries.map(s =>
      `${s.waiter_name}: 業績$${s.total_sales.toLocaleString()} 獎金$${s.total_bonus.toLocaleString()}`
    ).join('\n');
    return `期間：${period}\n總業績：$${totalSales.toLocaleString()}\n總獎金：$${totalBonus.toLocaleString()}\n\n各服務生：\n${rows}\n\n詳見附件 Excel 報表。`;
  }

  return (
    <View style={styles.container}>
      <Header
        title="月度報表"
        rightAction={
          <View style={styles.headerBtns}>
            <TouchableOpacity style={styles.exportBtn} onPress={() => setExportModal(true)}>
              <Text style={styles.exportBtnText}>📊 匯出</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.adjBtn} onPress={() => setAdjModal(true)}>
              <Text style={styles.adjBtnText}>調整</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {/* Month Selector */}
        <View style={styles.monthRow}>
          <TouchableOpacity style={styles.monthBtn} onPress={prevMonth}>
            <Text style={styles.monthBtnText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.monthText}>{period}</Text>
          <TouchableOpacity style={styles.monthBtn} onPress={nextMonth}>
            <Text style={styles.monthBtnText}>→</Text>
          </TouchableOpacity>
        </View>

        {/* Month Totals */}
        <View style={styles.totalsRow}>
          <View style={styles.totalCard}>
            <Text style={styles.totalVal}>${totalSales.toLocaleString()}</Text>
            <Text style={styles.totalLabel}>總業績</Text>
          </View>
          <View style={styles.totalCard}>
            <Text style={[styles.totalVal, { color: COLORS.warning }]}>${totalBonus.toLocaleString()}</Text>
            <Text style={styles.totalLabel}>總獎金</Text>
          </View>
          <View style={styles.totalCard}>
            <Text style={styles.totalVal}>{summaries.length}</Text>
            <Text style={styles.totalLabel}>服務生人數</Text>
          </View>
        </View>

        {/* Per-Waiter Cards */}
        {summaries.length === 0 ? (
          <Text style={styles.empty}>本月尚無業績資料</Text>
        ) : (
          summaries.map(s => (
            <TouchableOpacity
              key={s.waiter_id}
              style={styles.waiterCard}
              onPress={() => setDetailEmp(s)}
            >
              <View style={styles.waiterTop}>
                <View style={styles.waiterAvatar}>
                  <Text style={styles.waiterAvatarText}>{s.waiter_name.charAt(0)}</Text>
                </View>
                <View style={styles.waiterInfo}>
                  <Text style={styles.waiterName}>{s.waiter_name}</Text>
                  <Text style={styles.waiterQty}>總杯數 {s.total_qty}</Text>
                </View>
                <View style={styles.waiterRight}>
                  <Text style={styles.waiterSales}>${s.total_sales.toLocaleString()}</Text>
                  <Text style={[styles.waiterBonus, { color: COLORS.warning }]}>
                    獎金 ${s.total_bonus.toLocaleString()}
                  </Text>
                </View>
              </View>
              <View style={styles.drinkBreakdown}>
                {Object.entries(s.drink_counts).map(([id, qty]) => (
                  <View key={id} style={styles.drinkItem}>
                    <Text style={styles.drinkItemText}>
                      飲品#{id}: {qty}杯 · ${(s.drink_sales[Number(id)] ?? 0).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.detailHint}>點擊查看獎金明細 →</Text>
            </TouchableOpacity>
          ))
        )}

        {/* Manual Adjustments */}
        {adjustments.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>本月手動調整</Text>
            {adjustments.map(a => (
              <View key={a.id} style={styles.adjCard}>
                <Text style={styles.adjName}>{a.employee_name}</Text>
                <Text style={[styles.adjAmount, { color: a.amount > 0 ? COLORS.success : COLORS.error }]}>
                  {a.amount > 0 ? '+' : ''}{a.amount.toLocaleString()}
                </Text>
                <Text style={styles.adjReason}>{a.reason}</Text>
              </View>
            ))}
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Detail Modal */}
      <Modal visible={!!detailEmp} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.detailModal}>
            <View style={styles.detailHeader}>
              <Text style={styles.detailTitle}>{detailEmp?.waiter_name}</Text>
              <TouchableOpacity onPress={() => setDetailEmp(null)}>
                <Text style={styles.closeBtn}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.detailPeriod}>{period}</Text>

            <ScrollView style={styles.detailScroll}>
              {/* Sales Summary */}
              <View style={styles.detailSection}>
                <Text style={styles.detailSectionTitle}>業績</Text>
                <Text style={styles.detailRow}>總業績: ${(detailEmp?.total_sales ?? 0).toLocaleString()}</Text>
                <Text style={styles.detailRow}>總杯數: {detailEmp?.total_qty ?? 0} 杯</Text>
              </View>

              {/* Bonus Breakdown */}
              <View style={styles.detailSection}>
                <Text style={styles.detailSectionTitle}>獎金明細</Text>
                {detailEmp?.bonus_details.map((item, i) => (
                  <View key={i} style={styles.bonusRow}>
                    <View style={styles.bonusInfo}>
                      <Text style={styles.bonusLabel}>{item.label}</Text>
                      <Text style={styles.bonusCalc}>{item.calculation}</Text>
                    </View>
                    <Text style={[styles.bonusAmount, { color: item.amount < 0 ? COLORS.error : COLORS.success }]}>
                      {item.amount >= 0 ? '+' : ''}${item.amount.toLocaleString()}
                    </Text>
                  </View>
                ))}
                <View style={styles.totalBonusRow}>
                  <Text style={styles.totalBonusLabel}>總獎金</Text>
                  <Text style={styles.totalBonusVal}>${(detailEmp?.total_bonus ?? 0).toLocaleString()}</Text>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Adjustment Modal */}
      <Modal visible={adjModal} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.adjModalBox}>
            <Text style={styles.modalTitle}>手動加給 / 扣款</Text>

            <Text style={styles.fieldLabel}>選擇員工</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.empScroll}>
              {employees.map(e => (
                <TouchableOpacity
                  key={e.id}
                  style={[styles.empChip, adjEmpId === e.id && styles.empChipActive]}
                  onPress={() => setAdjEmpId(e.id)}
                >
                  <Text style={[styles.empChipText, adjEmpId === e.id && { color: '#fff' }]}>
                    {e.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.fieldLabel}>金額（正數=加給，負數=扣款）</Text>
            <TextInput
              style={styles.input}
              value={adjAmount}
              onChangeText={setAdjAmount}
              placeholder="例如: 500 或 -200"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
            />

            <Text style={styles.fieldLabel}>原因</Text>
            <TextInput
              style={[styles.input, styles.inputMulti]}
              value={adjReason}
              onChangeText={setAdjReason}
              placeholder="請說明加給或扣款原因"
              placeholderTextColor={COLORS.textMuted}
              multiline
              numberOfLines={3}
            />

            {adjErr ? <Text style={styles.adjErrText}>{adjErr}</Text> : null}
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setAdjModal(false)}>
                <Text style={styles.cancelBtnText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleAddAdjustment}>
                <Text style={styles.confirmBtnText}>確認</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ExportEmailModal
        visible={exportModal}
        onClose={() => setExportModal(false)}
        onExcelDownload={handleMonthlyExport}
        reportTitle={`月度業績報表 ${period}`}
        reportBody={buildMonthlyReportBody()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  headerBtns: { flexDirection: 'row', gap: 6 },
  exportBtn: {
    backgroundColor: '#1a3a1a', borderRadius: 16,
    paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: COLORS.success,
  },
  exportBtnText: { color: COLORS.success, fontWeight: 'bold', fontSize: 12 },
  scroll: { flex: 1, padding: 16 },
  adjBtn: { backgroundColor: COLORS.accent || '#ff6d00', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  adjBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  monthRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 20, marginBottom: 16,
  },
  monthBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.border,
  },
  monthBtnText: { color: COLORS.primary, fontSize: 18 },
  monthText: { color: COLORS.text, fontSize: 20, fontWeight: 'bold' },
  totalsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  totalCard: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 12, padding: 12,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  totalVal: { color: COLORS.success, fontSize: 18, fontWeight: 'bold' },
  totalLabel: { color: COLORS.textMuted, fontSize: 11, marginTop: 4 },
  empty: { color: COLORS.textMuted, textAlign: 'center', padding: 40 },
  waiterCard: {
    backgroundColor: COLORS.card, borderRadius: 14, padding: 14,
    marginBottom: 12, borderWidth: 1, borderColor: COLORS.border,
  },
  waiterTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  waiterAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  waiterAvatarText: { color: '#fff', fontWeight: 'bold', fontSize: 20 },
  waiterInfo: { flex: 1 },
  waiterName: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  waiterQty: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  waiterRight: { alignItems: 'flex-end' },
  waiterSales: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  waiterBonus: { fontSize: 14, fontWeight: 'bold', marginTop: 2 },
  drinkBreakdown: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  drinkItem: {
    backgroundColor: COLORS.bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
  },
  drinkItemText: { color: COLORS.textSecondary, fontSize: 11 },
  detailHint: { color: COLORS.primary, fontSize: 11, textAlign: 'right' },
  sectionTitle: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  adjCard: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12,
    marginBottom: 8, borderWidth: 1, borderColor: COLORS.border,
  },
  adjName: { color: COLORS.text, fontWeight: 'bold' },
  adjAmount: { fontSize: 15, fontWeight: 'bold', marginTop: 2 },
  adjReason: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  overlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'flex-end' },
  detailModal: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 20,
    borderTopRightRadius: 20, padding: 24, maxHeight: '80%',
  },
  detailHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailTitle: { color: COLORS.text, fontSize: 20, fontWeight: 'bold' },
  closeBtn: { color: COLORS.textMuted, fontSize: 22 },
  detailPeriod: { color: COLORS.textMuted, fontSize: 13, marginBottom: 16 },
  detailScroll: { maxHeight: 400 },
  detailSection: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    marginBottom: 12, borderWidth: 1, borderColor: COLORS.border,
  },
  detailSectionTitle: { color: COLORS.textSecondary, fontWeight: 'bold', marginBottom: 8 },
  detailRow: { color: COLORS.text, fontSize: 14, marginBottom: 4 },
  bonusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  bonusInfo: { flex: 1 },
  bonusLabel: { color: COLORS.text, fontSize: 13 },
  bonusCalc: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  bonusAmount: { fontWeight: 'bold', fontSize: 14 },
  totalBonusRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8 },
  totalBonusLabel: { color: COLORS.text, fontWeight: 'bold', fontSize: 15 },
  totalBonusVal: { color: COLORS.warning, fontWeight: 'bold', fontSize: 18 },
  adjModalBox: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 20,
    borderTopRightRadius: 20, padding: 24,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: 'bold', marginBottom: 16 },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  empScroll: { maxHeight: 48 },
  empChip: {
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 6, marginRight: 8,
    backgroundColor: COLORS.card,
  },
  empChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  empChipText: { color: COLORS.textSecondary, fontSize: 12 },
  input: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border,
  },
  inputMulti: { height: 80, textAlignVertical: 'top' },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  cancelBtnText: { color: COLORS.textSecondary, fontWeight: 'bold' },
  confirmBtn: { flex: 2, backgroundColor: COLORS.primary, borderRadius: 10, padding: 14, alignItems: 'center' },
  confirmBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  adjErrText: { color: COLORS.error, fontSize: 12, marginTop: 8 },
});
