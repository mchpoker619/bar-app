import { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { useStore } from '../src/store/useStore';

export default function Index() {
  const currentEmployee = useStore((s) => s.currentEmployee);

  if (!currentEmployee) {
    return <Redirect href="/login" />;
  }

  const role = currentEmployee.role;
  if (role === 'waiter') return <Redirect href="/waiter" />;
  if (role === 'bartender') return <Redirect href="/bartender" />;
  if (role === 'manager') return <Redirect href="/manager" />;
  if (role === 'accountant') return <Redirect href="/accountant" />;
  if (role === 'admin') return <Redirect href="/admin" />;

  return <Redirect href="/login" />;
}
