import { useCallback } from 'react';
import { useStore } from '../store/useStore';
import { apiRequest } from './useApi';

export const useTransactions = () => {
  const { setTransactions, setIsLoading } = useStore();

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

  return { loadTransactions };
};
