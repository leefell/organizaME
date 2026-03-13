import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { TransactionForm } from './components/TransactionForm';
import { useKeyboardShortcut } from './hooks/useKeyboardShortcut';
import { useCategories } from './hooks/useCategories';
import { useTransactions } from './hooks/useTransactions';
import { useStore } from './store/useStore';
import { Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// Pages
import { DashboardPage } from './pages/DashboardPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { InstallmentsPage } from './pages/InstallmentsPage';
import { SettingsPage } from './pages/SettingsPage';
import { LoginPage } from './pages/LoginPage';

function App() {
  const [showForm, setShowForm] = useState(false);
  const { theme, isAuthenticated, refreshTrigger } = useStore();
  const { loadTransactions, loadNextMonthTotal } = useTransactions();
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
    if (isAuthenticated && location.pathname !== '/login') {
      const now = new Date();
      loadCategories();
      loadTransactions(now.getFullYear(), now.getMonth());
      loadNextMonthTotal();
    }
  }, [isAuthenticated, location.pathname, loadCategories, loadTransactions, loadNextMonthTotal, refreshTrigger]);

  const isShowFormAllowed = location.pathname === '/' || location.pathname === '/transactions';

  return (
    <Layout>
      <div className="flex flex-col min-h-full">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-1"
          >
            <Routes location={location}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<DashboardPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/installments" element={<InstallmentsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
        
        {/* Floating Add Button */}
        <AnimatePresence>
          {isAuthenticated && isShowFormAllowed && (
            <motion.button 
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowForm(true)}
              className="fixed bottom-6 right-6 lg:bottom-10 lg:right-10 flex items-center gap-2 bg-primary text-secondary px-6 py-4 rounded-[2rem] font-black shadow-2xl hover:shadow-primary/20 transition-all z-40 lg:px-8 lg:py-5 border-none outline-none"
            >
              <Plus size={24} />
              <span className="hidden sm:inline uppercase tracking-widest text-xs">Nova Transação</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowForm(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-background border border-secondary p-6 lg:p-10 rounded-[3rem] w-full max-w-lg shadow-2xl relative z-10"
            >
              <h3 className="text-2xl lg:text-3xl font-black mb-8 text-foreground text-center tracking-tight">Nova Transação</h3>
              <TransactionForm onClose={() => setShowForm(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Layout>
  );
}

export default App;
