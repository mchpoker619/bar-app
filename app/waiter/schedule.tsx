import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, RefreshControl,
} from 'react-native';
import { format, addMonths, subMonths, getDaysInMonth, getDay } from 'date-fns';
import { useStore } from '../../src/store/useStore';
import {
  getShiftsForEmployee, confirmShift, waiterBlockDay, resetShiftStatus,
} from '../../src/services/database';
import Header from '../../src/components/Header';
import { COLORS } from '../../src/utils/colors';
import type { Shift, ShiftType, ShiftStatus } from '../../src/types';

const SHIFT_LABELS: Record<ShiftType, string> = { morning: '早班', evening: '晚班', full: '全天' };
const SHIFT_COLORS: Record<ShiftType, string> = {
  morning: '#2196F3', evening: '#9C27B0', full: '#FF9800',
};
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const todayStr = format(new Date(), 'yyyy-MM-dd');

function buildCalendar(year: number, month: number) {
  const daysInMonth = getDaysInMonth(new Date(year, month - 1, 1));
  const firstWeekDay = (getDay(new Date(year, month - 1, 1)) + 6) % 7;
  const cells: (number | null)[] = Array(firstWeekDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

type ActionModal = { shift: Shift | null; date: string };

export default function WaiterScheduleScreen() {
  const { currentEmployee } = useStore();
  const [period, setPeriod] = useState(format(new Date(), 'yyyy-MM'));
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [actionModal, setActionModal] = useState<ActionModal | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [year, mon] = period.split('-').map(Number);
  const calCells = buildCalendar(year, mon);

  const load = useCallback(async () => {
    if (!currentEmployee) return;
    const s = await getShiftsForEmployee(currentEmployee.id, period);
    setShifts(s);
  }, [currentEmployee, period]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const shiftMap = new Map(shifts.map(s => [s.date, s]));

  const todayShift = shiftMap.get(todayStr);
  const pendingCount = shifts.filter(s => s.status === 'scheduled' && s.date >= todayStr).length;
  const blockedCount = shifts.filter(s => s.status === 'blocked').length;

  function openDay(day: number) {
    const dateStr = `${period}-${String(day).padStart(2, '0')}`;
    const shift = shiftMap.get(dateStr);
    setBlockReason('');
    setErrMsg('');
    setSuccessMsg('');
    setActionModal({ shift: shift ?? null, date: dateStr });
  }

  async function handleConfirm() {
    if (!actionModal?.shift) return;
    await confirmShift(actionModal.shift.id);
    setSuccessMsg('已確認收到排班！');
    await load();
    setTimeout(() => { setActionModal(null); setSuccessMsg(''); }, 1500);
  }

  async function handleBlock() {
    if (!currentEmployee || !actionModal) return;
    if (!blockReason.trim()) { setErrMsg('請填寫無法出席原因'); return; }
    await waiterBlockDay(currentEmployee.id, actionModal.date, blockReason.trim());
    setSuccessMsg('請假申請已送出，等待主管確認');
    await load();
    setTimeout(() => { setActionModal(null); setSuccessMsg(''); }, 1800);
  }

  async function handleCancelBlock() {
    if (!actionModal?.shift) return;
    await resetShiftStatus(actionModal.shift.id);
    await load();
    setActionModal(null);
  }

  function cellStatusStyle(shift?: Shift): { bg: string; border: string } | null {
    if (!shift) return null;
    const s = shift.status ?? 'scheduled';
    if (s === 'confirmed') return { bg: '#0a2a10', border: '#4CAF50' };
    if (s === 'blocked')   return { bg: '#2a1a00', border: '#FF9800' };
    if (s === 'absent')    return { bg: '#2a0a0a', border: '#F44336' };
    return { bg: '#1a2a3a', border: '#2196F3' };
  }

  function cellIcon(shift?: Shift): string {
    if (!shift) return '';
    const s = shift.status ?? 'scheduled';
    if (s === 'confirmed') return '✓';
    if (s === 'blocked')   return '✗';
    if (s === 'absent')    return '!';
    return '•';
  }

  function cellIconColor(shift?: Shift): string {
    if (!shift) return COLORS.textMuted;
    const s = shift.status ?? 'scheduled';
    if (s === 'confirmed') return '#4CAF50';
    if (s === 'blocked')   return '#FF9800';
    if (s === 'absent')    return '#F44336';
    return '#2196F3';
  }

  return (
    <View style={styles.container}>
      <Header title="我的排班" showBack />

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
        {/* Today's shift banner */}
        {todayShift ? (
          <View style={[styles.todayBanner, todayShift.status === 'confirmed' && { borderColor: '#4CAF50' }]}>
            <Text style={styles.todayTitle}>今日班別</Text>
            <Text style={[styles.todayShift, { color: SHIFT_COLORS[todayShift.shift_type] }]}>
              {SHIFT_LABELS[todayShift.shift_type]}
              {todayShift.check_in ? `  ${todayShift.check_in}` : ''}
              {todayShift.check_out ? ` – ${todayShift.check_out}` : ''}
            </Text>
            {todayShift.status === 'confirmed' ? (
              <Text style={styles.confirmedLabel}>✓ 已確認</Text>
            ) : todayShift.status === 'blocked' ? (
              <Text style={[styles.confirmedLabel, { color: '#FF9800' }]}>✗ 已申請請假</Text>
            ) : (
              <TouchableOpacity style={styles.confirmTodayBtn} onPress={() => openDay(parseInt(todayStr.split('-')[2]))}>
                <Text style={styles.confirmTodayBtnText}>點此確認今日排班</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          period === format(new Date(), 'yyyy-MM') && (
            <View style={styles.noTodayBanner}>
              <Text style={styles.noTodayText}>今日無排班</Text>
            </View>
          )
        )}

        {/* Pending confirmation notice */}
        {pendingCount > 0 && (
          <View style={styles.pendingBanner}>
            <Text style={styles.pendingText}>⏳ 有 {pendingCount} 天排班尚未確認，點擊日期確認或申請請假</Text>
          </View>
        )}

        {/* Calendar Grid */}
        <View style={styles.calContainer}>
          <View style={styles.calRow}>
            {WEEKDAYS.map(d => (
              <View key={d} style={styles.calHeaderCell}>
                <Text style={styles.calHeaderText}>{d}</Text>
              </View>
            ))}
          </View>
          {Array.from({ length: calCells.length / 7 }, (_, wi) => (
            <View key={wi} style={styles.calRow}>
              {calCells.slice(wi * 7, wi * 7 + 7).map((day, di) => {
                if (!day) return <View key={di} style={styles.calCell} />;
                const dateStr = `${period}-${String(day).padStart(2, '0')}`;
                const shift = shiftMap.get(dateStr);
                const sStyle = cellStatusStyle(shift);
                const isToday = dateStr === todayStr;
                return (
                  <TouchableOpacity
                    key={di}
                    style={[
                      styles.calCell,
                      isToday && styles.calCellToday,
                      sStyle && { backgroundColor: sStyle.bg, borderColor: sStyle.border },
                    ]}
                    onPress={() => openDay(day)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.calDayNum, isToday && { color: COLORS.primary, fontWeight: 'bold' }]}>
                      {day}
                    </Text>
                    {shift && (
                      <>
                        <Text style={[styles.calShiftAbbr, { color: SHIFT_COLORS[shift.shift_type] }]}>
                          {shift.shift_type === 'morning' ? '早' : shift.shift_type === 'evening' ? '晚' : '全'}
                        </Text>
                        <Text style={[styles.calIcon, { color: cellIconColor(shift) }]}>
                          {cellIcon(shift)}
                        </Text>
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
          {[
            { color: '#2196F3', label: '待確認' },
            { color: '#4CAF50', label: '已確認' },
            { color: '#FF9800', label: '請假申請' },
            { color: '#F44336', label: '缺席' },
          ].map(item => (
            <View key={item.label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: item.color }]} />
              <Text style={styles.legendText}>{item.label}</Text>
            </View>
          ))}
        </View>

        {/* Shift list */}
        {shifts.length > 0 && (
          <View style={styles.listBox}>
            <Text style={styles.listTitle}>{period} 班表</Text>
            {shifts.map(s => {
              const sStyle = cellStatusStyle(s);
              return (
                <TouchableOpacity
                  key={s.id}
                  style={styles.listRow}
                  onPress={() => openDay(parseInt(s.date.split('-')[2]))}
                >
                  <Text style={styles.listDate}>{s.date}</Text>
                  <Text style={[styles.listShift, { color: SHIFT_COLORS[s.shift_type] }]}>
                    {SHIFT_LABELS[s.shift_type]}
                    {s.check_in ? ` ${s.check_in}` : ''}
                    {s.check_out ? `–${s.check_out}` : ''}
                  </Text>
                  <View style={[styles.badge, sStyle && { backgroundColor: sStyle.bg, borderColor: sStyle.border }]}>
                    <Text style={[styles.badgeText, { color: sStyle?.border ?? COLORS.textMuted }]}>
                      {cellIcon(s)} {s.status === 'confirmed' ? '已確認' : s.status === 'blocked' ? '請假中' : s.status === 'absent' ? '缺席' : '待確認'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Action Modal */}
      <Modal visible={!!actionModal} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            {actionModal && (
              <>
                <Text style={styles.modalTitle}>{actionModal.date}</Text>
                {actionModal.shift ? (
                  <>
                    <Text style={[styles.modalShiftInfo, { color: SHIFT_COLORS[actionModal.shift.shift_type] }]}>
                      {SHIFT_LABELS[actionModal.shift.shift_type]}
                      {actionModal.shift.check_in ? `  ${actionModal.shift.check_in}` : ''}
                      {actionModal.shift.check_out ? ` – ${actionModal.shift.check_out}` : ''}
                    </Text>
                    {actionModal.shift.notes ? (
                      <Text style={styles.modalNotes}>備註: {actionModal.shift.notes}</Text>
                    ) : null}

                    {successMsg ? (
                      <View style={styles.successBanner}>
                        <Text style={styles.successText}>{successMsg}</Text>
                      </View>
                    ) : null}

                    {actionModal.shift.status === 'confirmed' && (
                      <View style={styles.confirmedBox}>
                        <Text style={styles.confirmedBoxText}>✓ 已確認排班</Text>
                        {actionModal.shift.confirmed_at && (
                          <Text style={styles.confirmedBoxSub}>確認時間: {actionModal.shift.confirmed_at.slice(0,16)}</Text>
                        )}
                      </View>
                    )}

                    {actionModal.shift.status === 'blocked' && (
                      <View style={styles.blockedBox}>
                        <Text style={styles.blockedBoxText}>✗ 已申請請假</Text>
                        <Text style={styles.blockedBoxSub}>原因: {actionModal.shift.waiter_note ?? '未填'}</Text>
                        <TouchableOpacity style={styles.cancelBlockBtn} onPress={handleCancelBlock}>
                          <Text style={styles.cancelBlockBtnText}>取消請假申請</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {actionModal.shift.status === 'absent' && (
                      <View style={[styles.blockedBox, { borderColor: COLORS.error }]}>
                        <Text style={[styles.blockedBoxText, { color: COLORS.error }]}>! 主管標記缺席</Text>
                        <Text style={styles.blockedBoxSub}>原因: {actionModal.shift.absence_reason ?? '未填'}</Text>
                      </View>
                    )}

                    {actionModal.shift.status === 'scheduled' && !successMsg && (
                      <>
                        <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
                          <Text style={styles.confirmBtnText}>✓ 確認收到排班，我會準時上班</Text>
                        </TouchableOpacity>

                        <Text style={styles.orLabel}>— 或 —</Text>

                        <Text style={styles.blockLabel}>無法出席原因</Text>
                        <TextInput
                          style={styles.input}
                          value={blockReason}
                          onChangeText={v => { setBlockReason(v); setErrMsg(''); }}
                          placeholder="請說明原因（生病、家事、交通...）"
                          placeholderTextColor={COLORS.textMuted}
                          multiline
                        />
                        {errMsg ? <Text style={styles.errText}>{errMsg}</Text> : null}
                        <TouchableOpacity style={styles.blockBtn} onPress={handleBlock}>
                          <Text style={styles.blockBtnText}>✗ 申請請假（無法出席）</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </>
                ) : (
                  <Text style={styles.noShiftText}>此日期無排班安排</Text>
                )}

                <TouchableOpacity style={[styles.closeBtn, { marginTop: 14 }]} onPress={() => setActionModal(null)}>
                  <Text style={styles.closeBtnText}>關閉</Text>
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

  todayBanner: {
    margin: 12, backgroundColor: '#0a2a1a', borderRadius: 12, padding: 16,
    borderWidth: 2, borderColor: COLORS.primary,
  },
  todayTitle: { color: COLORS.textMuted, fontSize: 12, marginBottom: 4 },
  todayShift: { fontSize: 20, fontWeight: 'bold', marginBottom: 8 },
  confirmedLabel: { color: '#4CAF50', fontWeight: '700', fontSize: 14 },
  confirmTodayBtn: {
    backgroundColor: COLORS.primary, borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 4,
  },
  confirmTodayBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  noTodayBanner: {
    margin: 12, backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  noTodayText: { color: COLORS.textMuted, fontSize: 14 },

  pendingBanner: {
    marginHorizontal: 12, marginBottom: 6, backgroundColor: '#1a1a2a',
    borderRadius: 10, padding: 10, borderWidth: 1, borderColor: COLORS.primary + '66',
  },
  pendingText: { color: COLORS.primary, fontSize: 13 },

  calContainer: { padding: 10 },
  calRow: { flexDirection: 'row' },
  calHeaderCell: { width: '14.28%', alignItems: 'center', paddingVertical: 6 },
  calHeaderText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  calCell: {
    width: '14.28%', minHeight: 54, alignItems: 'center', justifyContent: 'center',
    borderRadius: 8, borderWidth: 1, borderColor: 'transparent', padding: 2,
  },
  calCellToday: { borderColor: COLORS.primary + '88' },
  calDayNum: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  calShiftAbbr: { fontSize: 10, fontWeight: '700', marginTop: 1 },
  calIcon: { fontSize: 12, fontWeight: 'bold', marginTop: 1 },

  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 14, paddingBottom: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: COLORS.textMuted, fontSize: 11 },

  listBox: {
    margin: 12, backgroundColor: COLORS.card, borderRadius: 12,
    padding: 14, borderWidth: 1, borderColor: COLORS.border,
  },
  listTitle: { color: COLORS.text, fontWeight: 'bold', fontSize: 14, marginBottom: 10 },
  listRow: {
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.border,
    flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap',
  },
  listDate: { color: COLORS.textSecondary, fontSize: 12, width: 90 },
  listShift: { fontSize: 13, fontWeight: '600', flex: 1 },
  badge: {
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg,
  },
  badgeText: { fontSize: 11, fontWeight: '600' },

  overlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'flex-end' },
  modalBox: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, padding: 24, paddingBottom: 36,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  modalShiftInfo: { fontSize: 20, fontWeight: 'bold', marginBottom: 4 },
  modalNotes: { color: COLORS.textMuted, fontSize: 13, marginBottom: 12 },

  successBanner: {
    backgroundColor: '#0a2a10', borderRadius: 10, padding: 12,
    borderWidth: 1, borderColor: '#4CAF50', marginBottom: 12, alignItems: 'center',
  },
  successText: { color: '#4CAF50', fontWeight: 'bold', fontSize: 15 },

  confirmedBox: {
    backgroundColor: '#0a2a10', borderRadius: 10, padding: 14,
    borderWidth: 1, borderColor: '#4CAF50', marginBottom: 12,
  },
  confirmedBoxText: { color: '#4CAF50', fontWeight: 'bold', fontSize: 16 },
  confirmedBoxSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 4 },

  blockedBox: {
    backgroundColor: '#2a1a00', borderRadius: 10, padding: 14,
    borderWidth: 1, borderColor: '#FF9800', marginBottom: 12,
  },
  blockedBoxText: { color: '#FF9800', fontWeight: 'bold', fontSize: 16 },
  blockedBoxSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 4 },
  cancelBlockBtn: {
    backgroundColor: COLORS.card, borderRadius: 8, padding: 10,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, marginTop: 10,
  },
  cancelBlockBtnText: { color: COLORS.textSecondary, fontSize: 13 },

  confirmBtn: {
    backgroundColor: '#0a2a10', borderRadius: 12, padding: 16,
    alignItems: 'center', borderWidth: 2, borderColor: '#4CAF50', marginBottom: 12,
  },
  confirmBtnText: { color: '#4CAF50', fontWeight: 'bold', fontSize: 15 },
  orLabel: { color: COLORS.textMuted, textAlign: 'center', marginVertical: 8, fontSize: 13 },
  blockLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 11,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 14, minHeight: 60,
    textAlignVertical: 'top',
  },
  errText: { color: COLORS.error, fontSize: 12, marginTop: 4, marginBottom: 4 },
  blockBtn: {
    backgroundColor: '#2a1a00', borderRadius: 12, padding: 16,
    alignItems: 'center', borderWidth: 1, borderColor: '#FF9800', marginTop: 8,
  },
  blockBtnText: { color: '#FF9800', fontWeight: 'bold', fontSize: 15 },
  noShiftText: { color: COLORS.textMuted, fontSize: 15, textAlign: 'center', padding: 20 },
  closeBtn: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  closeBtnText: { color: COLORS.textSecondary, fontWeight: 'bold', fontSize: 15 },
});
