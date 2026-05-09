import { create } from 'zustand';
import type { Employee, Drink, Order } from '../types';

interface AppState {
  currentEmployee: Employee | null;
  drinks: Drink[];
  pendingOrders: Order[];
  readyOrders: Order[];
  refreshTrigger: number;

  setCurrentEmployee: (emp: Employee | null) => void;
  setDrinks: (drinks: Drink[]) => void;
  setPendingOrders: (orders: Order[]) => void;
  setReadyOrders: (orders: Order[]) => void;
  triggerRefresh: () => void;
  logout: () => void;
}

export const useStore = create<AppState>((set) => ({
  currentEmployee: null,
  drinks: [],
  pendingOrders: [],
  readyOrders: [],
  refreshTrigger: 0,

  setCurrentEmployee: (emp) => set({ currentEmployee: emp }),
  setDrinks: (drinks) => set({ drinks }),
  setPendingOrders: (orders) => set({ pendingOrders: orders }),
  setReadyOrders: (orders) => set({ readyOrders: orders }),
  triggerRefresh: () => set((s) => ({ refreshTrigger: s.refreshTrigger + 1 })),
  logout: () => set({ currentEmployee: null }),
}));
