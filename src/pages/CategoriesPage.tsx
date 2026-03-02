import { useState } from 'react';
import { useStore } from '../store/useStore';
import { apiRequest } from '../hooks/useApi';
import { Plus, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import toast from 'react-hot-toast';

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
    <div className="max-w-4xl space-y-8">
      <header>
        <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Categorias</h2>
        <p className="text-sm text-muted-foreground mt-1 text-foreground/60">Personalize sua organização.</p>
      </header>

      <div className="grid md:grid-cols-2 gap-8">
        <div className="bg-background border border-secondary p-6 rounded-3xl shadow-sm h-fit space-y-6">
          <h3 className="font-bold text-foreground">Nova Categoria</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1 text-muted-foreground">Nome</label>
              <input 
                type="text" 
                value={newCatName}
                onChange={e => setNewCatName(e.target.value)}
                placeholder="Ex: Alimentação"
                className="w-full px-4 py-3 bg-background border border-secondary rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground shadow-inner"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1 text-muted-foreground">Cor</label>
              <input 
                type="color" 
                value={newCatColor}
                onChange={e => setNewCatColor(e.target.value)}
                className="w-full h-12 p-1 bg-background border border-secondary rounded-2xl cursor-pointer"
              />
            </div>
            <button 
              onClick={addCategory}
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 bg-primary text-secondary px-4 py-3 rounded-2xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 shadow-lg shadow-primary/10"
            >
              <Plus size={18} />
              {saving ? 'Adicionando...' : 'Adicionar'}
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="font-bold text-foreground">Minhas Categorias</h3>
          {isLoading ? (
            <p className="text-muted-foreground italic text-sm">Carregando...</p>
          ) : categories?.length === 0 ? (
            <div className="text-center py-10 border-2 border-dashed border-secondary rounded-3xl text-muted-foreground text-sm">
              Nenhuma categoria personalizada.
            </div>
          ) : (
            <div className="grid gap-3">
              {categories?.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between p-4 bg-background border border-secondary rounded-2xl group hover:shadow-md transition-all">
                  <div className="flex items-center gap-3">
                    <div className="w-4 h-4 rounded-full shadow-sm" style={{ backgroundColor: cat.color }} />
                    <span className="font-bold text-foreground text-sm">{cat.name}</span>
                  </div>
                  <button 
                    onClick={() => removeCategory(cat.id)}
                    className="p-2 text-muted-foreground hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
