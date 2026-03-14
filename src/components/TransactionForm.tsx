import React, { useState, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useCategories } from '../hooks/useData';
import { useStore } from '../store/useStore';
import { apiRequest } from '../hooks/useApi';
import toast from 'react-hot-toast';

interface TransactionFormProps {
  onClose: () => void;
  initialData?: any;
  mode?: 'create' | 'edit' | 'duplicate';
}

export const TransactionForm = ({ onClose, initialData, mode = 'create' }: TransactionFormProps) => {
  const { data: categories } = useCategories();
  const { triggerRefresh } = useStore();
  const [loading, setLoading] = useState(false);
  const [isInstallment, setIsInstallment] = useState(false);
  
  const [formData, setFormData] = useState({
    title: initialData?.title || '',
    amount: initialData?.amount || '',
    type: initialData?.type || 'expense',
    date: initialData?.date ? new Date(initialData.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
    category_id: initialData?.category_id || '',
    payment_method: initialData?.payment_method || 'Dinheiro',
    notes: initialData?.notes || '',
    status: initialData?.status || 'paid',
    installment_count: '12'
  });

  useEffect(() => {
    if (mode === 'duplicate') {
      setFormData(prev => ({ 
        ...prev, 
        date: new Date().toISOString().split('T')[0],
        status: 'paid'
      }));
    }
  }, [mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      // Logic for building the payload based on type
      const payload = {
        title: formData.title,
        amount: parseFloat(formData.amount),
        type: formData.type,
        date: formData.date,
        notes: formData.notes,
        // If it's income, we send default values since fields are hidden
        category_id: formData.type === 'income' ? null : (formData.category_id || categories?.[0]?.id),
        payment_method: formData.type === 'income' ? 'N/A' : formData.payment_method,
        status: formData.type === 'income' ? 'paid' : formData.status
      };

      if (mode === 'edit') {
        await apiRequest(`/api/transactions?id=${initialData.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Alterações salvas!');
      } else if (isInstallment && formData.type === 'expense') {
        await apiRequest('/api/installments', {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            installment_count: parseInt(formData.installment_count),
            start_date: formData.date,
            total_amount: payload.amount,
            category_id: payload.category_id
          }),
        });
        toast.success('Parcelamento criado!');
      } else {
        await apiRequest('/api/transactions', {
          method: 'POST',
          body: JSON.stringify({
            id: uuidv4(),
            ...payload
          }),
        });
        toast.success(mode === 'duplicate' ? 'Transação duplicada!' : 'Transação salva!');
      }
      triggerRefresh();
      onClose();
    } catch (err: any) {
      toast.error('Erro ao processar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* 1. Título - SEMPRE APARECE */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Título</label>
        <input 
          required
          type="text" 
          value={formData.title} 
          onChange={e => setFormData({ ...formData, title: e.target.value })}
          placeholder="Ex: Salário, Aluguel..."
          className="w-full px-4 py-3 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground shadow-inner"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* 2. Valor - SEMPRE APARECE */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Valor (R$)</label>
          <input 
            required
            type="number" 
            step="0.01"
            value={formData.amount} 
            onChange={e => setFormData({ ...formData, amount: e.target.value })}
            className="w-full px-4 py-3 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
          />
        </div>

        {/* 3. Tipo - SEMPRE APARECE (É o gatilho da lógica) */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Tipo</label>
          <select 
            value={formData.type} 
            onChange={e => {
              const newType = e.target.value;
              setFormData({ ...formData, type: newType });
              if (newType === 'income') setIsInstallment(false);
            }}
            className="w-full px-4 py-3 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
          >
            <option value="expense">Despesa</option>
            <option value="income">Receita</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* 4. Data - SEMPRE APARECE */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Data</label>
          <input 
            type="date" 
            value={formData.date} 
            onChange={e => setFormData({ ...formData, date: e.target.value })}
            className="w-full px-4 py-3 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
          />
        </div>

        {/* 5. Categoria - SÓ PARA DESPESAS */}
        {formData.type === 'expense' && (
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Categoria</label>
            <select 
              value={formData.category_id} 
              onChange={e => setFormData({ ...formData, category_id: e.target.value })}
              className="w-full px-4 py-3 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
            >
              <option value="">Selecione...</option>
              {categories?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
      </div>
      
      {/* 6. Parcelamento - SÓ PARA DESPESAS EM MODO CRIAÇÃO */}
      {mode === 'create' && formData.type === 'expense' && (
        <div className="p-4 bg-secondary/20 rounded-2xl border border-secondary/50 space-y-3">
          <label className="flex items-center justify-between cursor-pointer group">
            <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">Parcelar esta despesa?</span>
            <input 
              type="checkbox" 
              checked={isInstallment}
              onChange={e => setIsInstallment(e.target.checked)}
              className="w-5 h-5 rounded-lg border-secondary text-primary focus:ring-primary/20"
            />
          </label>
          
          {isInstallment && (
            <div className="flex items-center gap-3 pt-2 animate-in fade-in slide-in-from-top-1">
              <span className="text-xs text-muted-foreground uppercase font-bold">Parcelas:</span>
              <input 
                required
                type="number" 
                min="2"
                max="120"
                value={formData.installment_count}
                onChange={e => setFormData({ ...formData, installment_count: e.target.value })}
                className="w-20 px-3 py-1 bg-background border border-secondary rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground font-bold"
              />
            </div>
          )}
        </div>
      )}

      {/* 7. Método de Pagamento e Status - SÓ PARA DESPESAS */}
      {formData.type === 'expense' && (
        <>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Método de Pagamento</label>
            <select 
              value={formData.payment_method} 
              onChange={e => setFormData({ ...formData, payment_method: e.target.value })}
              className="w-full px-4 py-3 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
            >
              <option value="Dinheiro">Dinheiro</option>
              <option value="Pix">Pix</option>
              <option value="Cartão de Crédito">Cartão de Crédito</option>
              <option value="Boleto">Boleto</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Status</label>
            <select 
              value={formData.status} 
              onChange={e => setFormData({ ...formData, status: e.target.value })}
              className="w-full px-4 py-3 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
            >
              <option value="paid">Pago</option>
              <option value="pending">Pendente</option>
            </select>
          </div>
        </>
      )}
      
      <div className="flex gap-3 pt-4">
        <button 
          type="button" 
          onClick={onClose}
          className="flex-1 py-3 text-sm font-bold hover:bg-secondary rounded-2xl text-foreground border border-secondary transition-colors"
        >
          Cancelar
        </button>
        <button 
          type="submit" 
          disabled={loading}
          className="flex-[2] py-3 bg-primary text-secondary rounded-2xl font-black uppercase tracking-widest text-xs hover:opacity-90 transition-opacity shadow-lg shadow-primary/20 disabled:opacity-50"
        >
          {loading ? 'Processando...' : (mode === 'edit' ? 'Salvar Alterações' : (isInstallment ? 'Criar Parcelamento' : 'Salvar'))}
        </button>
      </div>
    </form>
  );
};
