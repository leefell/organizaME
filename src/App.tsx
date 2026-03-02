import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { TransactionForm } from './components/TransactionForm';
import { useKeyboardShortcut } from './hooks/useKeyboardShortcut';
import { useCategories } from './hooks/useCategories';
import { useTransactions } from './hooks/useTransactions';
import { useStore } from './store/useStore';
import { Plus } from 'lucide-react';

// Pages
import { DashboardPage } from './pages/DashboardPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { InstallmentsPage } from './pages/InstallmentsPage';
import { SettingsPage } from './pages/SettingsPage';
import { LoginPage } from './pages/LoginPage';

function App() {
  const [showForm, setShowForm] = useState(false);
  const { theme, isAuthenticated } = useStore();
  const { loadTransactions } = useTransactions();
  const { loadCategories } = useCategories();
  const location = useLocation();

  useKeyboardShortcut('n', () => {
    if (isAuthenticated) setShowForm(prev => !prev);
  });

  // Sync theme class with body/html
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    if (isAuthenticated) {
      const now = new Date();
      loadCategories();
      loadTransactions(now.getFullYear(), now.getMonth());
    }
  }, [isAuthenticated, loadCategories, loadTransactions]);

  const isShowFormAllowed = location.pathname === '/' || location.pathname === '/transactions';

  return (
    <Layout>
      <div className="flex flex-col min-h-full">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<DashboardPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/installments" element={<InstallmentsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        
        {/* Floating Add Button */}
        {isAuthenticated && isShowFormAllowed && (
          <button 
            onClick={() => setShowForm(true)}
            className="fixed bottom-6 right-6 lg:bottom-10 lg:right-10 flex items-center gap-2 bg-primary text-secondary px-6 py-4 rounded-3xl font-black shadow-2xl hover:scale-105 active:scale-95 transition-all z-40 lg:px-8 lg:py-5"
          >
            <Plus size={24} />
            <span className="hidden sm:inline">Nova Transação</span>
          </button>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-background border border-secondary p-6 lg:p-10 rounded-[2.5rem] w-full max-w-lg shadow-2xl shadow-black/20">
            <h3 className="text-xl lg:text-2xl font-black mb-8 text-foreground text-center tracking-tight">Nova Transação</h3>
            <TransactionForm onClose={() => setShowForm(false)} />
          </div>
        </div>
      )}
    </Layout>
  );
}

export default App;
