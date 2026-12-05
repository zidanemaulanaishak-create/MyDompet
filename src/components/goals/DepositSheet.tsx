import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, TextInput, Alert, ActivityIndicator } from 'react-native';
import { Iconify } from 'react-native-iconify';
import AnimatedSheetBackdrop from '@/components/ui/AnimatedSheetBackdrop';
import { getThemeColors } from '@/constants/colors';
import { useTheme } from '@/context/theme-context';
import { FinancialGoal } from '@/data/goalsData';
import { formatRupiah } from '@/utils/goals';
import { useI18n } from '@/i18n';

interface Props {
  goal: FinancialGoal | null;
  saving?: boolean;
  onClose: () => void;
  onSubmit: (goal: FinancialGoal, amount: number) => void;
}

const QUICK = [50000, 100000, 250000, 500000];

function parseNominal(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function formatNominalInput(n: number): string {
  if (!n) return '';
  return n.toLocaleString('id-ID');
}

export default function DepositSheet({ goal, saving, onClose, onSubmit }: Props) {
  const { t } = useI18n();
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);
  const [amount, setAmount] = useState('');

  const [formKey, setFormKey] = useState<string | null>(null);
  const nextKey = goal?.id ?? null;
  if (nextKey !== formKey) {
    setFormKey(nextKey);
    if (goal) setAmount('');
  }

  if (!goal) return null;

  const remaining = Math.max(0, goal.target - goal.saved);
  const quickValues = Array.from(
    new Set([...QUICK.filter((q) => q <= remaining), remaining].filter((q) => q > 0))
  );

  const handleSave = () => {
    const nominal = parseNominal(amount);
    if (nominal <= 0) {
      Alert.alert(t('goals.nominalInvalid'), t('goals.depositInvalidMsg'));
      return;
    }
    if (remaining <= 0) {
      Alert.alert(t('goals.nominalInvalid'), t('goals.depositFullMsg'));
      return;
    }
    if (nominal > remaining) {
      Alert.alert(
        t('goals.nominalInvalid'),
        t('goals.depositExceedsMsg', { max: formatRupiah(remaining) })
      );
      return;
    }
    onSubmit(goal, nominal);
  };

  const close = () => {
    if (saving) return;
    setAmount('');
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <AnimatedSheetBackdrop style={styles.overlay} onPress={close}>
        <View style={[styles.sheet, { backgroundColor: palette.card }]}>
          <View style={[styles.handle, { backgroundColor: palette.track }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.textDark }]} numberOfLines={2}>
              {goal.name}
            </Text>
            <TouchableOpacity onPress={close} hitSlop={8}>
              <Iconify icon="ph:x-bold" size={22} color={palette.textMuted} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.sub, { color: palette.textMuted }]}>
            {t('goals.savedOf', { saved: formatRupiah(goal.saved), target: formatRupiah(goal.target) })}
          </Text>

          <TextInput
            style={[styles.input, { borderColor: palette.border, backgroundColor: palette.inputBg, color: palette.textDark }]}
            placeholder={t('goals.amountPlaceholder')}
            placeholderTextColor={palette.textMuted}
            value={amount}
            onChangeText={(v) => {
              const n = parseNominal(v);
              setAmount(n ? formatNominalInput(n) : '');
            }}
            keyboardType="numeric"
            autoFocus
            editable={!saving}
          />
          <Text style={[styles.hint, { color: palette.textMuted }]}>
            {parseNominal(amount) > 0 ? `${formatRupiah(parseNominal(amount))} · ` : ''}
            {t('goals.depositRemaining', { amount: formatRupiah(remaining) })}
          </Text>

          <View style={styles.chips}>
            {quickValues.map((q) => (
              <TouchableOpacity
                key={q}
                style={[styles.chip, { borderColor: palette.border, backgroundColor: palette.chipBlue }]}
                activeOpacity={0.8}
                onPress={() => setAmount(formatNominalInput(q))}
              >
                <Text style={[styles.chipLabel, { color: palette.primary }]}>{formatRupiah(q)}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.save, { backgroundColor: palette.primary }]}
            activeOpacity={0.85}
            onPress={handleSave}
            disabled={!!saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveLabel}>{t('goals.addSavings')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </AnimatedSheetBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingBottom: 32,
  },
  handle: {
    alignSelf: 'center', width: 44, height: 5, borderRadius: 3,
    marginTop: 10, marginBottom: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 18, fontWeight: '700', flex: 1 },
  sub: { fontSize: 14, marginTop: 6 },
  input: {
    borderWidth: 1.5, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 18, fontWeight: '700',
    marginTop: 14,
  },
  hint: { fontSize: 13, fontWeight: '600', marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: {
    borderWidth: 1.5, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 9,
  },
  chipLabel: { fontSize: 14, fontWeight: '700' },
  save: {
    borderRadius: 16,
    paddingVertical: 15, alignItems: 'center', marginTop: 18,
  },
  saveLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
