import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import BlueHeader from '@/components/auth/BlueHeader';
import AuthField from '@/components/auth/AuthField';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/theme-context';
import { getThemeColors } from '@/constants/colors';
import { useI18n } from '@/i18n';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);
  const params = useLocalSearchParams<{
    code?: string;
    error?: string;
    error_description?: string;
  }>();
  const handledRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    (async () => {
      if (params.error || params.error_description || !params.code) {
        Alert.alert(t('profile.resetLinkInvalidTitle'), t('profile.resetLinkInvalid'), [
          { text: t('common.done'), onPress: () => router.replace('/login') },
        ]);
        return;
      }

      const { error } = await supabase.auth.exchangeCodeForSession(String(params.code));
      if (error) {
        Alert.alert(t('profile.resetLinkInvalidTitle'), error.message.slice(0, 160), [
          { text: t('common.done'), onPress: () => router.replace('/login') },
        ]);
        return;
      }
      setReady(true);
    })();
  }, [router, t, params.code, params.error, params.error_description]);

  const handleSave = async () => {
    if (saving) return;
    if (password.length < 8) {
      Alert.alert(t('profile.errPasswordMinTitle'), t('profile.errPasswordMin'));
      return;
    }
    if (password !== confirm) {
      Alert.alert(t('profile.errPasswordMismatchTitle'), t('profile.errPasswordMismatch'));
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        Alert.alert(t('common.error'), error.message);
        return;
      }
      await supabase.auth.signOut({ scope: 'local' });
      Alert.alert(t('profile.resetDoneTitle'), t('profile.resetDone'), [
        { text: t('common.done'), onPress: () => router.replace('/login') },
      ]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      style={{ backgroundColor: palette.primary }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <BlueHeader
        title={t('profile.resetPasswordTitle')}
        subtitle={t('profile.resetPasswordSubtitle')}
      />

      <ScrollView
        className="flex-1 px-6 pt-8"
        style={{
          backgroundColor: palette.card,
          borderTopLeftRadius: 44,
          borderTopRightRadius: 44,
          marginTop: -36,
        }}
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {ready ? (
          <View>
            <AuthField
              label={t('profile.newPassword')}
              value={password}
              onChangeText={setPassword}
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
              activeOpacity={0.85}
              disabled={saving}
              onPress={() => void handleSave()}
              style={[styles.save, { backgroundColor: palette.primary }, saving && styles.saveDisabled]}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveLabel}>{t('profile.saveNewPassword')}</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={palette.primary} />
            <Text style={{ color: palette.textMuted, marginTop: 12 }}>
              {t('profile.resetProcessing')}
            </Text>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  save: {
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 12,
  },
  saveDisabled: { opacity: 0.6 },
  saveLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
