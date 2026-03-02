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

      if (!res.ok) throw new Error('API Error');
      
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err);
      toast.error('Erro ao carregar dados');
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
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || 'Request failed');
  }

  return res.status === 204 ? null : res.json();
};
