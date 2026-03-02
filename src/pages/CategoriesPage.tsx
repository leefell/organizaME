import { useState } from 'react';
import { useStore } from '../store/useStore';
import { apiRequest } from '../hooks/useApi';
import { Plus, Trash2, Tag } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';

export const CategoriesPage = () => {
  const { categories, isLoading, triggerRefresh } = useStore();
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#3b82f6');
  const [saving, setSaving] = useState(false);

  const addCategory = async () => {
    if (!newCatName.trim()) return;
    setSaving(true);
    try {
      await apiRequest('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ id: uuidv4(), name: newCatName, color: newCatColor }),
      });
      toast.success('Categoria adicionada');
      setNewCatName('');
      triggerRefresh();
    } catch (err) {
      toast.error('Erro ao adicionar');
    } finally {
      setSaving(false);
    }
  };

  const removeCategory = async (id: string) => {
    if(!window.confirm('Excluir esta categoria?')) return;
    try {
      await apiRequest(`/api/categories?id=${id}`, { method: 'DELETE' });
      toast.success('Removida');
      triggerRefresh();
    } catch (err) {
      toast.error('Erro ao remover');
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      className="max-w-5xl space-y-8 pb-20"
    >
      <header>
        <h2 className="text-3xl font-black tracking-tight text-foreground text-center sm:text-left">Categorias</h2>
        <p className="text-sm text-muted-foreground mt-1 font-medium text-center sm:text-left">Personalize a organização dos seus gastos.</p>
      </header>

      <div className="grid md:grid-cols-5 gap-8">
        <div className="md:col-span-2 space-y-6">
          <div className="bg-background border border-secondary p-8 rounded-[2.5rem] shadow-sm space-y-6 sticky top-24">
            <h3 className="font-black text-foreground flex items-center gap-2">
              <Plus size={20} className="text-primary" /> Nova Categoria
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-[0.2em] mb-2 text-muted-foreground ml-1">Nome</label>
                <input 
                  type="text" 
                  value={newCatName}
                  onChange={e => setNewCatName(e.target.value)}
                  placeholder="Ex: Assinaturas, Pets..."
                  className="w-full px-5 py-4 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground shadow-inner font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-[0.2em] mb-2 text-muted-foreground ml-1">Cor de Identificação</label>
                <input 
                  type="color" 
                  value={newCatColor}
                  onChange={e => setNewCatColor(e.target.value)}
                  className="w-full h-14 p-1 bg-background border border-secondary rounded-2xl cursor-pointer shadow-sm"
                />
              </div>
              <button 
                onClick={addCategory}
                disabled={saving}
                className="w-full py-4 bg-primary text-secondary rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50 shadow-xl shadow-primary/20"
              >
                {saving ? 'Salvando...' : 'Adicionar Categoria'}
              </button>
            </div>
          </div>
        </div>

        <div className="md:col-span-3 space-y-6">
          <h3 className="font-black text-foreground flex items-center gap-2 ml-2 uppercase text-xs tracking-widest opacity-60">
            <Tag size={16} /> Minhas Categorias ({categories?.length})
          </h3>
          <div className="grid gap-3">
            <AnimatePresence mode="popLayout">
              {isLoading ? (
                <p className="text-center py-10 text-muted-foreground animate-pulse font-bold">Carregando...</p>
              ) : categories?.length === 0 ? (
                <motion.div 
                  initial={{ opacity: 0 }} 
                  animate={{ opacity: 1 }}
                  className="text-center py-20 border-2 border-dashed border-secondary rounded-[2.5rem] text-muted-foreground font-medium"
                >
                  Nenhuma categoria personalizada encontrada.
                </motion.div>
              ) : (
                categories?.map((cat) => (
                  <motion.div 
                    layout
                    key={cat.id} 
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="flex items-center justify-between p-5 bg-background border border-secondary rounded-3xl group hover:shadow-lg hover:border-primary/20 transition-all cursor-default"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-5 h-5 rounded-full shadow-inner border-2 border-white/20" style={{ backgroundColor: cat.color }} />
                      <span className="font-black text-foreground text-lg tracking-tight">{cat.name}</span>
                    </div>
                    <button 
                      onClick={() => removeCategory(cat.id)}
                      className="p-3 text-muted-foreground hover:text-red-600 hover:bg-red-500/10 transition-all rounded-xl active:scale-90 opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 size={18} />
                    </button>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
