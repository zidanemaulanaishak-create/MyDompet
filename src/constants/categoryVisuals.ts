import { Category, ALL_CATEGORIES, getCategoriesForType } from '@/constants/categories';
import { TransactionItem } from '@/data/dummyData';

export const CATEGORY_PASTEL_BG: Record<string, string> = {
  food: '#FEE2E2',
  shopping: '#FEF3C7',
  transport: '#DBEAFE',
  bills: '#E0E7FF',
  health: '#FCE7F3',
  entertainment: '#EDE9FE',
  education: '#CFFAFE',
  personal: '#FFE4E6',
  gift: '#FEF9C3',
  other: '#F1F5F9',
  salary: '#D1FAE5',
  freelance: '#D1FAE5',
  investment: '#DBEAFE',
  gift_income: '#FEF9C3',
  refund: '#D1FAE5',
  other_income: '#D1FAE5',
};

export const DEFAULT_PASTEL_BG = '#F1F5F9';

export const GOAL_TRANSACTION_ICON = 'ph:piggy-bank-bold';

export function getPastelBg(categoryId?: string): string {
  if (categoryId && CATEGORY_PASTEL_BG[categoryId]) {
    return CATEGORY_PASTEL_BG[categoryId];
  }
  return DEFAULT_PASTEL_BG;
}

export function resolveCategory(item: TransactionItem): Category | undefined {
  if (item.categoryId) {
    return ALL_CATEGORIES.find((c) => c.id === item.categoryId);
  }
  if (item.icon) {
    return ALL_CATEGORIES.find((c) => c.icon === item.icon);
  }
  if (item.category) {
    return ALL_CATEGORIES.find(
      (c) => c.label.toLowerCase() === item.category!.toLowerCase()
    );
  }
  return undefined;
}

export function getTransactionIcon(item: TransactionItem): string {
  if (item.icon === GOAL_TRANSACTION_ICON) return GOAL_TRANSACTION_ICON;
  return resolveCategory(item)?.icon || item.icon || 'twemoji:label';
}

export type TransactionType = 'expense' | 'income';

export function itemType(item: TransactionItem): TransactionType {
  if (item.type) return item.type;
  const category = resolveCategory(item);
  if (category?.type) return category.type;
  if (category) {
    if (getCategoriesForType('expense').some((c) => c.id === category.id)) return 'expense';
    if (getCategoriesForType('income').some((c) => c.id === category.id)) return 'income';
  }
  return item.amount.startsWith('-') ? 'expense' : 'income';
}

export function getCategoryColor(item: TransactionItem): string {
  if (item.icon === GOAL_TRANSACTION_ICON) return CATEGORY_PASTEL_BG.other;
  if (item.categoryId && CATEGORY_PASTEL_BG[item.categoryId]) {
    return CATEGORY_PASTEL_BG[item.categoryId];
  }
  const category = resolveCategory(item);
  return getPastelBg(category?.id);
}