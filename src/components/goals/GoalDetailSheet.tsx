import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Image } from 'react-native';
import { Iconify } from 'react-native-iconify';
import AnimatedSheetBackdrop from '@/components/ui/AnimatedSheetBackdrop';
import { getThemeColors } from '@/constants/colors';
import { useTheme } from '@/context/theme-context';
import { FinancialGoal } from '@/data/goalsData';
import {
  daysLeftLabel,
  formatCompact,
  formatDeadlineLabel,
  formatRupiah,
  goalPercent,
  isGoalReady,
  isGoalResolved,
  monthlySuggestion,
} from '@/utils/goals';
import { useI18n } from '@/i18n';

interface Props {
  goal: FinancialGoal | null;
  onClose: () => void;
  onDeposit: (g: FinancialGoal) => void;
  onReturn: (g: FinancialGoal) => void;
  onUse: (g: FinancialGoal) => void;
  onEdit: (g: FinancialGoal) => void;
  onDelete: (g: FinancialGoal) => void;
}

export default function GoalDetailSheet({ goal, onClose, onDeposit, onReturn, onUse, onEdit, onDelete }: Props) {
  const { t, locale } = useI18n();
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);

  if (!goal) return null;

  const ready = isGoalReady(goal);
  const resolved = isGoalResolved(goal);
  const used = goal.status === 'used';
  const achieved = ready || resolved;
  const pct = goalPercent(goal);
  const remaining = Math.max(0, goal.target - goal.saved);
  const statusText = ready
    ? t('goals.readyBanner')
    : used
      ? t('goals.statusUsed')
      : goal.status === 'returned'
        ? t('goals.statusReturned')
        : '';

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <AnimatedSheetBackdrop style={styles.overlay} onPress={onClose}>
        <View style={[styles.sheet, { backgroundColor: palette.card }]}>
          <View style={[styles.handle, { backgroundColor: palette.track }]} />
          <View style={styles.header}>
            <View style={styles.headLeft}>
              {goal.imageUri ? (
                <Image source={{ uri: goal.imageUri }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, { backgroundColor: goal.iconBg, alignItems: 'center', justifyContent: 'center' }]}>
                  <Iconify icon={goal.icon || 'ph:piggy-bank-bold'} size={26} color={goal.iconColor} />
                </View>
              )}
              <View style={styles.headText}>
                <Text style={[styles.name, { color: palette.textDark }]}>{goal.name}</Text>
                <Text style={[styles.meta, { color: palette.textMuted }]}>
                  {formatDeadlineLabel(goal.deadlineTs, locale)} · {daysLeftLabel(goal.deadlineTs, locale)}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Iconify icon="ph:x-bold" size={22} color={palette.textMuted} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.bigSaved, { color: palette.textDark }]}>{formatRupiah(goal.saved)}</Text>
          <Text style={[styles.bigTarget, { color: palette.textMuted }]}>
            {t('goals.savedOf', { saved: '', target: formatRupiah(goal.target) }).trim()} · {pct}%
          </Text>
          <View style={[styles.track, { backgroundColor: palette.track }]}>
            <View style={[styles.fill, { width: `${Math.min(100, pct)}%`, backgroundColor: achieved ? palette.green : palette.primary }]} />
          </View>

          {statusText ? (
            <View style={[styles.statusBanner, { backgroundColor: isDark ? 'rgba(16,185,129,0.18)' : '#E6F7EE' }]}>
              <Iconify
                icon={ready ? 'ph:check-circle-fill' : used ? 'ph:shopping-bag-fill' : 'ph:arrow-counter-clockwise-bold'}
                size={16}
                color={isDark ? '#34D399' : '#0E9F6E'}
              />
              <Text style={[styles.statusText, { color: isDark ? '#34D399' : '#0E9F6E' }]}>{statusText}</Text>
            </View>
          ) : null}

          <View style={styles.rows}>
            <View style={[styles.row, { borderColor: palette.divider }]}>
              <Text style={[styles.rowLabel, { color: palette.textMuted }]}>{t('goals.remaining')}</Text>
              <Text style={[styles.rowValue, { color: palette.textDark }]}>{formatCompact(remaining)}</Text>
            </View>
            <View style={[styles.row, { borderColor: palette.divider }]}>
              <Text style={[styles.rowLabel, { color: palette.textMuted }]}>{t('goals.monthlyNeed')}</Text>
              <Text style={[styles.rowValue, { color: palette.textDark }]}>
                {achieved ? t('goals.noSavingNeeded') : formatCompact(monthlySuggestion(goal))}
              </Text>
            </View>
          </View>

          {ready ? (
            <View style={styles.actionsColumn}>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.stackedBtn, { backgroundColor: palette.primary }]}
                activeOpacity={0.85}
                onPress={() => onReturn(goal)}
              >
                <Text style={[styles.primaryLabel, styles.stackedLabel]}>{t('goals.returnToBalance')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, styles.stackedBtn, { borderColor: palette.border, backgroundColor: palette.inputBg }]}
                activeOpacity={0.85}
                onPress={() => onUse(goal)}
              >
                <Text style={[styles.secondaryLabel, styles.stackedLabel, { color: palette.textDark }]}>{t('goals.useFunds')}</Text>
              </TouchableOpacity>
            </View>
          ) : !resolved ? (
            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
                activeOpacity={0.85}
                onPress={() => onDeposit(goal)}
              >
                <Iconify icon="ph:arrow-down-bold" size={16} color="#FFFFFF" />
                <Text style={styles.primaryLabel}>{t('goals.deposit')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <View style={styles.dangerRow}>
            {!achieved ? (
              <TouchableOpacity style={styles.ghostBtn} activeOpacity={0.8} onPress={() => onEdit(goal)}>
                <Iconify icon="ph:pencil-simple-bold" size={16} color={palette.primary} />
                <Text style={[styles.ghostLabel, { color: palette.primary }]}>{t('common.edit')}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.ghostBtn} activeOpacity={0.8} onPress={() => onDelete(goal)}>
              <Iconify icon="ph:trash-bold" size={16} color={palette.red} />
              <Text style={[styles.ghostLabel, { color: palette.red }]}>{t('common.delete')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </AnimatedSheetBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingBottom: 32 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginTop: 10, marginBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  headText: { flex: 1 },
  name: { fontSize: 17, fontWeight: '800' },
  meta: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  bigSaved: { fontSize: 28, fontWeight: '800', marginTop: 16 },
  bigTarget: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 12 },
  fill: { height: 10, borderRadius: 5 },
  statusBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, marginTop: 12,
  },
  statusText: { flex: 1, fontSize: 13, fontWeight: '700' },
  rows: { marginTop: 14, gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, paddingBottom: 10 },
  rowLabel: { fontSize: 14, fontWeight: '600' },
  rowValue: { fontSize: 14, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  actionsColumn: { gap: 10, marginTop: 18 },
  stackedBtn: { flex: 0, width: '100%' },
  stackedLabel: { textAlign: 'center' },
  primaryBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderRadius: 14, paddingVertical: 13,
  },
  primaryLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1.5, borderRadius: 14, paddingVertical: 13,
  },
  secondaryLabel: { fontSize: 15, fontWeight: '700' },
  dangerRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 8 },
  ghostBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10 },
  ghostLabel: { fontSize: 14, fontWeight: '700' },
});
