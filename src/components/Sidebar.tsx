import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Home, List, Tag, Settings, PieChart, Sun, Moon, LogOut, Menu, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const SidebarItem = ({ icon: Icon, label, to, onClick }: { icon: any, label: string, to: string, onClick?: () => void }) => (
  <NavLink 
    to={to}
    onClick={onClick}
    className={({ isActive }) => cn(
      "flex items-center gap-3 w-full px-4 py-3 text-sm font-medium transition-colors rounded-xl",
      isActive ? "bg-primary text-secondary" : "text-muted-foreground hover:bg-secondary/50 hover:text-primary"
    )}
  >
    <Icon size={20} />
    {label}
  </NavLink>
);

export const Sidebar = () => {
  const { theme, toggleTheme, setAuthenticated } = useStore();
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    // In a real app, you might want to call an API to clear the cookie
    // But since it's HttpOnly, we just redirect or let the next API call fail.
    // For simplicity, we just reset state.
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
        <h1 className="text-xl font-bold tracking-tight">organizaME</h1>
        <button onClick={() => setIsOpen(!isOpen)} className="p-2 text-primary">
          {isOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Sidebar Overlay for Mobile */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setIsOpen(false)} />
      )}

      {/* Sidebar Container */}
      <div className={cn(
        "fixed inset-y-0 left-0 w-64 bg-background border-r border-secondary p-4 flex flex-col gap-2 z-50 transition-transform lg:translate-x-0 lg:static",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="px-4 py-6 mb-4 hidden lg:block">
          <h1 className="text-xl font-bold tracking-tight">organizaME</h1>
        </div>
        
        <div className="flex-1 flex flex-col gap-1">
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

        <div className="mt-auto pt-4 border-t border-secondary flex flex-col gap-1">
          <button 
            onClick={toggleTheme}
            className="flex items-center gap-3 w-full px-4 py-3 text-sm font-medium transition-colors rounded-xl text-muted-foreground hover:bg-secondary/50 hover:text-primary"
          >
            {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
            {theme === 'light' ? 'Tema Escuro' : 'Tema Claro'}
          </button>
          <SidebarItem icon={Settings} label="Configurações" to="/settings" onClick={() => setIsOpen(false)} />
          <button 
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-4 py-3 text-sm font-medium transition-colors rounded-xl text-red-500 hover:bg-red-500/10"
          >
            <LogOut size={20} />
            Sair
          </button>
        </div>
      </div>
    </>
  );
};
