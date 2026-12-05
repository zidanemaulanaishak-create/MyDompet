import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Iconify } from 'react-native-iconify';
import AnimatedSheetBackdrop from '@/components/ui/AnimatedSheetBackdrop';
import AuthField from '@/components/auth/AuthField';
import { useTheme } from '@/context/theme-context';
import { getThemeColors } from '@/constants/colors';
import { useI18n } from '@/i18n';

interface Props {
  visible: boolean;
  hasPassword: boolean;
  onClose: () => void;
  onSubmit: (currentPassword: string, newPassword: string) => Promise<string | null>;
}

export default function ChangePasswordSheet({ visible, hasPassword, onClose, onSubmit }: Props) {
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (saving) return;
    if (next.length < 8) {
      Alert.alert(t('profile.errPasswordMinTitle'), t('profile.errPasswordMin'));
      return;
    }
    if (next !== confirm) {
      Alert.alert(t('profile.errPasswordMismatchTitle'), t('profile.errPasswordMismatch'));
      return;
    }
    if (hasPassword && !current) {
      Alert.alert(t('profile.errCurrentPasswordRequiredTitle'), t('profile.errCurrentPasswordRequired'));
      return;
    }

    setSaving(true);
    try {
      const err = await onSubmit(current, next);
      if (err) {
        Alert.alert(t('common.error'), err);
        return;
      }
      Alert.alert(t('common.success'), t('profile.passwordChanged'));
      setCurrent('');
      setNext('');
      setConfirm('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => {
        setCurrent('');
        setNext('');
        setConfirm('');
      }}
    >
      {visible ? (
        <AnimatedSheetBackdrop key="open" style={styles.overlay} onPress={onClose}>
          <View style={[styles.sheet, { backgroundColor: palette.card }]}>
            <View style={[styles.handle, { backgroundColor: palette.track }]} />
            <View style={styles.header}>
              <Text style={[styles.title, { color: palette.textDark }]}>
                {t('profile.changePasswordTitle')}
              </Text>
              <TouchableOpacity onPress={onClose} hitSlop={8}>
                <Iconify icon="ph:x-bold" size={22} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {hasPassword ? (
                <AuthField
                  label={t('profile.currentPassword')}
                  value={current}
                  onChangeText={setCurrent}
                  secure
                  icon="ph:lock-bold"
                />
              ) : null}
              <AuthField
                label={t('profile.newPassword')}
                value={next}
                onChangeText={setNext}
                secure
                icon="ph:lock-key-bold"
              />
              <AuthField
                label={t('profile.confirmPassword')}
                value={confirm}
                onChangeText={setConfirm}
                secure
                icon="ph:lock-key-bold"
              />

              <TouchableOpacity
                style={[styles.save, { backgroundColor: palette.primary }, saving && styles.saveDisabled]}
                activeOpacity={0.85}
                disabled={saving}
                onPress={() => void handleSubmit()}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.saveLabel}>{t('profile.changePassword')}</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </AnimatedSheetBackdrop>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 28,
    maxHeight: '88%',
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    marginTop: 10,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { fontSize: 18, fontWeight: '700' },
  save: {
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  saveDisabled: { opacity: 0.6 },
  saveLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
