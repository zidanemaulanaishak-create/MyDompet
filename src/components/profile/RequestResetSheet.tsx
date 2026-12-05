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
import { isEmailValid } from '@/context/auth-context';
import { useTheme } from '@/context/theme-context';
import { getThemeColors } from '@/constants/colors';
import { useI18n } from '@/i18n';

interface Props {
  visible: boolean;
  email: string;
  onClose: () => void;
  onSubmit: (email: string) => Promise<string | null>;
}

export default function RequestResetSheet({ visible, email, onClose, onSubmit }: Props) {
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);
  const { t } = useI18n();
  const [draft, setDraft] = useState(email);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (saving) return;
    const trimmed = draft.trim().toLowerCase();
    if (!isEmailValid(trimmed)) {
      Alert.alert(t('common.error'), t('auth.errEmailInvalid'));
      return;
    }

    setSaving(true);
    try {
      const err = await onSubmit(trimmed);
      if (err) {
        Alert.alert(t('common.error'), err);
        return;
      }
      Alert.alert(t('profile.resetSentTitle'), t('profile.resetSent'));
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
      onShow={() => setDraft(email)}
    >
      {visible ? (
        <AnimatedSheetBackdrop key="open" style={styles.overlay} onPress={onClose}>
          <View style={[styles.sheet, { backgroundColor: palette.card }]}>
            <View style={[styles.handle, { backgroundColor: palette.track }]} />
            <View style={styles.header}>
              <Text style={[styles.title, { color: palette.textDark }]}>
                {t('profile.resetPasswordTitle')}
              </Text>
              <TouchableOpacity onPress={onClose} hitSlop={8}>
                <Iconify icon="ph:x-bold" size={22} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                {t('profile.resetPasswordSubtitle')}
              </Text>
              <AuthField
                label={t('profile.emailLabel')}
                value={draft}
                onChangeText={setDraft}
                placeholder={t('auth.emailPlaceholder')}
                keyboardType="email-address"
                icon="ph:envelope-simple-bold"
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
                  <Text style={styles.saveLabel}>{t('profile.sendResetLink')}</Text>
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
    marginBottom: 8,
  },
  title: { fontSize: 18, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20, marginBottom: 14 },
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
