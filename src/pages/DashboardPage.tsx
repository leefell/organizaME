import { useStore } from '../store/useStore';
import { useNavigate } from 'react-router-dom';
import { PieChart, ArrowUpRight, ArrowDownRight, TrendingUp, DollarSign } from 'lucide-react';
import { 
  BarChart, Bar, XAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart as RePieChart, Pie, Cell, Legend 
} from 'recharts';

export const DashboardPage = () => {
  const { transactions, categories, theme, isLoading } = useStore();
  const navigate = useNavigate();

  if (isLoading) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">Carregando...</div>;
  }

  const totalBalance = transactions.reduce((acc, t) => acc + (t.type === 'income' ? Number(t.amount) : -Number(t.amount)), 0);
  const monthIncome = transactions.filter(t => t.type === 'income').reduce((acc, t) => acc + Number(t.amount), 0);
  const monthExpense = transactions.filter(t => t.type === 'expense').reduce((acc, t) => acc + Number(t.amount), 0);

  const categoryData = transactions
    .filter(t => t.type === 'expense')
    .reduce((acc: any[], t) => {
      const category = categories?.find(c => c.id === t.category_id) || { name: 'Outros', color: '#94a3b8' };
      const existing = acc.find(item => item.name === category.name);
      if (existing) {
        existing.value += Number(t.amount);
      } else {
        acc.push({ name: category.name, value: Number(t.amount), color: category.color });
      }
      return acc;
    }, [])
    .sort((a, b) => b.value - a.value);

  const dailyData = transactions
    .reduce((acc: any[], t) => {
      const date = new Date(t.date);
      const dateStr = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const existing = acc.find(item => item.date === dateStr);
      if (existing) {
        if (t.type === 'income') existing.income += Number(t.amount);
        else existing.expense += Number(t.amount);
      } else {
        acc.push({ 
          date: dateStr, 
          income: t.type === 'income' ? Number(t.amount) : 0, 
          expense: t.type === 'expense' ? Number(t.amount) : 0 
        });
      }
      return acc;
    }, [])
    .sort((a, b) => {
      const [d1, m1] = a.date.split('/').map(Number);
      const [d2, m2] = b.date.split('/').map(Number);
      return m1 - m2 || d1 - d2;
    })
    .slice(-7);

  return (
    <div className="space-y-6 lg:space-y-10">
      <header>
        <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Visão Geral</h2>
        <p className="text-sm text-muted-foreground mt-1">Acompanhe suas finanças este mês.</p>
      </header>
      
      <div className="grid gap-4 md:grid-cols-3">
        <div className="p-6 rounded-2xl border border-secondary bg-background shadow-sm">
          <div className="flex justify-between items-center mb-1 text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wider">Saldo Total</span>
            <DollarSign size={16} />
          </div>
          <p className={`text-2xl font-bold ${totalBalance >= 0 ? 'text-primary' : 'text-red-600'}`}>
            R$ {totalBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="p-6 rounded-2xl border border-secondary bg-background shadow-sm">
          <div className="flex justify-between items-center mb-1 text-green-600">
            <span className="text-xs font-medium uppercase tracking-wider">Receitas</span>
            <ArrowUpRight size={16} />
          </div>
          <p className="text-2xl font-bold text-green-600">
            +R$ {monthIncome.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="p-6 rounded-2xl border border-secondary bg-background shadow-sm">
          <div className="flex justify-between items-center mb-1 text-red-600">
            <span className="text-xs font-medium uppercase tracking-wider">Despesas</span>
            <ArrowDownRight size={16} />
          </div>
          <p className="text-2xl font-bold text-red-600">
            -R$ {monthExpense.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="p-6 rounded-2xl border border-secondary bg-background shadow-sm h-[350px]">
          <h3 className="font-semibold mb-6 text-foreground flex items-center gap-2">
            <PieChart size={18} /> Maiores Gastos
          </h3>
          <div className="h-[250px]">
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <RePieChart>
                  <Pie data={categoryData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                    {categoryData.map((entry) => <Cell key={`cell-${entry.name}`} fill={entry.color} />)}
                  </Pie>
                  <Tooltip 
                    formatter={(value: any) => `R$ ${Number(value).toLocaleString('pt-BR')}`}
                    contentStyle={{ backgroundColor: theme === 'dark' ? '#1e293b' : '#fff', border: 'none', borderRadius: '12px' }}
                  />
                  <Legend />
                </RePieChart>
              </ResponsiveContainer>
            ) : <p className="text-center py-20 text-muted-foreground italic">Sem dados</p>}
          </div>
        </div>

        <div className="p-6 rounded-2xl border border-secondary bg-background shadow-sm h-[350px]">
          <h3 className="font-semibold mb-6 text-foreground flex items-center gap-2">
            <TrendingUp size={18} /> Fluxo de Caixa
          </h3>
          <div className="h-[250px]">
            {dailyData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#334155' : '#e2e8f0'} />
                  <XAxis dataKey="date" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: theme === 'dark' ? '#1e293b' : '#fff', border: 'none', borderRadius: '12px' }} />
                  <Bar dataKey="income" fill="#10b981" radius={[4, 4, 0, 0]} name="Receita" />
                  <Bar dataKey="expense" fill="#ef4444" radius={[4, 4, 0, 0]} name="Despesa" />
                </BarChart>
              </ResponsiveContainer>
            ) : <p className="text-center py-20 text-muted-foreground italic">Sem dados</p>}
          </div>
        </div>
      </div>

      <div className="p-6 rounded-2xl border border-secondary bg-background shadow-sm overflow-hidden">
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-semibold text-foreground">Transações Recentes</h3>
          <button onClick={() => navigate('/transactions')} className="text-xs font-bold text-primary uppercase tracking-widest hover:underline">Ver tudo</button>
        </div>
        <div className="space-y-4">
          {transactions.slice(0, 5).map((t) => (
            <div key={t.id} className="flex items-center justify-between py-3 border-b border-secondary/50 last:border-0">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold ${t.type === 'income' ? 'bg-green-500/10 text-green-600' : 'bg-red-500/10 text-red-600'}`}>
                  {t.title[0].toUpperCase()}
                </div>
                <div>
                  <p className="font-medium text-sm text-foreground">{t.title}</p>
                  <p className="text-[10px] text-muted-foreground uppercase">{t.payment_method} • {new Date(t.date).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>
              <p className={`font-bold text-sm ${t.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                {t.type === 'income' ? '+' : '-'} R$ {Number(t.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
