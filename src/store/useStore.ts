import { create } from 'zustand';

export type Theme = 'light' | 'dark';

interface AppState {
  // Theme
  theme: Theme;
  toggleTheme: () => void;

  // Auth
  isAuthenticated: boolean;
  setAuthenticated: (value: boolean) => void;

  // Global Refresh Trigger
  refreshTrigger: number;
  triggerRefresh: () => void;

  // Global Data (Cache)
  transactions: any[];
  categories: any[];
  installmentPlans: any[];
  nextMonthTotal: number;
  isLoading: boolean;
  
  setTransactions: (data: any[]) => void;
  setCategories: (data: any[]) => void;
  setInstallmentPlans: (data: any[]) => void;
  setNextMonthTotal: (value: number) => void;
  setIsLoading: (value: boolean) => void;
}

export const useStore = create<AppState>((set) => ({
  theme: (localStorage.getItem('organizaME_theme') as Theme) || 'light',
  toggleTheme: () => set((state) => {
    const newTheme = state.theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('organizaME_theme', newTheme);
    return { theme: newTheme };
  }),

  isAuthenticated: !!localStorage.getItem('organizaME_auth'),
  setAuthenticated: (isAuthenticated) => {
    if (isAuthenticated) localStorage.setItem('organizaME_auth', 'true');
    else localStorage.removeItem('organizaME_auth');
    set({ isAuthenticated });
  },

  refreshTrigger: 0,
  triggerRefresh: () => set((state) => ({ refreshTrigger: state.refreshTrigger + 1 })),

  transactions: [],
  categories: [],
  installmentPlans: [],
  nextMonthTotal: 0,
  isLoading: false,
  
  setTransactions: (transactions) => set({ transactions }),
  setCategories: (categories) => set({ categories }),
  setInstallmentPlans: (installmentPlans) => set({ installmentPlans }),
  setNextMonthTotal: (nextMonthTotal) => set({ nextMonthTotal }),
  setIsLoading: (isLoading) => set({ isLoading }),
}));
