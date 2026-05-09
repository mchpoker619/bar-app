import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, RefreshControl,
} from 'react-native';
import { format, addMonths, subMonths, getDaysInMonth, getDay } from 'date-fns';
import { useStore } from '../../src/store/useStore';
import {
  getEmployees, getShiftsForEmployee,
  createShift, updateShift, deleteShift,
  confirmShift, markShiftAbsent, resetShiftStatus,
} from '../../src/services/database';
import Header from '../../src/components/Header';
import { COLORS } from '../../src/utils/colors';
import type { Employee, Shift, ShiftType, ShiftStatus } from '../../src/types';

const SHIFT_LABELS: Record<ShiftType, string> = { morning: '早', evening: '晚', full: '全' };
const SHIFT_COLORS: Record<ShiftType, string> = {
  morning: '#2196F3', evening: '#9C27B0', full: '#FF9800',
};
const STATUS_CONFIG: Record<ShiftStatus, { color: string; label: string; bg: string }> = {
  scheduled: { color: '#2196F3', label: '已排班', bg: '#1a2a3a' },
  confirmed:  { color: '#4CAF50', label: '已確認', bg: '#0a2a10' },
  absent:     { color: '#F44336', label: '缺席',   bg: '#2a0a0a' },
  blocked:    { color: '#FF9800', label: '請假',   bg: '#2a1a00' },
};
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const today = format(new Date(), 'yyyy-MM-dd');

