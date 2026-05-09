import { Stack } from 'expo-router';
import { COLORS } from '../../src/utils/colors';

export default function AdminLayout() {
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: COLORS.surface },
      headerTintColor: COLORS.text,
      contentStyle: { backgroundColor: COLORS.bg },
    }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="employees" options={{ headerShown: false }} />
      <Stack.Screen name="drinks" options={{ headerShown: false }} />
      <Stack.Screen name="bonus" options={{ headerShown: false }} />
    </Stack>
  );
}
