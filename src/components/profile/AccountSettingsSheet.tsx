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
import { useRouter } from 'expo-router';
import { Iconify } from 'react-native-iconify';
import AnimatedSheetBackdrop from '@/components/ui/AnimatedSheetBackdrop';
import ChangePasswordSheet from '@/components/profile/ChangePasswordSheet';
import RequestResetSheet from '@/components/profile/RequestResetSheet';
import { useTheme } from '@/context/theme-context';
import { useAuth } from '@/context/auth-context';
import { getThemeColors } from '@/constants/colors';
import { useI18n } from '@/i18n';

interface Props {
  visible: boolean;
  onClose: () => void;
}

interface MenuRowProps {
  icon: string;
  iconColor: string;
  iconBg: string;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  disabled?: boolean;
}

function MenuRow({
  icon,
  iconColor,
  iconBg,
  title,
  subtitle,
  onPress,
  right,
  disabled,
}: MenuRowProps) {
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);
  const content = (
    <>
      <View style={[styles.menuIcon, { backgroundColor: iconBg }]}>
        <Iconify icon={icon} size={20} color={iconColor} />
      </View>
      <View style={styles.menuText}>
        <Text style={[styles.menuTitle, { color: palette.textDark }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.menuSubtitle, { color: palette.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {right ?? (
        <Iconify icon="ph:caret-right-bold" size={18} color={palette.textMuted} />
      )}
    </>
  );

  if (!onPress) return <View style={styles.menuRow}>{content}</View>;
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      disabled={disabled}
      onPress={onPress}
      style={[styles.menuRow, disabled && styles.menuRowDisabled]}
    >
      {content}
    </TouchableOpacity>
  );
}

export default function SettingsSecuritySheet({ visible, onClose }: Props) {
  const router = useRouter();
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);
  const { t } = useI18n();
  const {
    user,
    resetOnboarding,
    deleteAccount,
    changePassword,
    requestPasswordReset,
    switchAccount,
    signOutEverywhere,
  } = useAuth();
  const [changeVisible, setChangeVisible] = useState(false);
  const [resetVisible, setResetVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const providerKey = user?.authProvider ?? 'email';
  const providerLabelKey = `profile.provider.${providerKey}`;
  const providerLabel =
    t(providerLabelKey) === providerLabelKey ? providerKey : t(providerLabelKey);

  const handleSwitchAccount = () => {
    Alert.alert(t('profile.switchAccountTitle'), t('profile.switchAccountMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.switchAccount'),
        style: 'destructive',
        onPress: async () => {
          await switchAccount();
          onClose();
          router.replace('/login');
        },
      },
    ]);
  };

  const handleSignOutEverywhere = () => {
    Alert.alert(t('profile.signOutEverywhereTitle'), t('profile.signOutEverywhereMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.signOutEverywhere'),
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          try {
            const err = await signOutEverywhere();
            if (err) {
              Alert.alert(t('common.error'), err);
              return;
            }
            onClose();
            router.replace('/login');
          } finally {
            setSigningOut(false);
          }
        },
      },
    ]);
  };

  const handleReset = () => {
    Alert.alert(t('profile.resetFinanceTitle'), t('profile.resetFinanceMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.reset'),
        style: 'destructive',
        onPress: async () => {
          await resetOnboarding();
          onClose();
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(t('profile.deleteAccountTitle'), t('profile.deleteAccountMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.deleteAccountContinue'),
        style: 'destructive',
        onPress: () => {
          Alert.alert(t('profile.deleteAccountFinalTitle'), t('profile.deleteAccountFinalMsg'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('profile.deleteAccountConfirm'),
              style: 'destructive',
              onPress: async () => {
                setDeleting(true);
                try {
                  const err = await deleteAccount();
                  if (err) {
                    Alert.alert(t('profile.deleteAccountFailed'), err);
                    return;
                  }
                  onClose();
                  router.replace('/login');
                } finally {
                  setDeleting(false);
                }
              },
            },
          ]);
        },
      },
    ]);
  };

  const menuIconBg = isDark ? 'rgba(56,189,248,0.12)' : '#EFF6FF';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <AnimatedSheetBackdrop style={styles.overlay} onPress={onClose}>
        <View style={[styles.sheet, { backgroundColor: palette.card }]}>
          <View style={[styles.handle, { backgroundColor: isDark ? palette.divider : '#E2E8F0' }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.textDark }]}>
              {t('profile.settingsSecurityTitle')}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Iconify icon="ph:x-bold" size={22} color={palette.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <Text style={[styles.label, { color: palette.textMuted }]}>
              {t('profile.sectionAccount')}
            </Text>
            <View
              style={[
                styles.infoBox,
                { borderColor: palette.border, backgroundColor: palette.inputBg },
              ]}
            >
              <Iconify icon="ph:envelope-simple-bold" size={18} color={palette.textMuted} />
              <Text style={[styles.infoText, { color: palette.textDark }]}>
                {user?.email ?? '—'}
              </Text>
            </View>
            <View style={styles.menuGroup}>
              <MenuRow
                icon="ph:lock-key-bold"
                iconColor={palette.primary}
                iconBg={menuIconBg}
                title={t('profile.changePassword')}
                subtitle={t('profile.changePasswordSubtitle')}
                onPress={() => setChangeVisible(true)}
              />
              <MenuRow
                icon="ph:envelope-open-bold"
                iconColor={palette.primary}
                iconBg={menuIconBg}
                title={t('profile.resetPassword')}
                subtitle={t('profile.resetPasswordSubtitleShort')}
                onPress={() => setResetVisible(true)}
              />
              <MenuRow
                icon="ph:arrows-left-right-bold"
                iconColor={palette.primary}
                iconBg={menuIconBg}
                title={t('profile.switchAccount')}
                subtitle={t('profile.switchAccountSubtitle')}
                onPress={handleSwitchAccount}
              />
            </View>

            <Text style={[styles.label, { color: palette.textMuted }]}>
              {t('profile.sectionSessionSecurity')}
            </Text>
            <View style={styles.menuGroup}>
              <MenuRow
                icon="ph:fingerprint-bold"
                iconColor={palette.primary}
                iconBg={menuIconBg}
                title={t('profile.loginMethod')}
                subtitle={t('profile.loginMethodSubtitle')}
                right={
                  <Text style={[styles.rightText, { color: palette.textMuted }]}>
                    {providerLabel}
                  </Text>
                }
              />
              <MenuRow
                icon="ph:devices-bold"
                iconColor={palette.primary}
                iconBg={menuIconBg}
                title={t('profile.signOutEverywhere')}
                subtitle={t('profile.signOutEverywhereSubtitle')}
                onPress={handleSignOutEverywhere}
                disabled={signingOut}
                right={
                  signingOut ? <ActivityIndicator size="small" color={palette.primary} /> : undefined
                }
              />
            </View>

            <Text style={[styles.label, { color: palette.textMuted }]}>
              {t('profile.sectionData')}
            </Text>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={handleReset}
              style={[
                styles.dangerRow,
                {
                  borderColor: isDark ? 'rgba(248,113,113,0.3)' : '#FECACA',
                  backgroundColor: isDark ? 'rgba(248,113,113,0.08)' : '#FFF7F7',
                },
              ]}
            >
              <View
                style={[
                  styles.dangerIcon,
                  { backgroundColor: isDark ? 'rgba(248,113,113,0.16)' : '#FEE2E2' },
                ]}
              >
                <Iconify icon="ph:arrow-counter-clockwise-bold" size={20} color={palette.red} />
              </View>
              <View style={styles.dangerText}>
                <Text style={[styles.dangerTitle, { color: palette.red }]}>
                  {t('profile.resetFinance')}
                </Text>
                <Text style={[styles.dangerSubtitle, { color: palette.textMuted }]}>
                  {t('profile.resetFinanceSubtitle')}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              disabled={deleting}
              onPress={handleDeleteAccount}
              style={[
                styles.dangerRow,
                {
                  borderColor: isDark ? 'rgba(248,113,113,0.3)' : '#FECACA',
                  backgroundColor: isDark ? 'rgba(248,113,113,0.08)' : '#FFF7F7',
                  marginTop: 10,
                },
              ]}
            >
              <View
                style={[
                  styles.dangerIcon,
                  { backgroundColor: isDark ? 'rgba(248,113,113,0.16)' : '#FEE2E2' },
                ]}
              >
                <Iconify icon="ph:trash-bold" size={20} color={palette.red} />
              </View>
              <View style={styles.dangerText}>
                <Text style={[styles.dangerTitle, { color: palette.red }]}>
                  {t('profile.deleteAccount')}
                </Text>
                <Text style={[styles.dangerSubtitle, { color: palette.textMuted }]}>
                  {t('profile.deleteAccountSubtitle')}
                </Text>
              </View>
              {deleting ? <ActivityIndicator size="small" color={palette.red} /> : null}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </AnimatedSheetBackdrop>

      <ChangePasswordSheet
        visible={changeVisible}
        hasPassword={user?.hasPassword ?? false}
        onClose={() => setChangeVisible(false)}
        onSubmit={changePassword}
      />
      <RequestResetSheet
        visible={resetVisible}
        email={user?.email ?? ''}
        onClose={() => setResetVisible(false)}
        onSubmit={requestPasswordReset}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(2,8,23,0.5)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    maxHeight: '86%',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  content: {
    paddingBottom: 24,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 16,
    marginBottom: 8,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  infoText: {
    fontSize: 15,
    fontWeight: '600',
  },
  menuGroup: {
    marginTop: 8,
    gap: 8,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
    borderRadius: 16,
    padding: 12,
  },
  menuRowDisabled: { opacity: 0.6 },
  menuIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: { flex: 1 },
  menuTitle: { fontSize: 15, fontWeight: '700' },
  menuSubtitle: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  rightText: { fontSize: 14, fontWeight: '600', maxWidth: 110, textAlign: 'right' },
  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  dangerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: {
    flex: 1,
  },
  dangerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  dangerSubtitle: {
    fontSize: 13,
    marginTop: 2,
    lineHeight: 18,
  },
});
