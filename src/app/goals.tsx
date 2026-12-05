import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, Alert, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Iconify } from 'react-native-iconify';
import GoalsHeader from '@/components/goals/GoalsHeader';
import GoalsOverview from '@/components/goals/GoalsOverview';
import GoalsFilterTabs from '@/components/goals/GoalsFilterTabs';
import GoalItemCard from '@/components/goals/GoalItemCard';
import GoalsEmptyState from '@/components/goals/GoalsEmptyState';
import AddGoalSheet, { GoalFormData } from '@/components/goals/AddGoalSheet';
import DepositSheet from '@/components/goals/DepositSheet';
import GoalDetailSheet from '@/components/goals/GoalDetailSheet';
import { FinancialGoal, GoalFilter } from '@/data/goalsData';
import { TransactionItem } from '@/data/dummyData';
import { filterGoals, formatRupiah, isGoalResolved, summarizeGoals } from '@/utils/goals';
import { getCategoryById } from '@/constants/categories';
import { GOAL_TRANSACTION_ICON } from '@/constants/categoryVisuals';
import { getThemeColors } from '@/constants/colors';
import { useTheme } from '@/context/theme-context';
import { useGoals } from '@/context/goal-context';
import { useTransactions } from '@/context/transaction-context';
import { useI18n } from '@/i18n';

function buildGoalTransaction(
  amount: number,
  name: string,
  type: 'expense' | 'income'
): TransactionItem {
  const value = Math.round(amount);
  const isExpense = type === 'expense';
  const category = getCategoryById(isExpense ? 'other' : 'refund', type);
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    category: category?.label ?? (isExpense ? 'Lainnya' : 'Pengembalian'),
    categoryId: category?.id ?? (isExpense ? 'other' : 'refund'),
    icon: GOAL_TRANSACTION_ICON,
    type,
    amountValue: value,
    amount: `${isExpense ? '-' : '+'}Rp ${value.toLocaleString('id-ID')}`,
    currency: 'IDR',
    date: 'Hari ini',
    timestamp: Date.now(),
  };
}

