import { useState, useMemo } from 'react';
import { useStore } from '../store/useStore';
import { apiRequest } from '../hooks/useApi';
import { Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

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
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Transações</h2>
          <p className="text-sm text-muted-foreground mt-1 text-foreground/60">Histórico de movimentações.</p>
        </div>
        
        <div className="relative w-full sm:w-auto">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar..." 
            className="w-full sm:w-64 pl-10 pr-4 py-2 bg-background border border-secondary rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
          />
        </div>
      </header>

      <div className="bg-background border border-secondary rounded-2xl overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-10 text-center text-muted-foreground">Carregando...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-secondary/30 border-b border-secondary text-muted-foreground text-[10px] uppercase tracking-widest">
                  <th className="px-6 py-4 font-bold">Data</th>
                  <th className="px-6 py-4 font-bold">Descrição</th>
                  <th className="px-6 py-4 font-bold">Categoria</th>
                  <th className="px-6 py-4 font-bold text-right">Valor</th>
                  <th className="px-6 py-4 font-bold text-center w-20">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-secondary/50">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-muted-foreground italic text-sm">
                      Nenhuma transação encontrada.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((t) => {
                    const cat = categories?.find(c => c.id === t.category_id) || { name: 'Outros', color: '#94a3b8' };
                    
                    return (
                      <tr key={t.id} className="group hover:bg-secondary/20 transition-colors text-sm">
                        <td className="px-6 py-4 text-foreground whitespace-nowrap text-xs font-medium">
                          {new Date(t.date).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-bold text-foreground">{t.title}</p>
                          <p className="text-[10px] text-muted-foreground uppercase font-medium">{t.payment_method}</p>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span 
                            className="px-2 py-1 rounded-lg text-[9px] font-black uppercase text-white shadow-sm"
                            style={{ backgroundColor: cat.color }}
                          >
                            {cat.name}
                          </span>
                        </td>
                        <td className={`px-6 py-4 text-right font-bold whitespace-nowrap ${t.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                          {t.type === 'income' ? '+' : '-'} R$ {Number(t.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <button 
                            onClick={() => handleDelete(t.id)}
                            className="p-2 hover:bg-red-500/10 text-muted-foreground hover:text-red-600 transition-colors rounded-xl"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
