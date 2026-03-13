import { useState, useEffect, useCallback } from 'react';
import { useStore } from '../store/useStore';
import toast from 'react-hot-toast';

export const useApi = <T>(url: string, options?: RequestInit) => {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const { refreshTrigger, setAuthenticated } = useStore();

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(url, options);
      
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'API Error');
      }
      
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err);
      if (err.message !== 'Unauthorized') {
        toast.error(err.message || 'Erro ao carregar dados');
      }
    } finally {
      setLoading(false);
    }
  }, [url, options, setAuthenticated]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshTrigger]);

  return { data, loading, error, refetch: fetchData };
};

export const apiRequest = async (url: string, options?: RequestInit) => {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (res.status === 401) {
    // We don't use window.location.href here to avoid infinite loops.
    // The App components and Hooks listening to the store will react to setAuthenticated(false)
    const { useStore } = await import('../store/useStore');
    useStore.getState().setAuthenticated(false);
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || 'Request failed');
  }

  return res.status === 204 ? null : res.json();
};
