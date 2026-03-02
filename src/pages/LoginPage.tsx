import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { apiRequest } from '../hooks/useApi';
import toast from 'react-hot-toast';
import { Lock } from 'lucide-react';

export const LoginPage = () => {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { setAuthenticated } = useStore();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/api/auth', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      setAuthenticated(true);
      toast.success('Bem-vindo de volta!');
      navigate('/');
    } catch (err: any) {
      toast.error('Senha incorreta');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8 bg-secondary/20 p-8 rounded-3xl border border-secondary shadow-xl">
        <div className="text-center">
          <div className="mx-auto w-12 h-12 bg-primary text-secondary rounded-xl flex items-center justify-center mb-4">
            <Lock size={24} />
          </div>
          <h2 className="text-2xl font-bold text-foreground">organizaME Admin</h2>
          <p className="text-sm text-muted-foreground mt-2">Área restrita. Insira sua senha para acessar.</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua senha secreta"
              required
              className="w-full px-4 py-3 bg-background border border-secondary rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-primary text-secondary rounded-xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading ? 'Entrando...' : 'Acessar Painel'}
          </button>
        </form>
      </div>
    </div>
  );
};
