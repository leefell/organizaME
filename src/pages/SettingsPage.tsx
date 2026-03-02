import { useStore } from '../store/useStore';
import toast from 'react-hot-toast';
import { apiRequest } from '../hooks/useApi';

export const SettingsPage = () => {
  const { toggleTheme, theme } = useStore();

  const handleReset = async () => {
    if(window.confirm('CUIDADO: Isso apagará TODAS as suas transações e categorias no BANCO DE DADOS. Tem certeza absoluta?')) {
      // In a real app, you'd have an API route for this.
      // For now, let's just warn or implement a simple clear if needed.
      toast.error('Funcionalidade de reset total via API não implementada por segurança.');
    }
  };

  const handleInit = async () => {
    try {
      await apiRequest('/api/init');
      toast.success('Banco inicializado!');
    } catch (err) {
      toast.error('Erro ao inicializar');
    }
  };

  return (
    <div className="max-w-2xl space-y-8">
      <header>
        <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Configurações</h2>
        <p className="text-sm text-muted-foreground mt-1">Personalize sua experiência.</p>
      </header>
      
      <div className="bg-background border border-secondary p-6 rounded-3xl shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-foreground">Tema do Aplicativo</h3>
            <p className="text-xs text-muted-foreground">Escolha entre o modo claro e escuro.</p>
          </div>
          <button 
            onClick={toggleTheme}
            className="px-4 py-2 bg-secondary text-primary rounded-xl text-sm font-bold border border-secondary hover:bg-primary hover:text-secondary transition-all"
          >
            Mudar para {theme === 'light' ? 'Escuro' : 'Claro'}
          </button>
        </div>

        <div className="pt-6 border-t border-secondary">
          <h3 className="font-bold text-foreground mb-4">Administração</h3>
          <div className="space-y-4">
            <button 
              onClick={handleInit}
              className="w-full text-left px-4 py-3 bg-blue-500/10 text-blue-600 border border-blue-500/20 rounded-2xl text-sm font-bold hover:bg-blue-500 hover:text-white transition-all"
            >
              Inicializar Tabelas (Setup)
            </button>
            <p className="text-[10px] text-muted-foreground px-2 italic">Rode este comando ao fazer o primeiro deploy para criar as tabelas no Postgres.</p>
          </div>
        </div>

        <div className="pt-6 border-t border-secondary">
          <h3 className="font-bold text-red-600 mb-2">Zona de Perigo</h3>
          <p className="text-xs text-muted-foreground mb-4">Ações irreversíveis que afetam seus dados na nuvem.</p>
          
          <button 
            onClick={handleReset}
            className="px-4 py-2 bg-red-600/10 text-red-600 border border-red-600/20 rounded-xl text-xs font-bold hover:bg-red-600 hover:text-white transition-all"
          >
            Apagar Tudo (Reset Database)
          </button>
        </div>
      </div>
    </div>
  );
};