function buildCalendar(year: number, month: number) {
  const daysInMonth = getDaysInMonth(new Date(year, month - 1, 1));
  const firstWeekDay = (getDay(new Date(year, month - 1, 1)) + 6) % 7; // Mon=0
  const cells: (number | null)[] = Array(firstWeekDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

type ModalMode = 'add' | 'edit' | 'attendance';

export default function ShiftsScreen() {
  const { currentEmployee } = useStore();
  const [period, setPeriod] = useState(format(new Date(), 'yyyy-MM'));
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Modal states
  const [modalMode, setModalMode] = useState<ModalMode | null>(null);
  const [modalDate, setModalDate] = useState('');
  const [modalShift, setModalShift] = useState<Shift | null>(null);
  const [shiftType, setShiftType] = useState<ShiftType>('full');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [notes, setNotes] = useState('');
  const [absenceReason, setAbsenceReason] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const [year, mon] = period.split('-').map(Number);
  const calCells = buildCalendar(year, mon);

  const load = useCallback(async () => {
    const emps = await getEmployees();
    const filtered = emps.filter(e => e.active && e.role !== 'admin');
    setEmployees(filtered);
    if (selectedEmpId) {
      const s = await getShiftsForEmployee(selectedEmpId, period);
      setShifts(s);
    } else if (filtered.length > 0) {
      const firstId = filtered[0].id;
      setSelectedEmpId(firstId);
      const s = await getShiftsForEmployee(firstId, period);
      setShifts(s);
    }
  }, [selectedEmpId, period]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const shiftMap = new Map(shifts.map(s => [s.date, s]));

  function selectEmployee(empId: number) {
    setSelectedEmpId(empId);
  }

  function openDayModal(day: number) {
    const dateStr = `${period}-${String(day).padStart(2, '0')}`;
    const shift = shiftMap.get(dateStr);
    setModalDate(dateStr);
    setModalShift(shift ?? null);
    setErrMsg('');
    setAbsenceReason('');

    if (!shift) {
      setShiftType('full');
      setCheckIn('');
      setCheckOut('');
      setNotes('');
      setModalMode('add');
    } else if (dateStr <= today) {
      // Past or today: manage attendance
      setModalMode('attendance');
    } else {
      // Future: edit
      setShiftType(shift.shift_type);
      setCheckIn(shift.check_in ?? '');
      setCheckOut(shift.check_out ?? '');
      setNotes(shift.notes ?? '');
      setModalMode('edit');
    }
  }

  async function handleSaveShift() {
    if (!currentEmployee || !selectedEmpId) return;
    const ci = checkIn.trim() || null;
    const co = checkOut.trim() || null;
    if (modalMode === 'add') {
      await createShift(selectedEmpId, modalDate, shiftType, ci, co, notes.trim(), currentEmployee.id);
    } else if (modalMode === 'edit' && modalShift) {
      await updateShift(modalShift.id, shiftType, ci, co, notes.trim());
    }
    setModalMode(null);
    await load();
  }

  async function handleMarkAbsent() {
    if (!modalShift || !absenceReason.trim()) { setErrMsg('請填寫缺席原因'); return; }
    await markShiftAbsent(modalShift.id, absenceReason.trim());
    setModalMode(null);
    await load();
  }

  async function handleMarkPresent() {
    if (!modalShift) return;
    await resetShiftStatus(modalShift.id);
    setModalMode(null);
    await load();
  }

  async function handleDeleteShift() {
    if (!modalShift) return;
    await deleteShift(modalShift.id);
    setModalMode(null);
    await load();
  }

  // Notification counts
  const blocked = shifts.filter(s => s.status === 'blocked');
  const absent  = shifts.filter(s => s.status === 'absent');
  const unconfirmed = shifts.filter(s => s.status === 'scheduled' && s.date <= today);

  const selectedEmp = employees.find(e => e.id === selectedEmpId);

  return (
    <View style={styles.container}>
      <Header title="班別管理" showBack />

      {/* Employee Selector */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.empScroll} contentContainerStyle={styles.empScrollContent}>
        {employees.map(emp => (
          <TouchableOpacity
            key={emp.id}
            style={[styles.empChip, selectedEmpId === emp.id && styles.empChipActive]}
            onPress={() => selectEmployee(emp.id)}
          >
            <Text style={[styles.empChipText, selectedEmpId === emp.id && styles.empChipTextActive]}>
              {emp.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Month Navigator */}
      <View style={styles.monthNav}>
        <TouchableOpacity style={styles.navBtn} onPress={() => setPeriod(format(subMonths(new Date(period + '-01'), 1), 'yyyy-MM'))}>
          <Text style={styles.navBtnText}>◀</Text>
        </TouchableOpacity>
        <Text style={styles.monthLabel}>{year} 年 {String(mon).padStart(2,'0')} 月</Text>
        <TouchableOpacity style={styles.navBtn} onPress={() => setPeriod(format(addMonths(new Date(period + '-01'), 1), 'yyyy-MM'))}>
          <Text style={styles.navBtnText}>▶</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {/* Notification Banners */}
        {blocked.length > 0 && (
          <View style={[styles.notifBanner, { borderColor: '#FF9800' }]}>
            <Text style={[styles.notifText, { color: '#FF9800' }]}>
              ⚠ {selectedEmp?.name} 本月有 {blocked.length} 天申請請假，請查看並確認
            </Text>
            {blocked.map(s => (
              <Text key={s.id} style={styles.notifDetail}>
                · {s.date} — {s.waiter_note ?? '未填原因'}
              </Text>
            ))}
          </View>
        )}
        {unconfirmed.length > 0 && (
          <View style={[styles.notifBanner, { borderColor: COLORS.textMuted }]}>
            <Text style={[styles.notifText, { color: COLORS.textMuted }]}>
              ℹ {unconfirmed.length} 天已過去但員工尚未確認排班
            </Text>
          </View>
        )}

        {/* Calendar Grid */}
        <View style={styles.calContainer}>
          {/* Weekday headers */}
          <View style={styles.calRow}>
            {WEEKDAYS.map(d => (
              <View key={d} style={styles.calHeaderCell}>
                <Text style={styles.calHeaderText}>{d}</Text>
              </View>
            ))}
          </View>

          {/* Day cells - 7 per row */}
          {Array.from({ length: calCells.length / 7 }, (_, wi) => (
            <View key={wi} style={styles.calRow}>
              {calCells.slice(wi * 7, wi * 7 + 7).map((day, di) => {
                if (!day) return <View key={di} style={styles.calCell} />;
                const dateStr = `${period}-${String(day).padStart(2, '0')}`;
                const shift = shiftMap.get(dateStr);
                const status: ShiftStatus = shift ? (shift.status ?? 'scheduled') : 'scheduled';
                const cfg = shift ? STATUS_CONFIG[status] : null;
                const isToday = dateStr === today;
                return (
                  <TouchableOpacity
                    key={di}
                    style={[
                      styles.calCell,
                      isToday && styles.calCellToday,
                      shift && { backgroundColor: cfg!.bg, borderColor: cfg!.color + '66' },
                    ]}
                    onPress={() => openDayModal(day)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.calDayNum, isToday && { color: COLORS.primary, fontWeight: 'bold' }]}>
                      {day}
                    </Text>
                    {shift && (
                      <>
                        <Text style={[styles.calShiftLabel, { color: SHIFT_COLORS[shift.shift_type] }]}>
                          {SHIFT_LABELS[shift.shift_type]}
                        </Text>
                        <View style={[styles.calStatusDot, { backgroundColor: cfg!.color }]} />
                      </>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>

        {/* Legend */}
        <View style={styles.legend}>
          {Object.entries(STATUS_CONFIG).map(([k, v]) => (
            <View key={k} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: v.color }]} />
              <Text style={styles.legendText}>{v.label}</Text>
            </View>
          ))}
        </View>

        {/* This month's shift summary */}
        {shifts.length > 0 && (
          <View style={styles.summaryBox}>
            <Text style={styles.summaryTitle}>{selectedEmp?.name} · {period} 班表摘要</Text>
            {shifts.map(s => {
              const cfg = STATUS_CONFIG[s.status ?? 'scheduled'];
              return (
                <TouchableOpacity key={s.id} style={styles.summaryRow} onPress={() => openDayModal(parseInt(s.date.split('-')[2]))}>
                  <Text style={styles.summaryDate}>{s.date}</Text>
                  <Text style={[styles.summaryShift, { color: SHIFT_COLORS[s.shift_type] }]}>
                    {SHIFT_LABELS[s.shift_type]}班
                    {s.check_in ? ` ${s.check_in}` : ''}
                    {s.check_out ? `–${s.check_out}` : ''}
                  </Text>
                  <View style={[styles.statusBadge, { backgroundColor: cfg.bg, borderColor: cfg.color }]}>
                    <Text style={[styles.statusBadgeText, { color: cfg.color }]}>{cfg.label}</Text>
                  </View>
                  {s.status === 'blocked' && s.waiter_note && (
                    <Text style={styles.summaryNote}>請假原因: {s.waiter_note}</Text>
                  )}
                  {s.status === 'absent' && s.absence_reason && (
                    <Text style={styles.summaryNote}>缺席: {s.absence_reason}</Text>
                  )}
                  {s.confirmed_at && (
                    <Text style={styles.summaryNote}>確認時間: {s.confirmed_at.slice(0,16)}</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Modal */}
      <Modal visible={!!modalMode} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            {/* Add / Edit Shift */}
            {(modalMode === 'add' || modalMode === 'edit') && (
              <>
                <Text style={styles.modalTitle}>{modalMode === 'add' ? '新增排班' : '編輯排班'}</Text>
                <Text style={styles.modalSub}>{selectedEmp?.name} · {modalDate}</Text>

                <Text style={styles.fieldLabel}>班別</Text>
                <View style={styles.typeRow}>
                  {(['morning','evening','full'] as ShiftType[]).map(t => (
                    <TouchableOpacity
                      key={t}
                      style={[styles.typeBtn, shiftType === t && { backgroundColor: SHIFT_COLORS[t], borderColor: SHIFT_COLORS[t] }]}
                      onPress={() => setShiftType(t)}
                    >
                      <Text style={[styles.typeBtnText, shiftType === t && { color: '#fff' }]}>
                        {t === 'morning' ? '早班' : t === 'evening' ? '晚班' : '全天'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.fieldLabel}>上班時間（如 18:00）</Text>
                <TextInput style={styles.input} value={checkIn} onChangeText={setCheckIn}
                  placeholder="18:00" placeholderTextColor={COLORS.textMuted} />

                <Text style={styles.fieldLabel}>下班時間</Text>
                <TextInput style={styles.input} value={checkOut} onChangeText={setCheckOut}
                  placeholder="02:00" placeholderTextColor={COLORS.textMuted} />

                <Text style={styles.fieldLabel}>備註</Text>
                <TextInput style={styles.input} value={notes} onChangeText={setNotes}
                  placeholder="代班、特殊安排等" placeholderTextColor={COLORS.textMuted} />

                <View style={styles.modalBtns}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalMode(null)}>
                    <Text style={styles.cancelBtnText}>取消</Text>
                  </TouchableOpacity>
                  {modalMode === 'edit' && (
                    <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteShift}>
                      <Text style={styles.deleteBtnText}>刪除</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.saveBtn} onPress={handleSaveShift}>
                    <Text style={styles.saveBtnText}>儲存</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* Attendance Modal */}
            {modalMode === 'attendance' && modalShift && (
              <>
                <Text style={styles.modalTitle}>出勤確認</Text>
                <Text style={styles.modalSub}>{selectedEmp?.name} · {modalDate}</Text>

                {/* Shift info */}
                <View style={styles.shiftInfoBox}>
                  <Text style={[styles.shiftInfoType, { color: SHIFT_COLORS[modalShift.shift_type] }]}>
                    {modalShift.shift_type === 'morning' ? '早班' : modalShift.shift_type === 'evening' ? '晚班' : '全天'}
                    {modalShift.check_in ? `  ${modalShift.check_in}` : ''}
                    {modalShift.check_out ? ` – ${modalShift.check_out}` : ''}
                  </Text>
                  {(() => {
                    const cfg = STATUS_CONFIG[modalShift.status ?? 'scheduled'];
                    return (
                      <View style={[styles.statusBadge, { backgroundColor: cfg.bg, borderColor: cfg.color }]}>
                        <Text style={[styles.statusBadgeText, { color: cfg.color }]}>{cfg.label}</Text>
                      </View>
                    );
                  })()}
                  {modalShift.status === 'confirmed' && modalShift.confirmed_at && (
                    <Text style={styles.confirmedAt}>員工確認時間: {modalShift.confirmed_at.slice(0,16)}</Text>
                  )}
                  {modalShift.status === 'blocked' && (
                    <Text style={[styles.confirmedAt, { color: '#FF9800' }]}>
                      請假原因: {modalShift.waiter_note ?? '未填'}
                    </Text>
                  )}
                  {modalShift.status === 'absent' && (
                    <Text style={[styles.confirmedAt, { color: COLORS.error }]}>
                      缺席原因: {modalShift.absence_reason ?? '未填'}
                    </Text>
                  )}
                </View>

                {/* Mark absent */}
                {modalShift.status !== 'absent' && (
                  <>
                    <Text style={styles.fieldLabel}>標記為缺席（必填原因）</Text>
                    <TextInput
                      style={styles.input}
                      value={absenceReason}
                      onChangeText={v => { setAbsenceReason(v); setErrMsg(''); }}
                      placeholder="例：無故缺席、臨時請假..."
                      placeholderTextColor={COLORS.textMuted}
                    />
                    {errMsg ? <Text style={styles.errText}>{errMsg}</Text> : null}
                    <TouchableOpacity style={styles.absentBtn} onPress={handleMarkAbsent}>
                      <Text style={styles.absentBtnText}>✗ 標記為缺席</Text>
                    </TouchableOpacity>
                  </>
                )}

                {modalShift.status === 'absent' && (
                  <TouchableOpacity style={styles.resetBtn} onPress={handleMarkPresent}>
                    <Text style={styles.resetBtnText}>↺ 還原為已排班</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity style={[styles.cancelBtn, { marginTop: 10 }]} onPress={() => setModalMode(null)}>
                  <Text style={styles.cancelBtnText}>關閉</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1 },

  empScroll: { maxHeight: 52, backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  empScrollContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 8, flexDirection: 'row' },
  empChip: {
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6,
    backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border,
  },
  empChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  empChipText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  empChipTextActive: { color: '#fff' },

  monthNav: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card,
    paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  navBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.border,
  },
  navBtnText: { color: COLORS.text, fontSize: 14 },
  monthLabel: { flex: 1, color: COLORS.text, fontSize: 17, fontWeight: 'bold', textAlign: 'center' },

  notifBanner: {
    margin: 12, borderRadius: 10, padding: 12,
    borderWidth: 1, backgroundColor: '#1a1a00',
  },
  notifText: { fontWeight: '700', fontSize: 13, marginBottom: 4 },
  notifDetail: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },

  calContainer: { padding: 10 },
  calRow: { flexDirection: 'row' },
  calHeaderCell: { width: '14.28%', alignItems: 'center', paddingVertical: 6 },
  calHeaderText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  calCell: {
    width: '14.28%', minHeight: 54, alignItems: 'center', justifyContent: 'center',
    borderRadius: 8, borderWidth: 1, borderColor: 'transparent', padding: 2,
  },
  calCellToday: { borderColor: COLORS.primary + '88', borderWidth: 1 },
  calDayNum: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  calShiftLabel: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  calStatusDot: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },

  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 14, paddingBottom: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { color: COLORS.textMuted, fontSize: 11 },

  summaryBox: {
    margin: 12, backgroundColor: COLORS.card, borderRadius: 12,
    padding: 14, borderWidth: 1, borderColor: COLORS.border,
  },
  summaryTitle: { color: COLORS.text, fontWeight: 'bold', fontSize: 14, marginBottom: 10 },
  summaryRow: {
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.border, gap: 4,
  },
  summaryDate: { color: COLORS.textSecondary, fontSize: 12 },
  summaryShift: { fontSize: 14, fontWeight: '600' },
  summaryNote: { color: COLORS.textMuted, fontSize: 11 },
  statusBadge: {
    alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2,
    borderWidth: 1, marginTop: 2,
  },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },

  overlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'flex-end' },
  modalBox: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, padding: 24, paddingBottom: 36,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: 'bold', marginBottom: 4 },
  modalSub: { color: COLORS.textMuted, fontSize: 13, marginBottom: 14 },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 12, marginBottom: 5 },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeBtn: {
    flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10,
    paddingVertical: 10, alignItems: 'center', backgroundColor: COLORS.card,
  },
  typeBtnText: { color: COLORS.textSecondary, fontWeight: '700', fontSize: 14 },
  input: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 11,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 14,
  },
  errText: { color: COLORS.error, fontSize: 12, marginTop: 4 },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  cancelBtnText: { color: COLORS.textSecondary, fontWeight: 'bold', fontSize: 15 },
  deleteBtn: {
    flex: 1, backgroundColor: '#2a0000', borderRadius: 12, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.error,
  },
  deleteBtnText: { color: COLORS.error, fontWeight: 'bold', fontSize: 15 },
  saveBtn: { flex: 2, backgroundColor: COLORS.primary, borderRadius: 12, padding: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  shiftInfoBox: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12, gap: 6,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  shiftInfoType: { fontSize: 16, fontWeight: 'bold' },
  confirmedAt: { color: COLORS.textMuted, fontSize: 12 },
  absentBtn: {
    backgroundColor: '#2a0a0a', borderRadius: 10, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.error, marginTop: 8,
  },
  absentBtnText: { color: COLORS.error, fontWeight: 'bold', fontSize: 14 },
  resetBtn: {
    backgroundColor: '#1a2a1a', borderRadius: 10, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.success, marginTop: 8,
  },
  resetBtnText: { color: COLORS.success, fontWeight: 'bold', fontSize: 14 },
});
