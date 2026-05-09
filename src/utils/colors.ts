export const COLORS = {
  bg: '#0d0d1a',
  surface: '#1a1a2e',
  card: '#16213e',
  cardHover: '#1f2f4e',
  primary: '#7c4dff',
  primaryLight: '#ae82ff',
  accent: '#ff6d00',
  success: '#00c853',
  warning: '#ffd600',
  error: '#ff1744',
  text: '#ffffff',
  textSecondary: '#b0b0c0',
  textMuted: '#6060a0',
  border: '#2a2a4a',
  waiter: '#2196F3',
  bartender: '#FF9800',
  manager: '#9C27B0',
  accountant: '#009688',
  admin: '#F44336',
};

export const ROLE_COLORS: Record<string, string> = {
  waiter: COLORS.waiter,
  bartender: COLORS.bartender,
  manager: COLORS.manager,
  accountant: COLORS.accountant,
  admin: COLORS.admin,
};

export const ROLE_LABELS: Record<string, string> = {
  waiter: '服務生',
  bartender: '調酒師',
  manager: '主管',
  accountant: '會計',
  admin: '老闆',
};

export const STATUS_COLORS: Record<string, string> = {
  pending: '#FF9800',
  making: '#2196F3',
  ready: '#9C27B0',
  completed: '#4CAF50',
  anomaly: '#F44336',
  cancelled: '#9E9E9E',
  settled: '#607D8B',
};

export const STATUS_LABELS: Record<string, string> = {
  pending: '待製作',
  making: '製作中',
  ready: '待取酒',
  completed: '已完成',
  anomaly: '異常',
  cancelled: '已取消',
  settled: '已結算',
};
