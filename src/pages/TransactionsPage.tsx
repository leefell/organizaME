import { useState, useMemo } from 'react';
import { useStore } from '../store/useStore';
import { apiRequest } from '../hooks/useApi';
import { Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export const TransactionsPage = () => {
  const { transactions, categories, triggerRefresh, isLoading } = useStore();
  const [searchTerm, setSearchTerm] = useState('');

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => 
      t.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
      t.payment_method.toLowerCase().includes(searchTerm.toLowerCase())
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

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      className="space-y-6 pb-20"
    >
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight text-foreground text-center sm:text-left">Transações</h2>
          <p className="text-sm text-muted-foreground mt-1 font-medium text-center sm:text-left">Histórico completo de movimentações.</p>
        </div>
        
        <div className="relative w-full sm:w-auto">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar descrição ou método..." 
            className="w-full sm:w-80 pl-12 pr-4 py-3 bg-background border border-secondary rounded-[1.5rem] text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground shadow-sm"
          />
        </div>
      </header>

      <div className="bg-background border border-secondary rounded-[2.5rem] overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-20 text-center text-muted-foreground animate-pulse font-bold uppercase tracking-widest text-xs">Carregando...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-secondary/30 border-b border-secondary text-muted-foreground text-[10px] uppercase font-black tracking-[0.15em]">
                  <th className="px-8 py-5">Data</th>
                  <th className="px-8 py-5">Descrição</th>
                  <th className="px-8 py-5">Categoria</th>
                  <th className="px-8 py-5 text-right">Valor</th>
                  <th className="px-8 py-5 text-center w-24">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-secondary/50">
                <AnimatePresence>
                  {filteredTransactions.length === 0 ? (
                    <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                      <td colSpan={5} className="px-8 py-20 text-center text-muted-foreground italic text-sm font-medium">
                        Nenhuma transação encontrada.
                      </td>
                    </motion.tr>
                  ) : (
                    filteredTransactions.map((t) => {
                      const cat = categories?.find(c => c.id === t.category_id) || { name: 'Outros', color: '#94a3b8' };
                      
                      return (
                        <motion.tr 
                          layout
                          key={t.id} 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, x: -20 }}
                          className="group hover:bg-secondary/20 transition-colors text-sm"
                        >
                          <td className="px-8 py-5 text-foreground whitespace-nowrap text-xs font-bold opacity-70 uppercase tracking-tighter">
                            {format(new Date(t.date), 'dd MMM yyyy', { locale: ptBR })}
                          </td>
                          <td className="px-8 py-5">
                            <p className="font-black text-foreground text-base tracking-tight">{t.title}</p>
                            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest opacity-60">{t.payment_method}</p>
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
                            {t.type === 'income' ? '+' : '-'} R$ {Number(t.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-8 py-5 text-center">
                            <button 
                              onClick={() => handleDelete(t.id)}
                              className="p-3 hover:bg-red-500/10 text-muted-foreground hover:text-red-600 transition-all rounded-[1rem] active:scale-90"
                            >
                              <Trash2 size={18} />
                            </button>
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
    </motion.div>
  );
};
