
import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, ArrowUpRight, ArrowDownLeft, Wallet, Plus, X, 
  TrendingUp, BrainCircuit, LogOut, User, ShieldCheck, Database, 
  Trash2, Edit2, Server, Download, Link as LinkIcon, CheckCircle,
  Moon, Sun, Palette, Settings as SettingsIcon, AlertCircle, Eye, 
  EyeOff, Lock, Monitor, Bug, DatabaseZap, RefreshCw, ChevronRight, 
  Menu, Wifi, WifiOff, Zap, Search, Filter, Cpu
} from 'lucide-react';
import { 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area
} from 'recharts';

import { Transaction, Account, CreditCard, TransactionType, DateFilterMode } from './types';
import { CATEGORIES, INITIAL_ACCOUNTS } from './constants';
import { getFinancialInsights } from './services/geminiService';
import { generateToken, verifyToken } from './lib/auth';
import { 
  initDB, saveDB, getDB, exportDBForDBeaver, linkRealLocalFile, isFileLinked,
  getSetting, updateSetting, authenticateUser, seedTestData, resetDatabase
} from './lib/sqlite';
import { getLocalInsights, LocalInsight, generateLocalFinancialReport } from './lib/localAi';

const ACCENT_OPTIONS = [
  { name: 'Indigo', color: '#6366f1' },
  { name: 'Emerald', color: '#10b981' },
  { name: 'Rose', color: '#f43f5e' },
  { name: 'Amber', color: '#f59e0b' },
  { name: 'Violet', color: '#8b5cf6' },
];

