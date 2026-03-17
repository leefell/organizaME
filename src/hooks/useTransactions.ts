import { useCallback } from 'react';
import { useStore } from '../store/useStore';
import { apiRequest } from './useApi';

export const useTransactions = () => {
  const { setTransactions, setIsLoading, setNextMonthTotal } = useStore();

  const loadTransactions = useCallback(async (year?: number, month?: number) => {
    setIsLoading(true);
    try {
      let url = '/api/transactions';
      if (year !== undefined && month !== undefined) {
        url += `?year=${year}&month=${month}`;
      }
      const data = await apiRequest(url);
      setTransactions(data);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  }, [setTransactions, setIsLoading]);

  const loadNextMonthTotal = useCallback(async () => {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const year = nextMonth.getFullYear();
    const month = nextMonth.getMonth();
    
    try {
      const data = await apiRequest(`/api/transactions?year=${year}&month=${month}`);
      const total = data
        .filter((t: any) => t.type === 'expense' && t.status !== 'paid')
        .reduce((sum: number, t: any) => sum + Number(t.amount), 0);
      setNextMonthTotal(total);
    } catch (error) {
      console.error(error);
    }
  }, [setNextMonthTotal]);

  return { loadTransactions, loadNextMonthTotal };
};
