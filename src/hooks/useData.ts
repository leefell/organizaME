import { useApi } from './useApi';

// Re-defining models here for simplicity in the new architecture
export interface TransactionModel {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  date: string;
  category_id: string;
  payment_method: string;
  notes?: string;
  status: 'paid' | 'pending';
  installment_plan_id?: string;
}

export interface CategoryModel {
  id: string;
  name: string;
  color: string;
}

export interface InstallmentPlanModel {
  id: string;
  title: string;
  total_amount: number;
  installment_count: number;
  start_date: string;
  category_id: string;
  payment_method: string;
}

export const useTransactions = (year?: number, month?: number) => {
  let url = '/api/transactions';
  if (year !== undefined && month !== undefined) {
    url += `?year=${year}&month=${month}`;
  }
  return useApi<TransactionModel[]>(url);
};

export const useCategories = () => {
  return useApi<CategoryModel[]>('/api/categories');
};

export const useInstallmentPlans = () => {
  return useApi<InstallmentPlanModel[]>('/api/installments');
};
