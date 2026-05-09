import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store/useStore';
import Header from '../../src/components/Header';
import { COLORS } from '../../src/utils/colors';

const MENU = [
  { icon: '📋', label: '每日報表', sub: '今日對帳、業績、日結', route: '/manager/reconcile' },
  { icon: '📊', label: '月度業績', sub: '月報與獎金計算', route: '/accountant' },
  { icon: '⚠️', label: '異常統計', sub: '各員工異常數量與原因分析', route: '/admin/anomaly-stats' },
  { icon: '👥', label: '員工管理', sub: '新增、編輯、停用員工', route: '/admin/employees' },
  { icon: '🗓️', label: '班別管理', sub: '排班記錄與出勤管理', route: '/admin/shifts' },
  { icon: '🍹', label: '酒款管理', sub: '設定 A/B/C 款售價與獎金', route: '/admin/drinks' },
  { icon: '🎯', label: '獎金公式管理', sub: '設定業績分紅與獎金規則', route: '/admin/bonus' },
];

export default function AdminHome() {
  const router = useRouter();
  const currentEmployee = useStore((s) => s.currentEmployee);

  return (
    <View style={styles.container}>
      <Header title="後台管理" subtitle={currentEmployee?.name} />
      <ScrollView style={styles.scroll}>
        <Text style={styles.welcome}>歡迎，{currentEmployee?.name}</Text>
        <Text style={styles.sub}>您有完整的系統管理權限</Text>

        {MENU.map(item => (
          <TouchableOpacity
            key={item.route}
            style={styles.menuCard}
            onPress={() => router.push(item.route as any)}
          >
            <Text style={styles.menuIcon}>{item.icon}</Text>
            <View style={styles.menuText}>
              <Text style={styles.menuLabel}>{item.label}</Text>
              <Text style={styles.menuSub}>{item.sub}</Text>
            </View>
            <Text style={styles.menuArrow}>→</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1, padding: 20 },
  welcome: { color: COLORS.text, fontSize: 24, fontWeight: 'bold', marginBottom: 4 },
  sub: { color: COLORS.textMuted, fontSize: 14, marginBottom: 24 },
  menuCard: {
    backgroundColor: COLORS.card, borderRadius: 14, padding: 18,
    flexDirection: 'row', alignItems: 'center',
    marginBottom: 12, borderWidth: 1, borderColor: COLORS.border,
  },
  menuIcon: { fontSize: 28, marginRight: 14 },
  menuText: { flex: 1 },
  menuLabel: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  menuSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  menuArrow: { color: COLORS.primary, fontSize: 20 },
});
