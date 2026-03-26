import { useState } from 'react';
import { useInstallmentPlans, useCategories } from '../hooks/useData';
import { Calendar, Layers, CreditCard, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { apiRequest } from '../hooks/useApi';
import { useStore } from '../store/useStore';
import { ConfirmModal } from '../components/ConfirmModal';
import toast from 'react-hot-toast';

export const InstallmentsPage = () => {
  const { data: plans, loading } = useInstallmentPlans();
  const { data: categories } = useCategories();
  const { triggerRefresh } = useStore();
  
  const [isDeleting, setIsDeleting] = useState(false);
  const [planToDelete, setPlanToDelete] = useState<{ id: string; title: string } | null>(null);

  const handleDelete = async () => {
    if (!planToDelete) return;

    setIsDeleting(true);
    try {
      await apiRequest(`/api/installments?id=${planToDelete.id}`, { method: 'DELETE' });
      toast.success('Parcelamento excluído com sucesso');
      triggerRefresh();
      setPlanToDelete(null);
    } catch (error: any) {
      toast.error(error.message || 'Erro ao excluir parcelamento');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      className="space-y-8 pb-20"
    >
      <header>
        <h2 className="text-3xl font-black tracking-tight text-foreground">Parcelamentos</h2>
        <p className="text-sm text-muted-foreground mt-1 font-medium">Projeções e compras divididas a longo prazo.</p>
      </header>

      {loading ? (
        <p className="text-muted-foreground italic text-sm animate-pulse">Carregando planos...</p>
      ) : !plans || plans.length === 0 ? (
        <div className="p-16 border-2 border-dashed border-secondary rounded-[3rem] flex flex-col items-center justify-center text-center space-y-4">
          <div className="p-6 bg-secondary/50 rounded-full text-muted-foreground"><Layers size={40} /></div>
          <div>
            <h4 className="font-bold text-foreground text-lg">Nenhum plano ativo</h4>
            <p className="text-sm text-muted-foreground max-w-xs mt-2">Ative o parcelamento ao cadastrar uma nova despesa no início.</p>
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map((plan, idx) => {
            const cat = categories?.find(c => c.id === plan.category_id) || { name: 'Geral', color: '#94a3b8' };
            const amountPerInstallment = Number(plan.total_amount) / plan.installment_count;

            return (
              <motion.div 
                key={plan.id} 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="p-8 bg-background border border-secondary rounded-[2.5rem] shadow-sm hover:shadow-xl transition-all relative overflow-hidden group border-b-4"
                style={{ borderBottomColor: cat.color }}
              >
                <div className="flex justify-between items-start mb-8">
                  <div className="space-y-1">
                    <h3 className="font-black text-xl text-foreground leading-tight group-hover:text-primary transition-colors">{plan.title}</h3>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <CreditCard size={14} className="opacity-50" />
                      <span className="text-[10px] uppercase font-black tracking-[0.1em]">{plan.payment_method}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <button 
                      onClick={() => setPlanToDelete({ id: plan.id, title: plan.title })}
                      className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-full transition-colors"
                      title="Excluir parcelamento"
                    >
                      <Trash2 size={18} />
                    </button>
                    <div className="text-right">
                      <p className="font-black text-red-600 text-2xl tracking-tighter">R$ {Number(plan.total_amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                      <span className="px-2 py-0.5 rounded-lg bg-secondary text-[9px] font-black uppercase text-muted-foreground">{plan.installment_count}x</span>
                    </div>
                  </div>
                </div>

                <div className="pt-6 border-t border-secondary/50 flex justify-between items-end">
                  <div className="space-y-1">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Início em</p>
                    <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                      <Calendar size={14} className="text-primary" />
                      <span>{format(new Date(plan.start_date), 'MMMM yyyy', { locale: ptBR })}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest mb-1">Mensalidade</p>
                    <p className="text-base font-black text-foreground">R$ {amountPerInstallment.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <ConfirmModal 
        isOpen={!!planToDelete}
        onClose={() => setPlanToDelete(null)}
        onConfirm={handleDelete}
        isLoading={isDeleting}
        title="Excluir Parcelamento"
        description={`Deseja realmente excluir o parcelamento "${planToDelete?.title}"? Todas as parcelas vinculadas também serão removidas permanentemente.`}
        confirmText="Excluir tudo"
        variant="danger"
      />
    </motion.div>
  );
};
