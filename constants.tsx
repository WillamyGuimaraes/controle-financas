
import { Category } from './types';

export const CATEGORIES: Category[] = [
  { id: '1', name: 'Alimentação', icon: '🍔', color: '#EF4444' },
  { id: '2', name: 'Transporte', icon: '🚗', color: '#3B82F6' },
  { id: '3', name: 'Moradia', icon: '🏠', color: '#F59E0B' },
  { id: '4', name: 'Lazer', icon: '🎉', color: '#8B5CF6' },
  { id: '5', name: 'Saúde', icon: '🏥', color: '#10B981' },
  { id: '6', name: 'Educação', icon: '📚', color: '#6366F1' },
  { id: '7', name: 'Salário', icon: '💰', color: '#22C55E' },
  { id: '8', name: 'Investimentos', icon: '📈', color: '#EC4899' },
  { id: '9', name: 'Outros', icon: '⚙️', color: '#64748B' },
];

export const INITIAL_ACCOUNTS = [
  { id: 'acc-1', name: 'Carteira Principal', type: 'CHECKING', balance: 2500.50, color: '#0F172A' },
  { id: 'acc-2', name: 'Poupança Reserva', type: 'SAVINGS', balance: 12000.00, color: '#10B981' },
];

export const INITIAL_CARDS = [
  { id: 'card-1', name: 'Nubank Platinum', limit: 5000, currentSpend: 1250.40, closingDay: 5, dueDay: 12, color: '#9333EA' },
  { id: 'card-2', name: 'Visa Infinite', limit: 15000, currentSpend: 340.00, closingDay: 20, dueDay: 28, color: '#1E3A8A' },
];
