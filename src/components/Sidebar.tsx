import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Home, List, Tag, Settings, PieChart, Sun, Moon, LogOut, Menu, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { motion, AnimatePresence } from 'framer-motion';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const SidebarItem = ({ icon: Icon, label, to, onClick }: { icon: any, label: string, to: string, onClick?: () => void }) => (
  <NavLink 
    to={to}
    onClick={onClick}
    className={({ isActive }) => cn(
      "flex items-center gap-3 w-full px-4 py-3 text-sm font-bold transition-all rounded-2xl group",
      isActive ? "bg-primary text-secondary shadow-lg shadow-primary/20 scale-[1.02]" : "text-muted-foreground hover:bg-secondary/50 hover:text-primary"
    )}
  >
    <Icon size={20} className="transition-transform group-hover:scale-110" />
    {label}
  </NavLink>
);

export const Sidebar = () => {
  const { theme, toggleTheme, setAuthenticated } = useStore();
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    setAuthenticated(false);
    navigate('/login');
  };

  const navItems = [
    { to: '/', label: 'Início', icon: Home },
    { to: '/transactions', label: 'Transações', icon: List },
    { to: '/installments', label: 'Parcelamentos', icon: PieChart },
    { to: '/categories', label: 'Categorias', icon: Tag },
  ];

  return (
    <>
      {/* Mobile Header */}
      <div className="lg:hidden flex items-center justify-between p-4 border-b border-secondary bg-background sticky top-0 z-50">
        <h1 className="text-xl font-black tracking-tighter">organizaME</h1>
        <button onClick={() => setIsOpen(!isOpen)} className="p-2 text-primary bg-secondary/50 rounded-xl">
          {isOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Sidebar Overlay for Mobile */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden" 
            onClick={() => setIsOpen(false)} 
          />
        )}
      </AnimatePresence>

      {/* Sidebar Container */}
      <motion.div 
        className={cn(
          "fixed inset-y-0 left-0 w-72 bg-background border-r border-secondary p-6 flex flex-col gap-2 z-50 lg:static lg:translate-x-0 transition-none",
          !isOpen && "-translate-x-full lg:translate-x-0"
        )}
        initial={false}
        animate={isOpen ? { x: 0 } : {}}
      >
        <div className="px-4 py-6 mb-8 hidden lg:block">
          <h1 className="text-2xl font-black tracking-tighter text-primary">organizaME</h1>
        </div>
        
        <div className="flex-1 flex flex-col gap-2">
          {navItems.map((item) => (
            <SidebarItem 
              key={item.to}
              icon={item.icon} 
              label={item.label} 
              to={item.to}
              onClick={() => setIsOpen(false)}
            />
          ))}
        </div>

        <div className="mt-auto pt-6 border-t border-secondary flex flex-col gap-2">
          <button 
            onClick={toggleTheme}
            className="flex items-center gap-3 w-full px-4 py-3 text-sm font-bold transition-all rounded-2xl text-muted-foreground hover:bg-secondary/50 hover:text-primary group"
          >
            {theme === 'light' ? <Moon size={20} className="group-hover:rotate-12 transition-transform" /> : <Sun size={20} className="group-hover:rotate-90 transition-transform" />}
            {theme === 'light' ? 'Tema Escuro' : 'Tema Claro'}
          </button>
          <SidebarItem icon={Settings} label="Configurações" to="/settings" onClick={() => setIsOpen(false)} />
          <button 
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-4 py-3 text-sm font-bold transition-all rounded-2xl text-red-500 hover:bg-red-500/10 mt-2"
          >
            <LogOut size={20} />
            Sair
          </button>
        </div>
      </motion.div>
    </>
  );
};
