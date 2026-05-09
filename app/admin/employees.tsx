import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, RefreshControl,
} from 'react-native';
import { getAllEmployees, createEmployee, updateEmployee } from '../../src/services/database';
import Header from '../../src/components/Header';
import { COLORS, ROLE_COLORS, ROLE_LABELS } from '../../src/utils/colors';
import type { Employee, EmployeeRole } from '../../src/types';

const ROLES: EmployeeRole[] = ['waiter', 'bartender', 'manager', 'accountant', 'admin'];

export default function EmployeesScreen() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<EmployeeRole>('waiter');
  const [pin, setPin] = useState('');
  const [active, setActive] = useState(1);
  const [errMsg, setErrMsg] = useState('');

  const load = useCallback(async () => {
    const data = await getAllEmployees();
    setEmployees(data);
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  function openNew() {
    setEditing(null);
    setName(''); setRole('waiter'); setPin(''); setActive(1); setErrMsg('');
    setModal(true);
  }

  function openEdit(emp: Employee) {
    setEditing(emp);
    setName(emp.name); setRole(emp.role); setPin(emp.pin); setActive(emp.active); setErrMsg('');
    setModal(true);
  }

  async function handleSave() {
    if (!name.trim()) { setErrMsg('請輸入姓名'); return; }
    if (pin.length !== 4) { setErrMsg('PIN 碼必須是 4 位數字'); return; }
    setErrMsg('');

    if (editing) {
      await updateEmployee(editing.id, name, role, pin, active);
    } else {
      await createEmployee(name, role, pin);
    }
    setModal(false);
    await load();
  }

  const grouped = ROLES.reduce((acc, r) => {
    acc[r] = employees.filter(e => e.role === r);
    return acc;
  }, {} as Record<string, Employee[]>);

  return (
    <View style={styles.container}>
      <Header
        title="員工管理"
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
        {ROLES.map(r => (
          grouped[r].length > 0 && (
            <View key={r}>
              <View style={[styles.roleHeader, { backgroundColor: ROLE_COLORS[r] + '22' }]}>
                <View style={[styles.roleDot, { backgroundColor: ROLE_COLORS[r] }]} />
                <Text style={[styles.roleLabel, { color: ROLE_COLORS[r] }]}>
                  {ROLE_LABELS[r]} ({grouped[r].length})
                </Text>
              </View>
              {grouped[r].map(emp => (
                <TouchableOpacity
                  key={emp.id}
                  style={[styles.empCard, !emp.active && styles.empCardInactive]}
                  onPress={() => openEdit(emp)}
                >
                  <View style={[styles.empAvatar, { backgroundColor: ROLE_COLORS[emp.role] }]}>
                    <Text style={styles.empAvatarText}>{emp.name.charAt(0)}</Text>
                  </View>
                  <View style={styles.empInfo}>
                    <Text style={[styles.empName, !emp.active && styles.empNameInactive]}>
                      {emp.name}
                      {!emp.active && ' (已停用)'}
                    </Text>
                    <Text style={styles.empPin}>PIN: {'•'.repeat(emp.pin.length)}</Text>
                  </View>
                  <Text style={styles.editHint}>編輯 →</Text>
                </TouchableOpacity>
              ))}
            </View>
          )
        ))}
        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={modal} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>{editing ? '編輯員工' : '新增員工'}</Text>

            <Text style={styles.fieldLabel}>姓名</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="員工姓名"
              placeholderTextColor={COLORS.textMuted}
            />

            <Text style={styles.fieldLabel}>職位</Text>
            <View style={styles.roleRow}>
              {ROLES.map(r => (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleChip, role === r && { backgroundColor: ROLE_COLORS[r], borderColor: ROLE_COLORS[r] }]}
                  onPress={() => setRole(r)}
                >
                  <Text style={[styles.roleChipText, role === r && { color: '#fff' }]}>
                    {ROLE_LABELS[r]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>PIN 碼（4位數字）</Text>
            <TextInput
              style={styles.input}
              value={pin}
              onChangeText={setPin}
              placeholder="請輸入 4 位 PIN 碼"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
              secureTextEntry
              maxLength={4}
            />

            {editing && (
              <>
                <Text style={styles.fieldLabel}>狀態</Text>
                <View style={styles.roleRow}>
                  <TouchableOpacity
                    style={[styles.roleChip, active === 1 && { backgroundColor: COLORS.success, borderColor: COLORS.success }]}
                    onPress={() => setActive(1)}
                  >
                    <Text style={[styles.roleChipText, active === 1 && { color: '#fff' }]}>啟用</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.roleChip, active === 0 && { backgroundColor: COLORS.error, borderColor: COLORS.error }]}
                    onPress={() => setActive(0)}
                  >
                    <Text style={[styles.roleChipText, active === 0 && { color: '#fff' }]}>停用</Text>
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
  addBtn: {
    backgroundColor: COLORS.primary, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 6,
  },
  addBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  roleHeader: {
    flexDirection: 'row', alignItems: 'center',
    padding: 10, borderRadius: 8, marginBottom: 8, marginTop: 8,
  },
  roleDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  roleLabel: { fontWeight: 'bold', fontSize: 14 },
  empCard: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    flexDirection: 'row', alignItems: 'center',
    marginBottom: 8, borderWidth: 1, borderColor: COLORS.border,
  },
  empCardInactive: { opacity: 0.5 },
  empAvatar: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  empAvatarText: { color: '#fff', fontWeight: 'bold', fontSize: 18 },
  empInfo: { flex: 1 },
  empName: { color: COLORS.text, fontSize: 15, fontWeight: 'bold' },
  empNameInactive: { color: COLORS.textMuted },
  empPin: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  editHint: { color: COLORS.primary, fontSize: 13 },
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
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roleChip: {
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 6, backgroundColor: COLORS.card,
  },
  roleChipText: { color: COLORS.textSecondary, fontSize: 12 },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 20 },
  cancelBtn: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  cancelBtnText: { color: COLORS.textSecondary, fontWeight: 'bold' },
  saveBtn: { flex: 2, backgroundColor: COLORS.primary, borderRadius: 10, padding: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  errText: { color: COLORS.error, fontSize: 12, marginTop: 10 },
});