export default function GoalsScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);
  const insets = useSafeAreaInsets();
  const { goals, isLoading, refresh, addGoal, updateGoal, deleteGoal, deposit, resolveGoal } = useGoals();
  const { addTransaction, deleteTransaction } = useTransactions();

  const [filter, setFilter] = useState<GoalFilter>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<FinancialGoal | null>(null);
  const [cashflowTarget, setCashflowTarget] = useState<FinancialGoal | null>(null);
  const [detailTarget, setDetailTarget] = useState<FinancialGoal | null>(null);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => filterGoals(goals, filter), [goals, filter]);
  const summary = useMemo(() => summarizeGoals(goals), [goals]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }, [router]);

  const openDeposit = useCallback((g: FinancialGoal) => {
    setDetailTarget(null);
    setCashflowTarget(g);
  }, []);

  const handleSubmitGoal = useCallback(
    async (data: GoalFormData) => {
      setSaving(true);
      try {
        const err = editing
          ? await updateGoal(editing.id, {
              name: data.name,
              target: data.target,
              deadlineTs: data.deadlineTs,
              imageUri: data.imageUri,
            })
          : await addGoal({
              name: data.name,
              target: data.target,
              deadlineTs: data.deadlineTs,
              imageUri: data.imageUri,
            });
        if (err) {
          Alert.alert(t('goals.saveFailed'), err);
          return;
        }
        setShowAdd(false);
        setEditing(null);
      } finally {
        setSaving(false);
      }
    },
    [editing, addGoal, updateGoal, t]
  );

  const handleDeposit = useCallback(
    async (g: FinancialGoal, amount: number) => {
      setSaving(true);
      let recorded: TransactionItem | null = null;
      try {
        recorded = await addTransaction(
          buildGoalTransaction(
            amount,
            t('goals.savingsTxName', { name: g.name }),
            'expense'
          )
        );
        const err = await deposit(g.id, amount);
        if (err) {
          if (recorded) await deleteTransaction(recorded.id).catch(() => {});
          Alert.alert(t('goals.saveFailed'), err);
          return;
        }
        setCashflowTarget(null);
        const nextSaved = g.saved + Math.round(amount);
        if (nextSaved >= g.target) {
          const readyGoal = { ...g, saved: nextSaved, status: 'ready' as const };
          setTimeout(() => setDetailTarget(readyGoal), 350);
        }
      } catch (error) {
        if (recorded) await deleteTransaction(recorded.id).catch(() => {});
        Alert.alert(
          t('goals.saveFailed'),
          error instanceof Error ? error.message : t('goals.saveFailed')
        );
      } finally {
        setSaving(false);
      }
    },
    [deposit, addTransaction, deleteTransaction, t]
  );

  const handleResolve = useCallback(
    (g: FinancialGoal, resolution: 'used' | 'returned') => {
      const isReturn = resolution === 'returned';
      Alert.alert(
        isReturn ? t('goals.returnConfirmTitle') : t('goals.useConfirmTitle'),
        isReturn
          ? t('goals.returnConfirmMsg', { amount: formatRupiah(g.saved) })
          : t('goals.useConfirmMsg'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: isReturn ? t('goals.returnToBalance') : t('goals.useFunds'),
            onPress: async () => {
              setSaving(true);
              let recorded: TransactionItem | null = null;
              try {
                if (isReturn) {
                  recorded = await addTransaction(
                    buildGoalTransaction(
                      g.saved,
                      t('goals.returnTxName', { name: g.name }),
                      'income'
                    )
                  );
                }
                const err = await resolveGoal(g.id, resolution);
                if (err) {
                  if (recorded) await deleteTransaction(recorded.id).catch(() => {});
                  Alert.alert(t('goals.saveFailed'), err);
                  return;
                }
                setDetailTarget(null);
              } catch (error) {
                if (recorded) await deleteTransaction(recorded.id).catch(() => {});
                Alert.alert(
                  t('goals.saveFailed'),
                  error instanceof Error ? error.message : t('goals.saveFailed')
                );
              } finally {
                setSaving(false);
              }
            },
          },
        ]
      );
    },
    [resolveGoal, addTransaction, deleteTransaction, t]
  );

  const handleDelete = useCallback(
    (g: FinancialGoal) => {
      const refund = g.saved > 0 && !isGoalResolved(g);
      Alert.alert(
        t('goals.deleteTitle'),
        refund
          ? t('goals.deleteMsgWithRefund', {
              name: g.name,
              amount: formatRupiah(g.saved),
            })
          : t('goals.deleteMsg', { name: g.name }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('common.delete'),
            style: 'destructive',
            onPress: async () => {
              setSaving(true);
              let recorded: TransactionItem | null = null;
              try {
                if (refund) {
                  recorded = await addTransaction(
                    buildGoalTransaction(
                      g.saved,
                      t('goals.returnTxName', { name: g.name }),
                      'income'
                    )
                  );
                }
                const err = await deleteGoal(g.id);
                if (err) {
                  if (recorded) await deleteTransaction(recorded.id).catch(() => {});
                  Alert.alert(t('goals.deleteFailed'), err);
                  return;
                }
                setDetailTarget(null);
                setCashflowTarget(null);
              } catch (error) {
                if (recorded) await deleteTransaction(recorded.id).catch(() => {});
                Alert.alert(
                  t('goals.deleteFailed'),
                  error instanceof Error ? error.message : t('goals.deleteFailed')
                );
              } finally {
                setSaving(false);
              }
            },
          },
        ]
      );
    },
    [deleteGoal, addTransaction, deleteTransaction, t]
  );

  const emptyAll = goals.length === 0;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refresh} />}
      >
        <GoalsHeader onBack={handleBack} />

        <GoalsOverview
          totalSaved={summary.totalSaved}
          totalTarget={summary.totalTarget}
          percent={summary.percent}
          active={summary.active}
          done={summary.done}
        />

        {!emptyAll ? <GoalsFilterTabs value={filter} onChange={setFilter} /> : null}

        <View style={styles.list}>
          {isLoading && emptyAll ? (
            <View style={styles.loading}>
              <ActivityIndicator size="large" color={palette.primary} />
            </View>
          ) : emptyAll ? (
            <GoalsEmptyState onCreate={() => { setEditing(null); setShowAdd(true); }} />
          ) : filtered.length === 0 ? (
            <View style={styles.emptyFilter}>
              <GoalsEmptyState onCreate={() => { setEditing(null); setShowAdd(true); }} />
            </View>
          ) : (
            filtered.map((g) => (
              <GoalItemCard
                key={g.id}
                goal={g}
                onPress={setDetailTarget}
                onDeposit={openDeposit}
              />
            ))
          )}
        </View>
      </ScrollView>

      <TouchableOpacity
        style={[
          styles.fab,
          {
            bottom: insets.bottom + 50,
            right: 45,
            backgroundColor: palette.primary,
            shadowColor: palette.primary,
          },
        ]}
        onPress={() => { setEditing(null); setShowAdd(true); }}
        activeOpacity={0.85}
        accessibilityLabel={t('goals.addAccessibility')}
      >
        <Iconify icon="ph:plus-bold" size={30} color="#FFFFFF" />
      </TouchableOpacity>

      <AddGoalSheet
        visible={showAdd}
        initial={editing}
        saving={saving}
        onClose={() => { setShowAdd(false); setEditing(null); }}
        onSubmit={handleSubmitGoal}
      />
      <DepositSheet
        goal={cashflowTarget}
        saving={saving}
        onClose={() => setCashflowTarget(null)}
        onSubmit={handleDeposit}
      />
      <GoalDetailSheet
        goal={detailTarget}
        onClose={() => setDetailTarget(null)}
        onDeposit={openDeposit}
        onReturn={(g) => handleResolve(g, 'returned')}
        onUse={(g) => handleResolve(g, 'used')}
        onEdit={(g) => { setEditing(g); setShowAdd(true); }}
        onDelete={handleDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  list: { paddingHorizontal: 16, paddingTop: 16, gap: 14 },
  emptyFilter: { opacity: 0.6 },
  loading: { alignItems: 'center', paddingTop: 40 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99,
    elevation: 24,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
  },
});
