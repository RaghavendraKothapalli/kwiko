import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { colors, spacing, type as typo } from '../../lib/theme';
import { Button, Card, Field, ScreenHeader, Stars } from '../../components/ui';

// The word shown under the stars. Index 0 is unused so rating 1..5 maps
// directly to WORDS[rating] with no off-by-one arithmetic at the call site.
const WORDS: (TranslationKey | null)[] = [
  null, 'rateTerrible', 'ratePoor', 'rateOk', 'rateGood', 'rateGreat',
];

export default function RateOrderScreen({ route, navigation }: any) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { customerId } = useAuth();

  const orderId: string = route?.params?.orderId ?? '';
  const shopId: string = route?.params?.shopId ?? '';
  const shopName: string = route?.params?.shopName ?? '';

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (rating === 0) {
      toast(t('rateRequired'), 'error');
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('reviews').insert({
      order_id: orderId,
      customer_id: customerId,
      shop_id: shopId,
      rating,
      comment: comment.trim() || null,
    });
    setSaving(false);

    if (error) {
      // reviews_order_uniq makes a second submit for the same order a
      // duplicate-key error rather than a silent second row.
      console.error('[RateOrder] submit failed:', error.message);
      toast(t('rateFailed'), 'error');
      return;
    }

    toast(t('rateThanks'), 'success');
    navigation.goBack();
  };

  const word = WORDS[rating];

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title={shopName || t('rateAction')}
        subtitle={t('rateEyebrow')}
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <Card style={s.rateCard}>
          <Text style={s.question}>{t('rateQuestion')}</Text>
          <View style={s.starsWrap}>
            <Stars rating={rating} size={34} onChange={setRating} />
          </View>
          {/* Reserve the line whether or not a word is showing, so the card
              doesn't jump taller the first time a star is tapped. */}
          <Text style={[s.word, !word && s.wordPlaceholder]}>
            {word ? t(word) : t('rateRequired')}
          </Text>
        </Card>

        <Card style={s.commentCard}>
          <Field
            label={t('rateComment')}
            value={comment}
            onChangeText={setComment}
            placeholder={t('rateComment')}
            hint={t('rateCommentHint')}
            multiline
            maxLength={400}
          />
        </Card>

        <Button
          label={t('rateSubmit')}
          variant="dark"
          icon="star"
          loading={saving}
          disabled={rating === 0}
          onPress={submit}
          style={s.submitBtn}
        />

        {orderId ? (
          <Text style={s.orderNote}>
            {t('orderNumber')} #{orderId.slice(0, 8).toUpperCase()}
          </Text>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },

  rateCard: { alignItems: 'center', paddingVertical: spacing.xxl },
  question: { ...typo.h2, color: colors.ink, textAlign: 'center' },
  starsWrap: { marginTop: spacing.xl },
  word: { ...typo.h3, color: colors.green900, marginTop: spacing.lg },
  wordPlaceholder: { color: colors.faint, fontFamily: 'Figtree-SemiBold', fontSize: 12.5 },

  commentCard: {},
  submitBtn: { marginTop: spacing.sm },
  orderNote: {
    ...typo.small, color: colors.faint, textAlign: 'center',
    marginTop: spacing.lg, fontFamily: 'Figtree-SemiBold',
  },
});
