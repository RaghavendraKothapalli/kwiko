import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useLanguage } from '../lib/LanguageContext';
import { useAuth, Role } from '../lib/AuthContext';
import { termsFor, TERMS_VERSION, TERMS_UPDATED, Lang } from '../lib/legal';
import { colors, spacing, type as typo } from '../lib/theme';
import { Button, ScreenHeader, Card } from '../components/ui';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';

// The terms, in full, in the reader's own language.
//
// Two ways in, and they behave differently on purpose:
//
//   Reading      From the login screen's link, or from Account. Just the
//                document; the back arrow closes it.
//
//   Accepting    `mustAccept` is set, which happens when somebody's role
//                changed (a customer became a merchant) or when the terms
//                were revised. There is no back arrow in that mode — the
//                only way out is to read and agree, or to close the app.
//                A merchant who was never shown the merchant terms is a
//                merchant who never agreed to them.
//
// The whole document is on one scroll rather than behind tabs or accordions.
// A collapsed clause is a clause nobody read, and the point of a consent
// screen is that the text was actually available, not that it was technically
// reachable in three taps.
export default function LegalScreen({ navigation, route }: any) {
  const { language, t } = useLanguage();
  const { role: myRole, acceptTerms } = useAuth();
  const { toast } = useToast();

  const role: Role = route?.params?.role ?? (myRole === 'none' ? 'customer' : myRole);
  const mustAccept: boolean = route?.params?.mustAccept === true;
  const onAccepted: (() => void) | undefined = route?.params?.onAccepted;

  const [saving, setSaving] = useState(false);

  const doc = useMemo(() => termsFor(role), [role]);
  const lang: Lang = language === 'te' ? 'te' : 'en';

  const roleLabel =
    role === 'merchant'
      ? t('termsRoleMerchant')
      : role === 'delivery'
        ? t('termsRoleDelivery')
        : t('termsRoleCustomer');

  const accept = async () => {
    setSaving(true);
    const ok = await acceptTerms(role, lang);
    setSaving(false);
    if (!ok) {
      toast(t('termsSaveFailed'), 'error');
      return;
    }
    if (onAccepted) onAccepted();
    else navigation.goBack();
  };

  return (
    <View style={s.flex}>
      <ScreenHeader
        title={t('termsTitle')}
        subtitle={roleLabel}
        onBack={mustAccept ? undefined : () => navigation.goBack()}
      />

      <ScrollView
        style={s.flex}
        contentContainerStyle={[s.body, mustAccept && s.bodyWithBar]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={s.version}>
          {t('termsUpdatedLabel')}: {TERMS_UPDATED} · v{TERMS_VERSION}
        </Text>

        <Text style={s.intro}>{doc.intro[lang]}</Text>

        {/* The short version, first. Somebody who reads only this box has
            still been told the four things most likely to matter to them —
            which is a better outcome than a wall of text read by nobody. */}
        <Card style={s.highlightCard}>
          <View style={s.highlightHead}>
            <Icon name="info" size={17} color={colors.green900} />
            <Text style={s.highlightTitle}>{t('termsMainPoints')}</Text>
          </View>
          {doc.highlights.map((h, i) => (
            <View key={i} style={s.bulletRow}>
              <View style={s.bulletDot} />
              <Text style={s.bulletText}>{h[lang]}</Text>
            </View>
          ))}
        </Card>

        <Text style={s.sectionTitle}>{t('termsFull')}</Text>

        {doc.clauses.map((clause, i) => (
          <View key={i} style={s.clause}>
            <Text style={s.clauseTitle}>
              {i + 1}. {clause.title[lang]}
            </Text>
            <Text style={s.clauseText}>{clause.text[lang]}</Text>
          </View>
        ))}

        <View style={s.tailSpace} />
      </ScrollView>

      {mustAccept ? (
        <View style={s.bar}>
          <Button
            label={saving ? t('pleaseWait') : t('termsAcceptButton')}
            onPress={accept}
            loading={saving}
          />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },

  body: { padding: spacing.lg, paddingBottom: spacing.xxl },
  // Room for the fixed accept bar, so the last clause is not hidden behind
  // the one control that requires having read it.
  bodyWithBar: { paddingBottom: 110 },

  version: { ...typo.tiny, color: colors.faint, marginBottom: spacing.md },
  intro: { ...typo.body, color: colors.body, lineHeight: 21, marginBottom: spacing.lg },

  highlightCard: { gap: spacing.md, marginBottom: spacing.xl },
  highlightHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  highlightTitle: { ...typo.h3, color: colors.ink },

  bulletRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  bulletDot: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: colors.green900, marginTop: 7,
  },
  bulletText: { flex: 1, ...typo.body, color: colors.body, lineHeight: 21 },

  sectionTitle: { ...typo.h2, color: colors.ink, marginBottom: spacing.lg },

  clause: { marginBottom: spacing.xl },
  clauseTitle: { ...typo.h3, color: colors.ink, marginBottom: spacing.sm },
  // 22 rather than the usual 21: this is the longest continuous prose in the
  // app and the only screen somebody reads top to bottom rather than scans.
  clauseText: { ...typo.body, color: colors.body, lineHeight: 22 },

  tailSpace: { height: spacing.xl },

  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.line,
  },
});
