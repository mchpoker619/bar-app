import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../store/useStore';
import { COLORS, ROLE_COLORS, ROLE_LABELS } from '../utils/colors';

interface Props {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightAction?: React.ReactNode;
}

export default function Header({ title, subtitle, showBack, rightAction }: Props) {
  const router = useRouter();
  const currentEmployee = useStore((s) => s.currentEmployee);
  const logout = useStore((s) => s.logout);
  const roleColor = currentEmployee ? ROLE_COLORS[currentEmployee.role] : COLORS.primary;

  return (
    <View style={styles.container}>
      <View style={styles.left}>
        {showBack && (
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Text style={styles.backText}>←</Text>
          </TouchableOpacity>
        )}
        <View>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      <View style={styles.right}>
        {rightAction}
        {currentEmployee && (
          <TouchableOpacity
            style={[styles.badge, { borderColor: roleColor }]}
            onPress={() => { logout(); router.replace('/login'); }}
          >
            <Text style={[styles.badgeName, { color: roleColor }]}>{currentEmployee.name}</Text>
            <Text style={styles.badgeRole}>登出</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  left: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  backBtn: { marginRight: 10, padding: 4 },
  backText: { color: COLORS.primary, fontSize: 22 },
  title: { color: COLORS.text, fontSize: 20, fontWeight: 'bold' },
  subtitle: { color: COLORS.textMuted, fontSize: 12 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: {
    borderWidth: 1, borderRadius: 16,
    paddingHorizontal: 10, paddingVertical: 4,
    alignItems: 'center',
  },
  badgeName: { fontSize: 12, fontWeight: 'bold' },
  badgeRole: { fontSize: 10, color: COLORS.textMuted },
});