const App: React.FC = () => {
  // --- States ---
  const [isDbReady, setIsDbReady] = useState(false);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('finance_pro_auth_token'));
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'home' | 'transactions' | 'accounts' | 'ai'>('home');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [accentColor, setAccentColor] = useState('#6366f1');

  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiInsights, setAiInsights] = useState<string | null>(null);
  const [localInsights, setLocalInsights] = useState<LocalInsight[]>([]);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const [txForm, setTxForm] = useState<Partial<Transaction>>({ 
    type: 'EXPENSE', amount: 0, description: '', date: new Date().toISOString().split('T')[0], categoryId: CATEGORIES[0].id, isConfirmed: true 
  });
  const [accForm, setAccForm] = useState<Partial<Account>>({ name: '', type: 'CHECKING', balance: 0, color: '#6366F1' });
  
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE'>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilterMode>('currentMonth');

  // --- Effects ---
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      const db = await initDB();
      loadDataFromDB(db);
      setTheme(getSetting('theme', 'light') as 'light' | 'dark');
      setAccentColor(getSetting('accent_color', '#6366f1'));
      setIsDbReady(true);
    };
    bootstrap();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    root.style.setProperty('--accent-color', accentColor);
  }, [theme, accentColor]);

  useEffect(() => {
    if (token) {
      const payload = verifyToken(token);
      if (payload) {
        setIsLoggedIn(true);
        localStorage.setItem('finance_pro_auth_token', token);
      }
    }
  }, [token]);

  // --- Core Functions ---
  const loadDataFromDB = (db: any) => {
    const accs = db.exec("SELECT * FROM accounts")[0]?.values.map(v => ({ 
      id: v[0], name: v[1], type: v[2], balance: v[3], color: v[4] 
    } as Account)) || [];
    
    const txs = db.exec("SELECT * FROM transactions ORDER BY date DESC")[0]?.values.map(v => ({ 
      id: v[0], description: v[1], amount: v[2], type: v[3], date: v[4], category_id: v[5], account_id: v[6]
    } as any)).map(t => ({
      id: t.id, description: t.description, amount: t.amount, type: t.type, 
      date: t.date, categoryId: t.category_id, accountId: t.account_id, isConfirmed: true
    } as Transaction)) || [];

    setAccounts(accs);
    setTransactions(txs);
    setLocalInsights(getLocalInsights(txs, accs));
  };

  const syncStateAndDB = async () => {
    const db = getDB();
    if (db) {
      loadDataFromDB(db);
      await saveDB();
    }
  };

  const handleSaveTransaction = async () => {
    const db = getDB(); if (!db || !txForm.amount) return;
    
    if (editingTx) {
      // Reverter impacto anterior
      if (editingTx.type === 'INCOME' && editingTx.accountId) db.run("UPDATE accounts SET balance = balance - ? WHERE id = ?", [editingTx.amount, editingTx.accountId]);
      else if (editingTx.type === 'EXPENSE' && editingTx.accountId) db.run("UPDATE accounts SET balance = balance + ? WHERE id = ?", [editingTx.amount, editingTx.accountId]);

      db.run("UPDATE transactions SET description=?, amount=?, type=?, date=?, category_id=?, account_id=? WHERE id=?", 
        [txForm.description, txForm.amount, txForm.type, txForm.date, txForm.categoryId, txForm.accountId || null, editingTx.id]);
    } else {
      const id = Date.now().toString();
      db.run("INSERT INTO transactions VALUES (?,?,?,?,?,?,?,?)", [id, txForm.description, txForm.amount, txForm.type, txForm.date, txForm.categoryId, txForm.accountId || null, null]);
    }

    // Aplicar novo impacto
    if (txForm.type === 'INCOME' && txForm.accountId) db.run("UPDATE accounts SET balance = balance + ? WHERE id = ?", [txForm.amount, txForm.accountId]);
    else if (txForm.type === 'EXPENSE' && txForm.accountId) db.run("UPDATE accounts SET balance = balance - ? WHERE id = ?", [txForm.amount, txForm.accountId]);

    await syncStateAndDB();
    setShowAddModal(false);
    setEditingTx(null);
  };

  const handleDeleteTransaction = async (id: string) => {
    const db = getDB(); const tx = transactions.find(t => t.id === id); if (!db || !tx) return;
    if (tx.type === 'INCOME' && tx.accountId) db.run("UPDATE accounts SET balance = balance - ? WHERE id = ?", [tx.amount, tx.accountId]);
    else if (tx.type === 'EXPENSE' && tx.accountId) db.run("UPDATE accounts SET balance = balance + ? WHERE id = ?", [tx.amount, tx.accountId]);
    db.run("DELETE FROM transactions WHERE id = ?", [id]);
    await syncStateAndDB();
    setShowAddModal(false);
  };

  const handleSaveAccount = async () => {
    const db = getDB(); if (!db) return;
    if (editingAccount) db.run("UPDATE accounts SET name=?, type=?, balance=?, color=? WHERE id=?", [accForm.name, accForm.type, accForm.balance, accForm.color, editingAccount.id]);
    else db.run("INSERT INTO accounts VALUES (?,?,?,?,?)", [`acc-${Date.now()}`, accForm.name, accForm.type, accForm.balance, accForm.color]);
    await syncStateAndDB();
    setShowAccountModal(false);
    setEditingAccount(null);
  };

  const generateReport = async () => {
    setIsAiLoading(true);
    setAiInsights(null);

    // Se estiver offline ou se não houver API Key, usa o Motor Local
    // Podemos "simular" um tempo de espera para parecer que está processando
    await new Promise(r => setTimeout(r, 1200));

    if (isOnline && process.env.API_KEY) {
      const report = await getFinancialInsights(transactions, accounts, []);
      if (report) {
        setAiInsights(report);
      } else {
        // Fallback se a API falhar
        setAiInsights(generateLocalFinancialReport(transactions, accounts));
      }
    } else {
      // Modo Local Puro
      setAiInsights(generateLocalFinancialReport(transactions, accounts));
    }
    
    setIsAiLoading(false);
  };

  // --- Computed ---
  const totalBalance = useMemo(() => accounts.reduce((sum, acc) => sum + acc.balance, 0), [accounts]);
  
  const monthlyStats = useMemo(() => {
    const now = new Date();
    const currentTxs = transactions.filter(t => {
      const d = new Date(t.date);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });
    const income = currentTxs.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0);
    const expense = currentTxs.filter(t => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
    return { income, expense };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
      const txDate = new Date(tx.date);
      const now = new Date();
      if (dateFilter === 'currentMonth') return txDate.getMonth() === now.getMonth() && txDate.getFullYear() === now.getFullYear();
      if (dateFilter === 'lastMonth') {
        const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        return txDate.getMonth() === last.getMonth() && txDate.getFullYear() === last.getFullYear();
      }
      return true;
    });
  }, [transactions, typeFilter, dateFilter]);

  const trajectoryChartData = useMemo(() => {
    const groups: Record<string, { dateLabel: string, income: number, expense: number, dateObj: number }> = {};
    transactions.slice(0, 20).forEach(t => {
      const d = new Date(t.date);
      const dateKey = t.date;
      const dateLabel = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
      if (!groups[dateKey]) groups[dateKey] = { dateLabel, income: 0, expense: 0, dateObj: d.getTime() };
      if (t.type === 'INCOME') groups[dateKey].income += t.amount; else groups[dateKey].expense += t.amount;
    });
    return Object.values(groups).sort((a, b) => a.dateObj - b.dateObj);
  }, [transactions]);

  // --- UI Nav Item ---
  const NavItem = ({ id, icon: Icon, label }: { id: typeof activeTab, icon: any, label: string }) => (
    <button 
      onClick={() => setActiveTab(id)}
      className={`w-full flex items-center gap-4 px-5 py-4 rounded-2xl transition-all duration-300 ${activeTab === id ? 'bg-accent text-white shadow-xl shadow-accent/20' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
    >
      <Icon size={22} className={activeTab === id ? 'scale-110' : ''} />
      {isSidebarOpen && <span className="font-bold text-sm tracking-tight">{label}</span>}
      {isSidebarOpen && activeTab === id && <ChevronRight size={16} className="ml-auto opacity-50" />}
    </button>
  );

  if (!isDbReady) return (
    <div className="flex h-screen items-center justify-center bg-slate-950 text-white flex-col gap-6">
      <div className="w-16 h-16 border-4 border-t-accent border-slate-800 rounded-full animate-spin shadow-[0_0_20px_rgba(var(--accent-color),0.3)]"></div>
      <p className="text-[10px] font-black uppercase tracking-[0.4em] animate-pulse">Iniciando Kernel Local</p>
    </div>
  );

  if (!isLoggedIn) return <LoginScreen onAuthenticated={setToken} theme={theme} />;

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-500 overflow-hidden text-slate-900 dark:text-slate-100 font-['Inter']">
      
      {/* Sidebar - Desktop/Tablet */}
      <aside className={`hidden md:flex flex-col bg-white dark:bg-slate-900 border-r dark:border-slate-800 p-6 z-30 transition-all duration-500 ease-in-out ${isSidebarOpen ? 'w-80' : 'w-24'}`}>
        <div className="flex items-center gap-4 mb-12 px-2">
          <div className="min-w-[44px] h-11 bg-accent rounded-xl flex items-center justify-center text-white shadow-xl shadow-accent/30"><ShieldCheck size={24} /></div>
          {isSidebarOpen && (
            <div>
              <h1 className="font-black text-xl tracking-tighter leading-none">FinancePro</h1>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-1">Enterprise local v2</p>
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-3">
          <NavItem id="home" icon={LayoutDashboard} label="Dashboard" />
          <NavItem id="transactions" icon={TrendingUp} label="Movimentações" />
          <NavItem id="accounts" icon={Wallet} label="Minha Carteira" />
          <NavItem id="ai" icon={BrainCircuit} label="Inteligência Artificial" />
        </nav>

        <div className="mt-auto space-y-3">
          <button onClick={() => setShowSettingsModal(true)} className="w-full flex items-center gap-4 px-5 py-4 text-slate-400 hover:text-accent transition-colors"><SettingsIcon size={22} />{isSidebarOpen && <span className="font-bold text-sm">Ajustes</span>}</button>
          <button onClick={() => { localStorage.removeItem('finance_pro_auth_token'); setIsLoggedIn(false); }} className="w-full flex items-center gap-4 px-5 py-4 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-2xl transition-colors"><LogOut size={22} />{isSidebarOpen && <span className="font-bold text-sm">Sair</span>}</button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        <header className="h-24 flex items-center justify-between px-8 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b dark:border-slate-800 shrink-0 z-20">
          <div className="flex items-center gap-6">
             <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="hidden md:block text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"><Menu size={24} /></button>
             <div className="flex flex-col">
                <h2 className="text-xl font-black tracking-tight capitalize">{activeTab === 'home' ? 'Painel Executivo' : activeTab === 'transactions' ? 'Livro de Caixa' : activeTab === 'accounts' ? 'Ativos Financeiros' : 'Insights Estratégicos'}</h2>
                <div className="flex items-center gap-2 mt-1">
                  {isOnline && process.env.API_KEY ? 
                    <span className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full text-[8px] font-black uppercase tracking-widest border border-emerald-500/20"><Wifi size={10} /> Cloud Active</span> : 
                    <span className="flex items-center gap-1.5 px-2 py-0.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-full text-[8px] font-black uppercase tracking-widest border border-amber-500/20"><Cpu size={10} /> Local Engine</span>
                  }
                </div>
             </div>
          </div>
          
          <div className="flex items-center gap-4">
             <button onClick={() => { setEditingTx(null); setTxForm({ type: 'EXPENSE', amount: 0, description: '', date: new Date().toISOString().split('T')[0], categoryId: CATEGORIES[0].id, isConfirmed: true }); setShowAddModal(true); }} className="bg-accent text-white px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-widest shadow-2xl shadow-accent/30 hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
               <Plus size={18} /> <span className="hidden sm:inline">Lançar Transação</span>
             </button>
          </div>
        </header>

        {/* Filters Bar - Home/Transactions */}
        {(activeTab === 'home' || activeTab === 'transactions') && (
          <div className="px-8 py-4 bg-white/40 dark:bg-slate-900/40 border-b dark:border-slate-800 flex items-center gap-3 overflow-x-auto hide-scrollbar">
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl mr-2"><Filter size={14} className="text-slate-400" /><span className="text-[10px] font-black uppercase text-slate-400">Filtros</span></div>
            {(['currentMonth', 'lastMonth', 'all'] as DateFilterMode[]).map(mode => (
              <button key={mode} onClick={() => setDateFilter(mode)} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${dateFilter === mode ? 'bg-accent text-white shadow-lg shadow-accent/10' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200'}`}>
                {mode === 'currentMonth' ? 'Mês Atual' : mode === 'lastMonth' ? 'Anterior' : 'Todo Período'}
              </button>
            ))}
          </div>
        )}

        {/* Content Scroller */}
        <main className="flex-1 overflow-y-auto p-6 md:p-10 hide-scrollbar pb-32 md:pb-10 bg-slate-50/50 dark:bg-slate-950/50">
          <div className="max-w-7xl mx-auto space-y-10">
            
            {activeTab === 'home' && (
              <div className="space-y-12 animate-in fade-in duration-1000">
                {/* Hero Dashboard Section */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-1 bg-accent rounded-[40px] p-10 text-white shadow-2xl shadow-accent/20 relative overflow-hidden group">
                     <div className="absolute -right-10 -bottom-10 opacity-10 group-hover:scale-125 transition-transform duration-700"><ShieldCheck size={200} /></div>
                     <p className="text-white/60 text-xs font-black uppercase tracking-[0.2em] mb-3">Patrimônio Líquido SQLite</p>
                     <h2 className="text-5xl font-black tracking-tighter mb-10">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalBalance)}</h2>
                     <div className="flex items-center gap-3 bg-white/10 w-fit px-4 py-2 rounded-2xl border border-white/10 backdrop-blur-md">
                        <Zap size={16} className="text-amber-300" />
                        <span className="text-[10px] font-black uppercase tracking-widest">Processamento Local Ativo</span>
                     </div>
                  </div>
                  
                  <div className="bg-white dark:bg-slate-900 rounded-[40px] p-10 border dark:border-slate-800 shadow-sm flex flex-col justify-between">
                     <div>
                        <div className="flex items-center gap-3 mb-2"><div className="w-2 h-2 rounded-full bg-emerald-500"></div><p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Receitas (Mês)</p></div>
                        <h3 className="text-4xl font-black text-emerald-500 tracking-tighter">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(monthlyStats.income)}</h3>
                     </div>
                     <div className="mt-8 flex items-center justify-between text-[10px] font-black text-slate-400 uppercase">
                        <span>Meta mensal</span>
                        <span className="text-emerald-500">85% Atingida</span>
                     </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 rounded-[40px] p-10 border dark:border-slate-800 shadow-sm flex flex-col justify-between">
                     <div>
                        <div className="flex items-center gap-3 mb-2"><div className="w-2 h-2 rounded-full bg-rose-500"></div><p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Despesas (Mês)</p></div>
                        <h3 className="text-4xl font-black text-rose-500 tracking-tighter">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(monthlyStats.expense)}</h3>
                     </div>
                     <div className="mt-8 flex items-center justify-between text-[10px] font-black text-slate-400 uppercase">
                        <span>Budget Livre</span>
                        <span className="text-rose-500">Crítico</span>
                     </div>
                  </div>
                </div>

                {/* Local Insights Strip */}
                <section>
                   <div className="flex items-center gap-4 mb-6">
                      <Zap size={20} className="text-amber-500" />
                      <h3 className="font-black text-sm uppercase tracking-[0.2em] text-slate-400">Diagnóstico de Borda (Offline)</h3>
                   </div>
                   <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                      {localInsights.map((ins, i) => (
                        <div key={i} className={`p-8 rounded-[32px] border-2 flex items-start gap-6 transition-all hover:scale-[1.02] ${
                          ins.type === 'warning' ? 'bg-rose-50/30 dark:bg-rose-950/10 border-rose-100 dark:border-rose-900/30 text-rose-600' :
                          ins.type === 'success' ? 'bg-emerald-50/30 dark:bg-emerald-950/10 border-emerald-100 dark:border-emerald-900/30 text-emerald-600' :
                          'bg-indigo-50/30 dark:bg-indigo-950/10 border-indigo-100 dark:border-indigo-900/30 text-indigo-600'
                        }`}>
                           <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl shadow-sm shrink-0"><AlertCircle size={24} /></div>
                           <div>
                              <p className="font-black text-[10px] uppercase tracking-widest mb-2 opacity-60">{ins.title}</p>
                              <p className="text-sm font-bold leading-relaxed">{ins.message}</p>
                           </div>
                        </div>
                      ))}
                      {localInsights.length === 0 && <div className="p-10 border-2 border-dashed dark:border-slate-800 rounded-[32px] text-center text-slate-400 text-xs italic">Aguardando mais dados para gerar insights locais...</div>}
                   </div>
                </section>

                {/* Chart & Accounts Section */}
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-10">
                   <div className="xl:col-span-2 bg-white dark:bg-slate-900 rounded-[44px] p-10 border dark:border-slate-800 shadow-sm">
                      <div className="flex justify-between items-center mb-10">
                         <h3 className="font-black text-xl tracking-tighter">Fluxo Analítico</h3>
                         <div className="flex gap-2">
                            <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 text-emerald-600 rounded-lg text-[8px] font-black uppercase tracking-widest">Receitas</div>
                            <div className="flex items-center gap-2 px-3 py-1 bg-rose-500/10 text-rose-600 rounded-lg text-[8px] font-black uppercase tracking-widest">Gastos</div>
                         </div>
                      </div>
                      <div className="h-80 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={trajectoryChartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#1e293b' : '#f1f5f9'} />
                            <XAxis dataKey="dateLabel" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(val) => `R$${val}`} />
                            <Tooltip contentStyle={{ backgroundColor: theme === 'dark' ? '#0f172a' : '#fff', borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px' }} />
                            <Area type="monotone" dataKey="income" stroke="#10b981" fill="#10b981" fillOpacity={0.05} strokeWidth={4} />
                            <Area type="monotone" dataKey="expense" stroke="#ef4444" fill="#ef4444" fillOpacity={0.05} strokeWidth={4} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                   </div>

                   <div className="space-y-6">
                      <div className="flex justify-between items-center mb-2 px-2">
                        <h3 className="font-black text-sm uppercase tracking-widest text-slate-400">Contas Principais</h3>
                        <button onClick={() => setActiveTab('accounts')} className="text-accent text-[10px] font-black uppercase hover:underline">Ver Todas</button>
                      </div>
                      {accounts.slice(0, 3).map(acc => (
                        <div key={acc.id} onClick={() => { setEditingAccount(acc); setAccForm(acc); setShowAccountModal(true); }} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border dark:border-slate-800 flex items-center gap-5 hover:scale-[1.03] transition-all cursor-pointer shadow-sm group">
                           <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 group-hover:rotate-12 transition-transform" style={{ backgroundColor: acc.color }}><Wallet size={24} /></div>
                           <div className="min-w-0">
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest truncate mb-1">{acc.name}</p>
                              <p className="text-xl font-black tracking-tighter truncate">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(acc.balance)}</p>
                           </div>
                        </div>
                      ))}
                      {accounts.length === 0 && <div className="p-10 border-2 border-dashed dark:border-slate-800 rounded-3xl text-center text-slate-400 text-xs italic">Nenhuma conta cadastrada.</div>}
                   </div>
                </div>
              </div>
            )}

            {activeTab === 'transactions' && (
              <div className="space-y-8 animate-in slide-in-from-right duration-700">
                 <div className="bg-white dark:bg-slate-900 rounded-[44px] border dark:border-slate-800 shadow-sm overflow-hidden">
                    <div className="p-10 border-b dark:border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                       <div>
                          <h2 className="text-2xl font-black tracking-tighter uppercase mb-1">Registro Financeiro</h2>
                          <p className="text-xs text-slate-400 font-medium">Histórico consolidado no banco local</p>
                       </div>
                       <div className="flex gap-2 p-1 bg-slate-50 dark:bg-slate-950 rounded-2xl">
                          {(['ALL', 'INCOME', 'EXPENSE'] as any[]).map(t => (
                            <button key={t} onClick={() => setTypeFilter(t)} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${typeFilter === t ? 'bg-white dark:bg-slate-800 shadow-md text-accent' : 'text-slate-500'}`}>
                              {t === 'ALL' ? 'Todos' : t === 'INCOME' ? 'Receitas' : 'Despesas'}
                            </button>
                          ))}
                       </div>
                    </div>
                    <div className="overflow-x-auto">
                       <table className="w-full text-left">
                          <thead className="bg-slate-50 dark:bg-slate-950/50 text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">
                             <tr>
                                <th className="px-10 py-5">Data</th>
                                <th className="px-10 py-5">Descrição</th>
                                <th className="px-10 py-5">Categoria</th>
                                <th className="px-10 py-5 text-right">Valor</th>
                             </tr>
                          </thead>
                          <tbody className="divide-y dark:divide-slate-800">
                             {filteredTransactions.map(tx => {
                                const cat = CATEGORIES.find(c => c.id === tx.categoryId);
                                return (
                                  <tr key={tx.id} onClick={() => { setEditingTx(tx); setTxForm(tx); setShowAddModal(true); }} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors group">
                                     <td className="px-10 py-7 text-xs font-bold text-slate-400">{new Date(tx.date).toLocaleDateString('pt-BR')}</td>
                                     <td className="px-10 py-7">
                                        <div className="flex flex-col">
                                           <span className="text-sm font-black tracking-tight">{tx.description}</span>
                                           <span className="text-[9px] font-black uppercase text-slate-400 mt-1">Ref: {tx.id.slice(-6)}</span>
                                        </div>
                                     </td>
                                     <td className="px-10 py-7">
                                        <div className="flex items-center gap-3">
                                           <span className="text-xl">{cat?.icon}</span>
                                           <span className="text-[10px] font-black uppercase text-slate-400">{cat?.name}</span>
                                        </div>
                                     </td>
                                     <td className={`px-10 py-7 text-right font-black text-lg tracking-tighter ${tx.type === 'INCOME' ? 'text-emerald-500' : 'text-slate-900 dark:text-white'}`}>
                                        {tx.type === 'INCOME' ? '+' : '-'} {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(tx.amount)}
                                     </td>
                                  </tr>
                                );
                             })}
                             {filteredTransactions.length === 0 && <tr><td colSpan={4} className="py-20 text-center text-slate-400 text-xs italic">Nenhuma transação encontrada para os filtros aplicados.</td></tr>}
                          </tbody>
                       </table>
                    </div>
                 </div>
              </div>
            )}

            {activeTab === 'accounts' && (
              <div className="space-y-10 animate-in slide-in-from-right duration-700">
                 <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
                    <div>
                       <h2 className="text-3xl font-black tracking-tighter uppercase mb-1">Minha Carteira SQL</h2>
                       <p className="text-slate-400 text-xs font-medium">Gerencie suas contas e ativos digitais</p>
                    </div>
                    <button onClick={() => { setEditingAccount(null); setAccForm({ name: '', type: 'CHECKING', balance: 0, color: '#6366F1' }); setShowAccountModal(true); }} className="px-8 py-4 bg-accent text-white rounded-[24px] font-black text-xs uppercase tracking-widest shadow-2xl shadow-accent/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
                       <Plus size={20} /> Nova Conta / Ativo
                    </button>
                 </div>
                 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                    {accounts.map(acc => (
                      <div key={acc.id} onClick={() => { setEditingAccount(acc); setAccForm(acc); setShowAccountModal(true); }} className="bg-white dark:bg-slate-900 p-8 rounded-[40px] border dark:border-slate-800 shadow-sm hover:border-accent transition-all cursor-pointer group relative overflow-hidden flex flex-col justify-between min-h-[220px]">
                         <div className="absolute top-0 right-0 p-6 opacity-0 group-hover:opacity-100 transition-opacity"><Edit2 size={18} className="text-slate-300" /></div>
                         <div className="w-16 h-16 rounded-[24px] flex items-center justify-center text-white shadow-xl mb-10 group-hover:scale-110 transition-transform" style={{ backgroundColor: acc.color }}><Wallet size={28} /></div>
                         <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">{acc.type}</p>
                            <h3 className="font-black text-xl tracking-tight mb-2 truncate">{acc.name}</h3>
                            <p className="text-2xl font-black text-accent tracking-tighter">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(acc.balance)}</p>
                         </div>
                      </div>
                    ))}
                    {accounts.length === 0 && <div className="col-span-full py-20 border-2 border-dashed dark:border-slate-800 rounded-[40px] flex flex-col items-center justify-center text-slate-400 gap-4"><Database size={48} className="opacity-20" /><p className="font-black uppercase tracking-widest text-[10px]">Inicie seu portfólio clicando em "Nova Conta"</p></div>}
                 </div>
              </div>
            )}

            {activeTab === 'ai' && (
              <div className="max-w-5xl mx-auto space-y-12 animate-in zoom-in duration-700">
                 <div className="flex flex-col md:flex-row items-center gap-10 bg-accent/5 p-12 rounded-[56px] border border-accent/10 relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-20 opacity-5 pointer-events-none"><BrainCircuit size={300} /></div>
                    <div className="w-24 h-24 bg-accent text-white rounded-[32px] flex items-center justify-center shadow-2xl shrink-0"><BrainCircuit size={48} /></div>
                    <div className="text-center md:text-left">
                       <h2 className="text-3xl font-black tracking-tighter mb-2">Central de Insights Híbrida</h2>
                       <p className="text-slate-500 dark:text-slate-400 text-sm max-w-xl">Inteligência de borda rodando localmente no seu dispositivo unida ao poder generativo do Gemini na nuvem quando disponível.</p>
                    </div>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <div className="bg-white dark:bg-slate-900 p-10 rounded-[48px] border dark:border-slate-800 shadow-sm flex flex-col">
                       <div className="flex items-center justify-between mb-8">
                          <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-3"><Zap size={18} className="text-amber-500" /> Diagnóstico Local</h3>
                          <span className="text-[8px] font-black px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-slate-400 uppercase tracking-widest">Latência Zero</span>
                       </div>
                       <div className="flex-1 space-y-6">
                          {localInsights.map((ins, i) => (
                             <div key={i} className="flex gap-4 p-5 rounded-3xl bg-slate-50 dark:bg-slate-950 border dark:border-slate-800">
                                <CheckCircle size={18} className="text-emerald-500 shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                   <p className="font-black text-[10px] uppercase tracking-widest text-slate-400">{ins.title}</p>
                                   <p className="text-xs font-bold leading-relaxed">{ins.message}</p>
                                </div>
                             </div>
                          ))}
                          {localInsights.length === 0 && <div className="flex flex-col items-center justify-center py-20 text-center gap-4 opacity-30"><AlertCircle size={32} /><p className="text-[10px] font-black uppercase tracking-widest">Sem alertas locais no momento</p></div>}
                       </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-10 rounded-[48px] border dark:border-slate-800 shadow-sm flex flex-col min-h-[500px]">
                       <div className="flex items-center justify-between mb-8">
                          <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-3"><BrainCircuit size={18} className="text-accent" /> IA Generativa</h3>
                          <span className={`text-[8px] font-black px-2 py-0.5 rounded uppercase tracking-widest ${isOnline && process.env.API_KEY ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>{isOnline && process.env.API_KEY ? 'Cloud' : 'Local'}</span>
                       </div>
                       
                       <div className="flex-1 flex flex-col">
                          {isAiLoading ? (
                             <div className="flex-1 flex flex-col items-center justify-center gap-6 py-20">
                                <div className="w-12 h-12 border-4 border-t-accent border-slate-200 dark:border-slate-700 rounded-full animate-spin"></div>
                                <p className="text-[10px] font-black uppercase tracking-[0.4em] animate-pulse">Processando Dados...</p>
                             </div>
                          ) : aiInsights ? (
                             <div className="prose dark:prose-invert prose-slate max-w-none text-sm leading-relaxed whitespace-pre-wrap">{aiInsights}</div>
                          ) : (
                             <div className="flex-1 flex flex-col items-center justify-center text-center gap-8 py-20">
                                <div className="w-20 h-20 bg-slate-50 dark:bg-slate-800 rounded-[32px] flex items-center justify-center text-slate-300"><Monitor size={40} /></div>
                                <div>
                                   <p className="font-black text-lg tracking-tight mb-2">Relatório Estratégico</p>
                                   <p className="text-xs text-slate-400 max-w-xs mx-auto">
                                      {isOnline && process.env.API_KEY ? 'Gere uma análise profunda via Gemini Cloud.' : 'Gere um relatório completo usando o motor de heurística local (offline).'}
                                   </p>
                                </div>
                                <button 
                                 onClick={generateReport}
                                 className={`px-10 py-5 bg-accent text-white rounded-[24px] font-black text-xs uppercase tracking-widest shadow-2xl transition-all hover:scale-105 active:scale-95`}
                                >
                                  {isOnline && process.env.API_KEY ? 'Consultar Gemini Cloud' : 'Gerar Relatório Local'}
                                </button>
                             </div>
                          )}
                       </div>
                    </div>
                 </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl border-t dark:border-slate-800 px-8 py-4 pb-10 flex justify-between items-center z-40 transition-all">
        <button onClick={() => setActiveTab('home')} className={`flex flex-col items-center gap-1.5 transition-all ${activeTab === 'home' ? 'text-accent scale-110' : 'text-slate-400'}`}><LayoutDashboard size={20} /><span className="text-[9px] font-black uppercase tracking-tighter">Início</span></button>
        <button onClick={() => setActiveTab('transactions')} className={`flex flex-col items-center gap-1.5 transition-all ${activeTab === 'transactions' ? 'text-accent scale-110' : 'text-slate-400'}`}><TrendingUp size={20} /><span className="text-[9px] font-black uppercase tracking-tighter">Fluxo</span></button>
        <div className="relative -top-10">
          <button onClick={() => { setEditingTx(null); setShowAddModal(true); }} className="w-16 h-16 bg-accent text-white rounded-[24px] flex items-center justify-center shadow-2xl shadow-accent/40 active:scale-90 transition-all ring-8 ring-white dark:ring-slate-950">
            <Plus size={32} />
          </button>
        </div>
        <button onClick={() => setActiveTab('accounts')} className={`flex flex-col items-center gap-1.5 transition-all ${activeTab === 'accounts' ? 'text-accent scale-110' : 'text-slate-400'}`}><Wallet size={20} /><span className="text-[9px] font-black uppercase tracking-tighter">Carteira</span></button>
        <button onClick={() => setActiveTab('ai')} className={`flex flex-col items-center gap-1.5 transition-all ${activeTab === 'ai' ? 'text-accent scale-110' : 'text-slate-400'}`}><BrainCircuit size={20} /><span className="text-[9px] font-black uppercase tracking-tighter">IA</span></button>
      </nav>

      {/* Modals Section */}
      {showAddModal && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-md p-0 sm:p-6 animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-[48px] sm:rounded-[48px] p-10 shadow-2xl animate-in slide-in-from-bottom duration-500 max-h-[90vh] overflow-y-auto hide-scrollbar">
             <div className="flex justify-between items-center mb-10">
                <h2 className="text-2xl font-black tracking-tighter uppercase">{editingTx ? 'Editar Lançamento' : 'Novo Lançamento Local'}</h2>
                <button onClick={() => setShowAddModal(false)} className="p-3 bg-slate-100 dark:bg-slate-800 rounded-2xl hover:rotate-90 transition-all"><X size={20} /></button>
             </div>
             <div className="space-y-8">
                <div className="flex p-1.5 bg-slate-50 dark:bg-slate-950 rounded-[24px] border dark:border-slate-800">
                   <button onClick={() => setTxForm({...txForm, type: 'EXPENSE'})} className={`flex-1 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all ${txForm.type === 'EXPENSE' ? 'bg-white dark:bg-slate-800 shadow-md text-rose-500' : 'text-slate-400'}`}>Gasto / Saída</button>
                   <button onClick={() => setTxForm({...txForm, type: 'INCOME'})} className={`flex-1 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all ${txForm.type === 'INCOME' ? 'bg-white dark:bg-slate-800 shadow-md text-emerald-500' : 'text-slate-400'}`}>Receita / Entrada</button>
                </div>
                
                <div className="space-y-1">
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-5 mb-2">Valor da Operação</p>
                   <input type="number" className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-[32px] py-8 px-10 text-5xl font-black outline-none text-center focus:ring-4 ring-accent/10 transition-all" value={txForm.amount || ''} onChange={e => setTxForm({...txForm, amount: Number(e.target.value)})} placeholder="0,00" />
                </div>

                <div className="space-y-4">
                   <input type="text" className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-[20px] py-5 px-8 font-bold text-sm outline-none focus:ring-2 ring-accent/20 transition-all" value={txForm.description} onChange={e => setTxForm({...txForm, description: e.target.value})} placeholder="Descrição do lançamento..." />
                   <div className="grid grid-cols-2 gap-4">
                      <select className="bg-slate-50 dark:bg-slate-950 border-none rounded-[20px] py-4 px-6 font-bold text-xs outline-none" value={txForm.categoryId} onChange={e => setTxForm({...txForm, categoryId: e.target.value})}>
                         {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                      </select>
                      <input type="date" className="bg-slate-50 dark:bg-slate-950 border-none rounded-[20px] py-4 px-6 font-bold text-xs outline-none" value={txForm.date} onChange={e => setTxForm({...txForm, date: e.target.value})} />
                   </div>
                   <select className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-[20px] py-4 px-6 font-bold text-xs outline-none" value={txForm.accountId} onChange={e => setTxForm({...txForm, accountId: e.target.value})}>
                      <option value="">Selecionar Conta</option>
                      {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                   </select>
                </div>

                <div className="flex gap-4">
                   {editingTx && (
                      <button onClick={() => handleDeleteTransaction(editingTx.id)} className="flex-1 py-5 bg-rose-500/10 text-rose-500 rounded-[28px] font-black text-xs uppercase tracking-widest hover:bg-rose-500 hover:text-white transition-all">Excluir</button>
                   )}
                   <button onClick={handleSaveTransaction} className="flex-[2] py-5 bg-accent text-white rounded-[28px] font-black text-xs uppercase tracking-widest shadow-2xl shadow-accent/30 active:scale-95 transition-all">Consolidar SQLite</button>
                </div>
             </div>
          </div>
        </div>
      )}

      {showAccountModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-6 animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[48px] p-12 shadow-2xl animate-in zoom-in-95 duration-500">
             <div className="flex justify-between items-center mb-10">
                <h2 className="text-xl font-black tracking-tighter uppercase">{editingAccount ? 'Ajustar Ativo' : 'Setup de Ativo Local'}</h2>
                <button onClick={() => setShowAccountModal(false)} className="p-3 bg-slate-100 dark:bg-slate-800 rounded-2xl transition-all"><X size={20} /></button>
             </div>
             <div className="space-y-8">
                <div className="space-y-2">
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-5">Identificação</p>
                   <input type="text" className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-[20px] py-5 px-8 font-bold text-sm" value={accForm.name} onChange={e => setAccForm({...accForm, name: e.target.value})} placeholder="Nome da conta (ex: NuBank, Carteira...)" />
                </div>
                <div className="space-y-2">
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-5">Saldo de Abertura</p>
                   <input type="number" className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-[20px] py-5 px-8 font-black text-2xl tracking-tighter" value={accForm.balance} onChange={e => setAccForm({...accForm, balance: Number(e.target.value)})} placeholder="0,00" />
                </div>
                <div className="space-y-2">
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-5">Cor do Badge</p>
                   <div className="flex justify-between gap-3 bg-slate-50 dark:bg-slate-950 p-4 rounded-[20px]">
                      {ACCENT_OPTIONS.map(opt => (
                        <button key={opt.color} onClick={() => setAccForm({...accForm, color: opt.color})} className={`w-8 h-8 rounded-full transition-all ${accForm.color === opt.color ? 'ring-4 ring-offset-4 ring-accent scale-110' : 'opacity-40'}`} style={{ backgroundColor: opt.color }} />
                      ))}
                   </div>
                </div>
                <button onClick={handleSaveAccount} className="w-full py-5 bg-accent text-white rounded-[28px] font-black text-xs uppercase tracking-widest shadow-xl shadow-accent/30 mt-4 active:scale-95 transition-all">Validar Ativo no Banco</button>
             </div>
          </div>
        </div>
      )}

      {showSettingsModal && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-6">
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-[56px] p-14 shadow-2xl animate-in zoom-in-95 duration-300 overflow-y-auto max-h-[90vh] hide-scrollbar">
             <div className="flex justify-between items-center mb-12">
                <h2 className="text-3xl font-black tracking-tighter uppercase">Enterprise Settings</h2>
                <button onClick={() => setShowSettingsModal(false)} className="p-3 bg-slate-100 dark:bg-slate-800 rounded-full"><X size={24} /></button>
             </div>
             <div className="space-y-12">
                <section>
                   <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2"><Palette size={14} /> Interface de Usuário</h3>
                   <div className="grid grid-cols-2 gap-4">
                      <button onClick={() => { setTheme('light'); updateSetting('theme', 'light'); }} className={`p-5 rounded-[24px] border-2 flex items-center justify-center gap-3 transition-all ${theme === 'light' ? 'border-accent bg-accent/5 text-accent' : 'border-slate-100 dark:border-slate-800 text-slate-400'}`}><Sun size={20} /> <span className="text-xs font-black uppercase">Modo Claro</span></button>
                      <button onClick={() => { setTheme('dark'); updateSetting('theme', 'dark'); }} className={`p-5 rounded-[24px] border-2 flex items-center justify-center gap-3 transition-all ${theme === 'dark' ? 'border-accent bg-accent/5 text-accent' : 'border-slate-100 dark:border-slate-800 text-slate-400'}`}><Moon size={20} /> <span className="text-xs font-black uppercase">Modo Escuro</span></button>
                   </div>
                </section>
                
                <section className="bg-slate-50 dark:bg-slate-950 p-8 rounded-[40px] border dark:border-slate-800">
                   <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2"><Bug size={14} /> SQLite Maintenance</h3>
                   <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <button onClick={seedTestData} className="py-4 bg-emerald-500 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl flex items-center justify-center gap-2 active:scale-95 transition-all"><DatabaseZap size={16} /> Seed Local Data</button>
                        <button onClick={resetDatabase} className="py-4 bg-rose-500/10 text-rose-600 rounded-2xl font-black text-[10px] uppercase tracking-widest border border-rose-500/20 active:scale-95 transition-all">Limpar Tudo</button>
                      </div>
                      <div className="pt-4 border-t dark:border-slate-800 space-y-4">
                        <button onClick={linkRealLocalFile} className="w-full py-4 bg-white dark:bg-slate-900 border-2 dark:border-slate-800 text-slate-700 dark:text-slate-300 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-3 active:scale-95 transition-all">
                           {isFileLinked() ? <CheckCircle size={18} className="text-emerald-500" /> : <LinkIcon size={18} />}
                           {isFileLinked() ? 'Arquivo SQLite Vinculado' : 'Vincular .db para DBeaver'}
                        </button>
                        <button onClick={exportDBForDBeaver} className="w-full py-2 text-accent text-[10px] font-black uppercase tracking-[0.2em] hover:underline flex items-center justify-center gap-2"><Download size={14} /> Baixar Snapshot do Banco</button>
                      </div>
                   </div>
                </section>
             </div>
             <button onClick={() => setShowSettingsModal(false)} className="w-full mt-12 py-6 bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900 rounded-[32px] font-black text-xs uppercase tracking-[0.4em] active:scale-95 transition-all shadow-2xl">Salvar e Voltar</button>
          </div>
        </div>
      )}
    </div>
  );
};

// --- Subcomponent: Login ---
const LoginScreen: React.FC<{ onAuthenticated: (token: string) => void, theme: 'light' | 'dark' }> = ({ onAuthenticated }) => {
  const [email, setEmail] = useState('admin@financepro.com');
  const [password, setPassword] = useState('admin123');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    setIsLoading(true);
    await new Promise(r => setTimeout(r, 800));
    if (authenticateUser(email, password)) onAuthenticated(generateToken(email));
    setIsLoading(false);
  };

  return (
    <div className="flex h-screen w-full bg-accent items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 opacity-10 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-white rounded-full blur-[150px] animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-black rounded-full blur-[150px]"></div>
      </div>
      <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-[64px] p-12 sm:p-24 shadow-2xl z-10 flex flex-col items-center animate-in zoom-in-95 duration-1000">
        <div className="w-24 h-24 bg-accent/10 rounded-[36px] flex items-center justify-center mb-12 border border-accent/20 animate-bounce shadow-inner">
          <ShieldCheck size={48} className="text-accent" />
        </div>
        <div className="text-center mb-14">
          <p className="text-[10px] font-black uppercase text-accent tracking-[0.5em] mb-3">Enterprise Private Sandbox</p>
          <h1 className="text-6xl font-black tracking-tighter leading-none">FinancePro</h1>
        </div>
        <div className="w-full space-y-5 mb-12">
          <div className="space-y-1">
             <p className="text-[8px] font-black uppercase text-slate-400 pl-5 tracking-widest mb-1">E-mail Administrativo</p>
             <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-[20px] py-5 px-8 outline-none font-bold text-sm shadow-inner" />
          </div>
          <div className="space-y-1">
             <p className="text-[8px] font-black uppercase text-slate-400 pl-5 tracking-widest mb-1">Master Key</p>
             <input type="password" value={password} onChange={e => setPassword(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-[20px] py-5 px-8 outline-none font-bold text-sm shadow-inner" />
          </div>
        </div>
        <button onClick={handleLogin} disabled={isLoading} className="w-full py-7 bg-accent text-white rounded-[32px] font-black uppercase tracking-[0.2em] shadow-2xl shadow-accent/40 active:scale-95 transition-all flex items-center justify-center gap-4 text-xs">
          {isLoading ? <div className="w-6 h-6 border-3 border-t-transparent border-white rounded-full animate-spin" /> : 'Acessar Kernel Offline'}
        </button>
        <p className="mt-8 text-[9px] font-black uppercase text-slate-400 tracking-widest opacity-50">Sua privacidade é nossa prioridade local.</p>
      </div>
    </div>
  );
};

export default App;
