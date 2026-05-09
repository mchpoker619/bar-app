import { Platform } from 'react-native';

export function load(key: string, defaultVal: string = ''): string {
  if (Platform.OS === 'web') {
    return localStorage.getItem(key) ?? defaultVal;
  }
  return defaultVal;
}

export function save(key: string, val: string): void {
  if (Platform.OS === 'web') {
    localStorage.setItem(key, val);
  }
}
