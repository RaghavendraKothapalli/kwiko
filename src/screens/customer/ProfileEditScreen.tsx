import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Text } from 'react-native';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { colors, spacing, type as typo } from '../../lib/theme';
import { Avatar, Button, Card, Field, ScreenHeader } from '../../components/ui';

export default function ProfileEditScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { phone, fullName, updateProfile } = useAuth();

  const [name, setName] = useState(fullName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('nameRequired'));
      return;
    }
    setError(null);
    setSaving(true);
    const ok = await updateProfile({ full_name: trimmed });
    setSaving(false);

    if (!ok) {
      toast(t('profileSaveFailed'), 'error');
      return;
    }
    toast(t('profileSaved'), 'success');
    navigation.goBack();
  };

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader
        title={t('menuProfile')}
        subtitle={t('profileEyebrow')}
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        {/* The avatar updates as you type, so the initials people will see on
            their own account are visible before they commit the change. */}
        <View style={s.avatarWrap}>
          <Avatar name={name} size={78} tone="green" />
          <Text style={s.avatarNote}>{t('yourNameHint')}</Text>
        </View>

        <Card style={s.card}>
          <Field
            label={t('yourName')}
            value={name}
            onChangeText={(next) => {
              setName(next);
              if (error) setError(null);
            }}
            placeholder={t('yourName')}
            autoCapitalize="words"
            maxLength={60}
            error={error}
          />

          <View style={s.gap} />

          <Field
            label={t('phoneLabel')}
            value={phone ?? ''}
            editable={false}
            hint={t('phoneLockedHint')}
          />
        </Card>

        <Button
          label={t('save')}
          variant="dark"
          icon="check"
          loading={saving}
          onPress={save}
          style={s.saveBtn}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  avatarWrap: { alignItems: 'center', gap: spacing.md, marginBottom: spacing.xl, marginTop: spacing.sm },
  avatarNote: {
    ...typo.small, color: colors.muted, textAlign: 'center',
    fontFamily: 'Figtree-Medium', marginHorizontal: spacing.xxl, lineHeight: 17,
  },
  card: { gap: 0 },
  gap: { height: spacing.lg },
  saveBtn: { marginTop: spacing.xl },
});
