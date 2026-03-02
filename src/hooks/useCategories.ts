import { useCallback } from 'react';
import { useStore } from '../store/useStore';
import { apiRequest } from './useApi';

export const useCategories = () => {
  const { setCategories } = useStore();

  const loadCategories = useCallback(async () => {
    try {
      const data = await apiRequest('/api/categories');
      setCategories(data);
    } catch (error) {
      console.error(error);
    }
  }, [setCategories]);

  return { loadCategories };
};
