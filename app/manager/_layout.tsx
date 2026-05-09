import { Stack } from 'expo-router';
import { COLORS } from '../../src/utils/colors';

export default function ManagerLayout() {
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: COLORS.surface },
      headerTintColor: COLORS.text,
      contentStyle: { backgroundColor: COLORS.bg },
    }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="reconcile" options={{ headerShown: false }} />
      <Stack.Screen name="anomalies" options={{ headerShown: false }} />
    </Stack>
  );
}
