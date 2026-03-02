import { useInstallmentPlans, useCategories } from '../hooks/useData';
import { Calendar, Layers, CreditCard } from 'lucide-react';

export const InstallmentsPage = () => {
  const { data: plans, loading } = useInstallmentPlans();
  const { data: categories } = useCategories();

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Parcelamentos</h2>
        <p className="text-sm text-muted-foreground mt-1 text-foreground/60">Controle de compras divididas a longo prazo.</p>
      </header>

      {loading ? (
        <p className="text-muted-foreground italic text-sm">Carregando...</p>
      ) : !plans || plans.length === 0 ? (
        <div className="p-12 border-2 border-dashed border-secondary rounded-3xl flex flex-col items-center justify-center text-center space-y-4">
          <div className="p-4 bg-secondary/50 rounded-full text-muted-foreground"><Layers size={32} /></div>
          <div>
            <h4 className="font-bold text-foreground">Nenhum parcelamento ativo</h4>
            <p className="text-sm text-muted-foreground max-w-xs">Use o botão "Nova Transação" no Início e marque a opção de parcelar.</p>
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map(plan => {
            const cat = categories?.find(c => c.id === plan.category_id) || { name: 'Geral', color: '#94a3b8' };
            const amountPerInstallment = Number(plan.total_amount) / plan.installment_count;

            return (
              <div key={plan.id} className="p-6 bg-background border border-secondary rounded-3xl shadow-sm hover:shadow-lg transition-all relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-1.5 h-full transition-all group-hover:w-2" style={{ backgroundColor: cat.color }} />
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h3 className="font-black text-foreground leading-tight">{plan.title}</h3>
                    <div className="flex items-center gap-1.5 mt-1 text-muted-foreground">
                      <CreditCard size={12} />
                      <span className="text-[10px] uppercase font-bold tracking-tighter">{plan.payment_method}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-red-600 text-lg leading-none">R$ {Number(plan.total_amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                    <p className="text-[10px] text-muted-foreground font-bold mt-1 uppercase">{plan.installment_count} parcelas</p>
                  </div>
                </div>

                <div className="pt-4 border-t border-secondary/50 flex justify-between items-center text-xs">
                  <div className="flex items-center gap-2 text-muted-foreground font-medium">
                    <Calendar size={14} />
                    <span>{new Date(plan.start_date).toLocaleDateString('pt-BR')}</span>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-[10px] font-black text-foreground">R$ {amountPerInstallment.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} /mês</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
