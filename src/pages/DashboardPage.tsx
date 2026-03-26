import { useState, useMemo } from 'react';
import { useStore } from '../store/useStore';
import { useNavigate } from 'react-router-dom';
import { PieChart, ArrowUpRight, ArrowDownRight, TrendingUp, DollarSign, CalendarClock, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { apiRequest } from '../hooks/useApi';
import { toast } from 'react-hot-toast';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart as RePieChart, Pie, Cell, Legend 
} from 'recharts';
import { format, subDays, eachDayOfInterval, isSameDay, startOfMonth, eachMonthOfInterval, isSameMonth, subMonths, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';

type RangeOption = '7d' | '12d' | '28d' | '1m' | '6m' | 'all';

const safeDate = (dateStr: any) => {
  const d = new Date(dateStr);
  return isValid(d) ? d : new Date();
};

export const DashboardPage = () => {
  const { transactions = [], categories = [], theme, isLoading, nextMonthTotal = 0, triggerRefresh } = useStore();
  const navigate = useNavigate();
  const [range, setRange] = useState<RangeOption>('7d');

  const [isNextMonthModalOpen, setIsNextMonthModalOpen] = useState(false);
  const [nextMonthExpenses, setNextMonthExpenses] = useState<any[]>([]);
  const [isLoadingNextMonth, setIsLoadingNextMonth] = useState(false);

  const [isMonthExpenseModalOpen, setIsMonthExpenseModalOpen] = useState(false);

  const topMonthExpenses = useMemo(() => {
    const now = new Date();
    return (transactions || [])
      .filter(t => t.type === 'expense' && isSameMonth(safeDate(t.date), now))
      .sort((a, b) => Number(b.amount) - Number(a.amount))
      .slice(0, 5);
  }, [transactions]);

  const fetchNextMonthExpenses = async () => {
    setIsLoadingNextMonth(true);
    try {
      const now = new Date();
      const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const data = await apiRequest(`/api/transactions?year=${nextMonth.getFullYear()}&month=${nextMonth.getMonth()}`);
      setNextMonthExpenses(data.filter((t: any) => t.type === 'expense'));
    } catch (e) {
      toast.error('Erro ao carregar previsão');
    } finally {
      setIsLoadingNextMonth(false);
    }
  };

  const handleOpenNextMonthModal = () => {
    setIsNextMonthModalOpen(true);
    fetchNextMonthExpenses();
  };

  const toggleNextMonthStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'paid' ? 'pending' : 'paid';
    try {
      await apiRequest(`/api/transactions?id=${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      setNextMonthExpenses(prev => prev.map(t => t.id === id ? { ...t, status: newStatus } : t));
      triggerRefresh();
      toast.success(newStatus === 'paid' ? 'Marcado como pago' : 'Marcado como pendente');
    } catch (err) {
      toast.error('Erro ao atualizar status');
    }
  };

  const stats = useMemo(() => {
    try {
      const now = new Date();
      const filtered = (transactions || []).filter(t => isSameMonth(safeDate(t.date), now));
      
      const balance = (transactions || []).reduce((acc, t) => acc + (t.type === 'income' ? Number(t.amount || 0) : -Number(t.amount || 0)), 0);
      const income = filtered.filter(t => t.type === 'income').reduce((acc, t) => acc + Number(t.amount || 0), 0);
      const expense = filtered.filter(t => t.type === 'expense').reduce((acc, t) => acc + Number(t.amount || 0), 0);

      return { balance, income, expense };
    } catch (e) {
      return { balance: 0, income: 0, expense: 0 };
    }
  }, [transactions]);

  const categoryData = useMemo(() => {
    try {
      const now = new Date();
      return (transactions || [])
        .filter(t => t.type === 'expense' && isSameMonth(safeDate(t.date), now))
        .reduce((acc: any[], t) => {
          const category = (categories || []).find(c => c.id === t.category_id) || { name: 'Outros', color: '#94a3b8' };
          const existing = acc.find(item => item.name === category.name);
          if (existing) {
            existing.value += Number(t.amount || 0);
          } else {
            acc.push({ name: category.name, value: Number(t.amount || 0), color: category.color });
          }
          return acc;
        }, [])
        .sort((a, b) => b.value - a.value);
    } catch (e) {
      return [];
    }
  }, [transactions, categories]);

  const dailyData = useMemo(() => {
    try {
      const now = new Date();
      
      if (range === '6m' || range === 'all') {
        let start = subMonths(now, 5);
        
        if (range === 'all' && (transactions || []).length > 0) {
          const validDates = transactions
            .map(t => new Date(t.date).getTime())
            .filter(t => !isNaN(t));
          
          if (validDates.length > 0) {
            start = startOfMonth(new Date(Math.min(...validDates)));
          }
        }

        if (!isValid(start)) start = startOfMonth(now);

        const months = eachMonthOfInterval({ start, end: now });
        return months.map(month => {
          const monthTrans = transactions.filter(t => isSameMonth(safeDate(t.date), month));
          return {
            date: format(month, 'MMM/yy', { locale: ptBR }),
            income: monthTrans.filter(t => t.type === 'income').reduce((sum, t) => sum + Number(t.amount || 0), 0),
            expense: monthTrans.filter(t => t.type === 'expense').reduce((sum, t) => sum + Number(t.amount || 0), 0),
          };
        });
      } else {
        let daysCount = 7;
        if (range === '12d') daysCount = 12;
        if (range === '28d') daysCount = 28;
        if (range === '1m') daysCount = 30;

        const start = subDays(now, daysCount - 1);
        const days = eachDayOfInterval({ start, end: now });

        return days.map(day => {
          const dayTransactions = transactions.filter(t => isSameDay(safeDate(t.date), day));
          return {
            date: format(day, 'dd/MM', { locale: ptBR }),
            income: dayTransactions.filter(t => t.type === 'income').reduce((sum, t) => sum + Number(t.amount || 0), 0),
            expense: dayTransactions.filter(t => t.type === 'expense').reduce((sum, t) => sum + Number(t.amount || 0), 0),
          };
        });
      }
    } catch (e) {
      console.error("Error calculating dailyData:", e);
      return [];
    }
  }, [range, transactions]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground animate-pulse font-medium">
        Carregando dados...
      </div>
    );
  }

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, staggerChildren: 0.1 }
    }
  };

  const cardVariants = {
    hidden: { opacity: 0, scale: 0.95 },
    visible: { opacity: 1, scale: 1 }
  };

  return (
    <motion.div 
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="space-y-6 lg:space-y-10 pb-10"
    >
      <header>
        <h2 className="text-3xl lg:text-4xl font-black tracking-tight text-foreground">Resumo</h2>
        <p className="text-sm text-muted-foreground mt-1 font-medium">Controle financeiro inteligente e rápido.</p>
      </header>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Saldo Total', value: stats.balance, icon: DollarSign, color: stats.balance >= 0 ? 'text-primary' : 'text-red-600', prefix: 'R$' },
          { label: 'Receitas (Mês)', value: stats.income, icon: ArrowUpRight, color: 'text-green-600', prefix: '+R$' },
          { label: 'Despesas (Mês)', value: stats.expense, icon: ArrowDownRight, color: 'text-red-600', prefix: '-R$', isClickable: true, onClick: () => setIsMonthExpenseModalOpen(true) },
          { label: 'Previsão Próx. Mês', value: nextMonthTotal, icon: CalendarClock, color: 'text-orange-500', prefix: 'R$', isClickable: true, onClick: handleOpenNextMonthModal }
        ].map((stat, i) => (
          <motion.div 
            key={i}
            variants={cardVariants}
            onClick={stat.onClick}
            className={`p-6 rounded-[2rem] border border-secondary bg-background shadow-sm hover:shadow-xl hover:border-primary/20 transition-all duration-300 group ${stat.isClickable ? 'cursor-pointer hover:border-primary/50' : ''}`}
          >
            <div className="flex justify-between items-center mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground group-hover:text-primary transition-colors">{stat.label}</span>
              <stat.icon size={18} className={stat.color} />
            </div>
            <p className={`text-2xl font-black ${stat.color}`}>
              {stat.prefix} {stat.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <motion.div 
          variants={cardVariants}
          className="lg:col-span-2 p-6 rounded-[2.5rem] border border-secondary bg-background shadow-sm h-[400px] flex flex-col"
        >
          <h3 className="font-bold mb-6 text-foreground flex items-center gap-2 px-2">
            <PieChart size={20} className="text-primary" /> Maiores Gastos
          </h3>
          <div className="flex-1">
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <RePieChart>
                  <Pie 
                    data={categoryData} 
                    cx="50%" 
                    cy="50%" 
                    innerRadius={70} 
                    outerRadius={95} 
                    paddingAngle={8} 
                    dataKey="value"
                    stroke="none"
                  >
                    {categoryData.map((entry) => <Cell key={`cell-${entry.name}`} fill={entry.color} />)}
                  </Pie>
                  <Tooltip 
                    formatter={(value: any) => `R$ ${Number(value).toLocaleString('pt-BR')}`}
                    contentStyle={{ backgroundColor: theme === 'dark' ? '#0f172a' : '#fff', border: 'none', borderRadius: '16px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                  />
                  <Legend iconType="circle" />
                </RePieChart>
              </ResponsiveContainer>
            ) : <div className="h-full flex items-center justify-center text-muted-foreground italic text-sm">Sem gastos registrados</div>}
          </div>
        </motion.div>

        <motion.div 
          variants={cardVariants}
          className="lg:col-span-3 p-6 rounded-[2.5rem] border border-secondary bg-background shadow-sm h-[400px] flex flex-col relative"
        >
          <div className="flex justify-between items-center mb-6 px-2">
            <h3 className="font-bold text-foreground flex items-center gap-2">
              <TrendingUp size={20} className="text-primary" /> Fluxo de Caixa
            </h3>
            
            <div className="relative group">
              <select 
                value={range}
                onChange={(e) => setRange(e.target.value as RangeOption)}
                className="appearance-none bg-secondary/50 border border-secondary text-[10px] font-black uppercase tracking-widest px-4 py-2 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer hover:bg-secondary transition-colors text-foreground"
              >
                <option value="7d">7 dias</option>
                <option value="12d">12 dias</option>
                <option value="28d">28 dias</option>
                <option value="1m">1 mês</option>
                <option value="6m">6 meses</option>
                <option value="all">Tudo</option>
              </select>
              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
            </div>
          </div>

          <div className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#1e293b' : '#f1f5f9'} />
                <XAxis dataKey="date" fontSize={10} tickLine={false} axisLine={false} fontWeight="700" dy={10} />
                <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v}`} />
                <Tooltip 
                  cursor={{ fill: theme === 'dark' ? '#1e293b' : '#f8fafc' }}
                  contentStyle={{ backgroundColor: theme === 'dark' ? '#0f172a' : '#fff', border: 'none', borderRadius: '16px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} 
                />
                <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} name="Receita" barSize={range.includes('d') ? 12 : 30} />
                <Bar dataKey="expense" fill="#ef4444" radius={[6, 6, 0, 0]} name="Despesa" barSize={range.includes('d') ? 12 : 30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      <motion.div 
        variants={cardVariants}
        className="p-8 rounded-[2.5rem] border border-secondary bg-background shadow-sm overflow-hidden"
      >
        <div className="flex justify-between items-center mb-8">
          <h3 className="font-bold text-xl text-foreground">Últimas Atividades</h3>
          <button 
            onClick={() => navigate('/transactions')} 
            className="px-4 py-2 rounded-xl bg-secondary text-primary text-xs font-black uppercase tracking-widest hover:bg-primary hover:text-secondary transition-all"
          >
            Ver Histórico
          </button>
        </div>
        <div className="space-y-2">
          {(transactions || []).slice(0, 5).map((t, idx) => (
            <motion.div 
              key={t.id} 
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="flex items-center justify-between py-4 px-4 rounded-2xl hover:bg-secondary/30 transition-colors group cursor-default"
            >
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-black shadow-inner ${t.type === 'income' ? 'bg-green-500/10 text-green-600' : 'bg-red-500/10 text-red-600'}`}>
                  {(t.title || '?')[0].toUpperCase()}
                </div>
                <div>
                  <p className="font-bold text-foreground group-hover:text-primary transition-colors">{t.title}</p>
                  <p className="text-[10px] text-muted-foreground uppercase font-black tracking-tighter opacity-70">
                    {t.payment_method} • {format(safeDate(t.date), 'dd MMM yyyy', { locale: ptBR })}
                  </p>
                </div>
              </div>
              <p className={`font-black text-lg ${t.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                {t.type === 'income' ? '+' : '-'} R$ {Number(t.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
            </motion.div>
          ))}
          {(transactions || []).length === 0 && (
            <div className="text-center py-10 text-muted-foreground italic font-medium">Nenhuma transação este mês.</div>
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {isNextMonthModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setIsNextMonthModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-background border border-secondary p-6 lg:p-8 rounded-[2.5rem] w-full max-w-lg shadow-2xl relative z-10 max-h-[80vh] flex flex-col"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-2xl font-black text-foreground tracking-tight">Previsão Próximo Mês</h3>
                <button onClick={() => setIsNextMonthModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                  <XCircle size={24} />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto pr-2 space-y-3">
                {isLoadingNextMonth ? (
                  <div className="flex justify-center items-center h-32">
                    <Loader2 className="animate-spin text-primary" size={32} />
                  </div>
                ) : nextMonthExpenses.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground italic">Nenhuma previsão de gasto.</div>
                ) : (
                  nextMonthExpenses.map(t => {
                    const isPaid = t.status === 'paid';
                    return (
                      <div key={t.id} className={`flex items-center justify-between p-4 rounded-2xl border border-secondary/50 bg-secondary/10 transition-all ${isPaid ? 'opacity-50' : ''}`}>
                        <div className="flex-1">
                          <p className={`font-bold text-foreground ${isPaid ? 'line-through' : ''}`}>{t.title}</p>
                          <p className="text-xs text-muted-foreground uppercase font-black tracking-tighter">
                            {format(safeDate(t.date), 'dd/MM/yyyy')}
                          </p>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className={`font-black ${isPaid ? 'text-muted-foreground line-through' : 'text-red-500'}`}>
                            R$ {Number(t.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                          <button
                            onClick={() => toggleNextMonthStatus(t.id, t.status)}
                            className={`p-2 rounded-full transition-colors ${isPaid ? 'text-green-500 bg-green-500/10' : 'text-muted-foreground hover:text-green-500 hover:bg-green-500/10'}`}
                            title={isPaid ? 'Marcar como pendente' : 'Marcar como pago'}
                          >
                            <CheckCircle size={20} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isMonthExpenseModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setIsMonthExpenseModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-background border border-secondary p-6 lg:p-8 rounded-[2.5rem] w-full max-w-lg shadow-2xl relative z-10 max-h-[80vh] flex flex-col"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-2xl font-black text-foreground tracking-tight">Maiores Despesas do Mês</h3>
                <button onClick={() => setIsMonthExpenseModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                  <XCircle size={24} />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto pr-2 space-y-3">
                {topMonthExpenses.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground italic">Nenhuma despesa este mês.</div>
                ) : (
                  topMonthExpenses.map(t => {
                    const cat = (categories || []).find(c => c.id === t.category_id) || { name: 'Outros', color: '#94a3b8' };
                    return (
                      <div key={t.id} className="flex items-center justify-between p-4 rounded-2xl border border-secondary/50 bg-secondary/10">
                        <div className="flex-1">
                          <p className="font-bold text-foreground">{t.title}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                            <span className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">{cat.name}</span>
                          </div>
                        </div>
                        <p className="font-black text-red-500">
                          R$ {Number(t.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
