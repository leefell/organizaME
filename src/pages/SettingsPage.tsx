import { useStore } from '../store/useStore';
import toast from 'react-hot-toast';
import { apiRequest } from '../hooks/useApi';
import { motion } from 'framer-motion';
import { Database, ShieldAlert, Palette, Settings } from 'lucide-react';

export const SettingsPage = () => {
  const { toggleTheme, theme } = useStore();

  const handleReset = async () => {
    if(window.confirm('CUIDADO: Isso apagará TODAS as suas transações e categorias no BANCO DE DADOS. Tem certeza absoluta?')) {
      toast.error('Funcionalidade de reset total bloqueada por segurança via interface.');
    }
  };

  const handleInit = async () => {
    try {
      await apiRequest('/api/init');
      toast.success('Estrutura do banco validada!');
    } catch (err) {
      toast.error('Erro ao inicializar');
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <motion.div 
      initial="hidden" 
      animate="visible" 
      variants={{ visible: { transition: { staggerChildren: 0.1 } } }}
      className="max-w-2xl space-y-8 pb-20"
    >
      <header>
        <h2 className="text-3xl font-black tracking-tight text-foreground">Configurações</h2>
        <p className="text-sm text-muted-foreground mt-1 font-medium">Personalize seu ambiente de trabalho.</p>
      </header>
      
      <motion.div variants={itemVariants} className="bg-background border border-secondary p-8 rounded-[2.5rem] shadow-sm space-y-10">
        {/* Tema */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-primary">
            <Palette size={18} />
            <h3 className="font-bold uppercase text-[10px] tracking-widest">Aparência</h3>
          </div>
          <div className="flex items-center justify-between bg-secondary/20 p-4 rounded-3xl border border-secondary/50">
            <div>
              <p className="font-bold text-foreground">Tema Visual</p>
              <p className="text-xs text-muted-foreground">Alternar entre claro e escuro.</p>
            </div>
            <button 
              onClick={toggleTheme}
              className="px-6 py-2 bg-primary text-secondary rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20"
            >
              Ativar Modo {theme === 'light' ? 'Escuro' : 'Claro'}
            </button>
          </div>
        </section>

        {/* Administração */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-primary">
            <Database size={18} />
            <h3 className="font-bold uppercase text-[10px] tracking-widest">Sincronização</h3>
          </div>
          <div className="space-y-3">
            <button 
              onClick={handleInit}
              className="w-full text-left p-5 bg-blue-500/5 text-blue-600 border border-blue-500/10 rounded-3xl hover:bg-blue-500 hover:text-white transition-all group"
            >
              <div className="flex justify-between items-center font-bold">
                <span>Reparar Banco de Dados</span>
                <Settings size={16} className="group-hover:rotate-90 transition-transform" />
              </div>
              <p className="text-[10px] opacity-70 mt-1 uppercase font-bold tracking-tight">Verificar tabelas e esquemas no Postgres</p>
            </button>
          </div>
        </section>

        {/* Zona de Perigo */}
        <section className="space-y-4 pt-4 border-t border-secondary/50">
          <div className="flex items-center gap-2 text-red-500">
            <ShieldAlert size={18} />
            <h3 className="font-bold uppercase text-[10px] tracking-widest">Segurança</h3>
          </div>
          <div className="p-6 bg-red-500/5 border border-red-500/10 rounded-3xl space-y-4">
            <p className="text-xs text-muted-foreground leading-relaxed">
              As ações abaixo são <strong className="text-red-500">irreversíveis</strong>. 
              Ao apagar os dados, todas as transações e parcelas salvas na nuvem serão perdidas permanentemente.
            </p>
            <button 
              onClick={handleReset}
              className="px-6 py-3 bg-red-500/10 text-red-500 border border-red-500/20 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-red-500 hover:text-white transition-all w-full"
            >
              Apagar Todo o Histórico
            </button>
          </div>
        </section>
      </motion.div>

      <footer className="text-center">
        <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.2em]">organizaME v2.0 • Cloud Edition</p>
      </footer>
    </motion.div>
  );
};
