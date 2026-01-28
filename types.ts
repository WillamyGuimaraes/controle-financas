
export type TransactionType = 'INCOME' | 'EXPENSE';

// Defined DateFilterMode to track current filtering context in the UI
export type DateFilterMode = 'currentMonth' | 'lastMonth' | 'all' | 'custom';

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface Account {
  id: string;
  name: string;
  type: 'CHECKING' | 'SAVINGS' | 'CASH' | 'INVESTMENT';
  balance: number;
  color: string;
}

export interface CreditCard {
  id: string;
  name: string;
  limit: number;
  currentSpend: number;
  closingDay: number;
  dueDay: number;
  color: string;
}

export interface Transaction {
  id: string;
  description: string;
  amount: number;
  type: TransactionType;
  date: string;
  categoryId: string;
  accountId?: string;
  cardId?: string;
  isConfirmed: boolean;
}

export interface DashboardStats {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  savingsRate: number;
}
