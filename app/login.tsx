import { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Vibration, Platform, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { loginEmployee } from '../src/services/database';
import { useStore } from '../src/store/useStore';
import { COLORS, ROLE_COLORS, ROLE_LABELS } from '../src/utils/colors';

const NUMPAD = [
  ['1','2','3'],
  ['4','5','6'],
  ['7','8','9'],
  ['C','0','⌫'],
];

export default function LoginScreen() {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const setCurrentEmployee = useStore((s) => s.setCurrentEmployee);

  function handleKey(key: string) {
    setError('');
    if (key === 'C') { setPin(''); return; }
    if (key === '⌫') { setPin(p => p.slice(0,-1)); return; }
    if (pin.length >= 4) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 4) {
      handleLogin(next);
    }
  }

  async function handleLogin(p: string) {
    setLoading(true);
    try {
      const emp = await loginEmployee(p);
      if (!emp) {
        if (Platform.OS !== 'web') Vibration.vibrate(200);
        setError('PIN 碼錯誤，請重試');
        setPin('');
      } else {
        setCurrentEmployee(emp);
        const role = emp.role;
        if (role === 'waiter') router.replace('/waiter');
        else if (role === 'bartender') router.replace('/bartender');
        else if (role === 'manager') router.replace('/manager');
        else if (role === 'accountant') router.replace('/accountant');
        else router.replace('/admin');
      }
    } catch(e) {
      setError('系統錯誤，請重試');
      setPin('');
    } finally {
      setLoading(false);
    }
  }

  const dots = Array(4).fill(0).map((_, i) => (
    <View
      key={i}
      style={[
        styles.dot,
        i < pin.length && styles.dotFilled,
      ]}
    />
  ));

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>酒吧管理系統</Text>
        <Text style={styles.subtitle}>Bar Management System</Text>
      </View>

      <View style={styles.pinBox}>
        <Text style={styles.pinLabel}>請輸入 PIN 碼登入</Text>
        <View style={styles.dotsRow}>{dots}</View>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </View>

      <View style={styles.numpad}>
        {NUMPAD.map((row, ri) => (
          <View key={ri} style={styles.numRow}>
            {row.map((key) => (
              <TouchableOpacity
                key={key}
                style={[
                  styles.key,
                  key === 'C' && styles.keyRed,
                  key === '⌫' && styles.keyGray,
                ]}
                onPress={() => handleKey(key)}
                disabled={loading}
              >
                <Text style={styles.keyText}>{key}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>

      <View style={styles.hintBox}>
        <Text style={styles.hintTitle}>測試帳號</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {[
            { role: 'admin', pin: '0000' },
            { role: 'waiter', pin: '1111' },
            { role: 'bartender', pin: '3333' },
            { role: 'manager', pin: '4444' },
            { role: 'accountant', pin: '5555' },
          ].map(({ role, pin: p }) => (
            <TouchableOpacity
              key={role}
              style={[styles.hintChip, { borderColor: ROLE_COLORS[role] }]}
              onPress={() => { setPin(''); handleLogin(p); }}
            >
              <Text style={[styles.hintChipText, { color: ROLE_COLORS[role] }]}>
                {ROLE_LABELS[role]} ({p})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  header: { alignItems: 'center', marginBottom: 32 },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.text,
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  pinBox: { alignItems: 'center', marginBottom: 32 },
  pinLabel: { color: COLORS.textSecondary, fontSize: 16, marginBottom: 16 },
  dotsRow: { flexDirection: 'row', gap: 12 },
  dot: {
    width: 16, height: 16, borderRadius: 8,
    borderWidth: 2, borderColor: COLORS.textMuted,
  },
  dotFilled: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  errorText: { color: COLORS.error, marginTop: 12, fontSize: 14 },
  numpad: { gap: 12, marginBottom: 32 },
  numRow: { flexDirection: 'row', gap: 12 },
  key: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: COLORS.card,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: COLORS.border,
  },
  keyRed: { backgroundColor: '#4a0000' },
  keyGray: { backgroundColor: '#1a1a2a' },
  keyText: { color: COLORS.text, fontSize: 24, fontWeight: '600' },
  hintBox: { alignItems: 'center' },
  hintTitle: { color: COLORS.textMuted, fontSize: 12, marginBottom: 8 },
  hintChip: {
    borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6,
    marginHorizontal: 4,
  },
  hintChipText: { fontSize: 12, fontWeight: '600' },
});
