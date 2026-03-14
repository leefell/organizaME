import { useState, useMemo } from 'react';
import { useStore } from '../store/useStore';
import { apiRequest } from '../hooks/useApi';
import { Search, Trash2, Copy, Edit2, CheckCircle2, Circle } from 'lucide-react';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { format, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { TransactionForm } from '../components/TransactionForm';

const safeDate = (dateStr: any) => {
  const d = new Date(dateStr);
  return isValid(d) ? d : new Date();
};

export const TransactionsPage = () => {
  const { transactions = [], categories = [], triggerRefresh, isLoading } = useStore();
  const [searchTerm, setSearchTerm] = useState('');
  const [editingTransaction, setEditingTransaction] = useState<any>(null);
  const [duplicatingTransaction, setDuplicatingTransaction] = useState<any>(null);

  const filteredTransactions = useMemo(() => {
    return (transactions || []).filter(t => 
      (t.title || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
      (t.payment_method || '').toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [transactions, searchTerm]);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Excluir esta transação?')) return;
    try {
      await apiRequest(`/api/transactions?id=${id}`, { method: 'DELETE' });
      toast.success('Excluída');
      triggerRefresh();
    } catch (err) {
      toast.error('Erro ao excluir');
    }
  };

  const toggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'paid' ? 'pending' : 'paid';
    try {
      await apiRequest(`/api/transactions?id=${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      triggerRefresh();
      toast.success(newStatus === 'paid' ? 'Marcado como pago' : 'Marcado como pendente');
    } catch (err) {
      toast.error('Erro ao atualizar status');
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      className="space-y-6 pb-20"
    >
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight text-foreground text-center sm:text-left">Transações</h2>
          <p className="text-sm text-muted-foreground mt-1 font-medium text-center sm:text-left">Gerencie e edite seu histórico.</p>
        </div>
        
        <div className="relative w-full sm:w-auto">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar transação..." 
            className="w-full sm:w-80 pl-12 pr-4 py-3 bg-background border border-secondary rounded-[1.5rem] text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground shadow-sm"
          />
        </div>
      </header>

      <div className="bg-background border border-secondary rounded-[2.5rem] overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-20 text-center text-muted-foreground animate-pulse font-bold uppercase tracking-widest text-xs">Carregando...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="bg-secondary/30 border-b border-secondary text-muted-foreground text-[10px] uppercase font-black tracking-[0.15em]">
                  <th className="px-8 py-5 w-16">Status</th>
                  <th className="px-4 py-5">Data</th>
                  <th className="px-8 py-5">Descrição</th>
                  <th className="px-8 py-5">Categoria</th>
                  <th className="px-8 py-5 text-right">Valor</th>
                  <th className="px-8 py-5 text-center w-40">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-secondary/50">
                <AnimatePresence mode="popLayout">
                  {filteredTransactions.length === 0 ? (
                    <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} key="empty">
                      <td colSpan={6} className="px-8 py-20 text-center text-muted-foreground italic text-sm font-medium">
                        Nenhuma transação encontrada.
                      </td>
                    </motion.tr>
                  ) : (
                    filteredTransactions.map((t) => {
                      const cat = (categories || []).find(c => c.id === t.category_id) || { name: 'Outros', color: '#94a3b8' };
                      const isPaid = t.status === 'paid';
                      
                      return (
                        <motion.tr 
                          layout
                          key={t.id} 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, x: -20 }}
                          className="group hover:bg-secondary/20 transition-colors text-sm"
                        >
                          <td className="px-8 py-5 text-center">
                            <button 
                              onClick={() => toggleStatus(t.id, t.status)}
                              className={`transition-colors ${isPaid ? 'text-green-500' : 'text-orange-400 hover:text-green-500'}`}
                              title={isPaid ? 'Pago' : 'Pendente'}
                            >
                              {isPaid ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                            </button>
                          </td>
                          <td className="px-4 py-5 text-foreground whitespace-nowrap text-xs font-bold opacity-70 uppercase tracking-tighter">
                            {format(safeDate(t.date), 'dd MMM yyyy', { locale: ptBR })}
                          </td>
                          <td className="px-8 py-5">
                            <p className={`font-black text-foreground text-base tracking-tight ${!isPaid && 'opacity-60'}`}>{t.title || 'Sem título'}</p>
                            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest opacity-60">{t.payment_method || 'N/A'}</p>
                          </td>
                          <td className="px-8 py-5 whitespace-nowrap">
                            <span 
                              className="px-3 py-1 rounded-full text-[9px] font-black uppercase text-white shadow-sm tracking-wider"
                              style={{ backgroundColor: cat.color }}
                            >
                              {cat.name}
                            </span>
                          </td>
                          <td className={`px-8 py-5 text-right font-black text-lg whitespace-nowrap ${t.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                            {t.type === 'income' ? '+' : '-'} R$ {Number(t.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-8 py-5 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button 
                                onClick={() => setEditingTransaction(t)}
                                title="Editar"
                                className="p-2 hover:bg-primary/10 text-muted-foreground hover:text-primary transition-all rounded-xl active:scale-90"
                              >
                                <Edit2 size={16} />
                              </button>
                              <button 
                                onClick={() => setDuplicatingTransaction(t)}
                                title="Duplicar"
                                className="p-2 hover:bg-blue-500/10 text-muted-foreground hover:text-blue-500 transition-all rounded-xl active:scale-90"
                              >
                                <Copy size={16} />
                              </button>
                              <button 
                                onClick={() => handleDelete(t.id)}
                                title="Excluir"
                                className="p-2 hover:bg-red-500/10 text-muted-foreground hover:text-red-600 transition-all rounded-xl active:scale-90"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })
                  )}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      <AnimatePresence>
        {editingTransaction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setEditingTransaction(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-background border border-secondary p-6 lg:p-10 rounded-[3rem] w-full max-w-lg shadow-2xl relative z-10"
            >
              <h3 className="text-2xl lg:text-3xl font-black mb-8 text-foreground text-center tracking-tight">Editar Transação</h3>
              <TransactionForm mode="edit" initialData={editingTransaction} onClose={() => setEditingTransaction(null)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Duplicate Modal */}
      <AnimatePresence>
        {duplicatingTransaction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setDuplicatingTransaction(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-background border border-secondary p-6 lg:p-10 rounded-[3rem] w-full max-w-lg shadow-2xl relative z-10"
            >
              <h3 className="text-2xl lg:text-3xl font-black mb-8 text-foreground text-center tracking-tight">Duplicar Transação</h3>
              <TransactionForm mode="duplicate" initialData={duplicatingTransaction} onClose={() => setDuplicatingTransaction(null)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
