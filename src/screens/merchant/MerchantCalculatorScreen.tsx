import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useLanguage } from '../../lib/LanguageContext';
import { useMerchant } from '../../lib/MerchantContext';
import { colors, radius, spacing, type as typo, money, slopTo } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Card, ScreenHeader } from '../../components/ui';

// The counter calculator.
//
// A kirana owner adding up an order is doing it on a calculator app, on
// paper, or in their head, and then typing the answer into Kwiko. This puts
// the adding machine inside the app and — the actual point — shows the one
// number no phone calculator can: what lands in their account after Kwiko's
// commission. An owner who can see "₹640 becomes ₹595" while they are still
// building the order understands the deal, and understanding the deal is
// what makes them stay on the platform.
//
// The × key is not decoration. Kirana arithmetic is "five packets at 24",
// not a column of unrelated numbers, and forcing that through repeated
// addition is where hand-tallies go wrong.

interface Line {
  id: number;
  unit: number;
  qty: number;
}

const KEYS: string[][] = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['.', '0', 'back'],
];

export default function MerchantCalculatorScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { shop } = useMerchant();

  const [entry, setEntry] = useState('');
  // null = typing a price. A string = typing the quantity for that price.
  const [qty, setQty] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const nextId = React.useRef(1);

  const rate = Number(shop?.commission_rate ?? 0);

  const total = useMemo(
    () => lines.reduce((sum, l) => sum + l.unit * l.qty, 0),
    [lines]
  );
  const commission = useMemo(() => (total * rate) / 100, [total, rate]);
  const payout = total - commission;

  const pending = useMemo(() => {
    const unit = Number(entry || 0);
    const q = qty === null || qty === '' ? 1 : Number(qty);
    return unit * q;
  }, [entry, qty]);

  // One test, used by both the handlers and the `disabled` props. They used
  // to disagree — the keys were gated on the string being non-empty while the
  // handlers were gated on the NUMBER being positive, so "." or "0" left both
  // keys looking live and doing nothing when tapped.
  const priceReady = Number(entry || 0) > 0;
  const qtyReady = qty === null || qty === '' || Number(qty) > 0;
  const canAdd = priceReady && qtyReady;

  // ------------------------------------------------------------- keypad
  const press = (key: string) => {
    const target = qty === null ? entry : qty;
    const setTarget = qty === null ? setEntry : setQty;

    if (key === 'back') {
      // Backspacing off the front of a quantity drops back to editing the
      // price, rather than stranding the owner in an empty ×  field.
      if (qty !== null && target === '') {
        setQty(null);
        return;
      }
      setTarget(target.slice(0, -1));
      return;
    }

    if (key === '.') {
      // Quantities are whole things — three packets, not 3.5 packets — and
      // a decimal point there is almost always a mis-tap.
      if (qty !== null) return;
      if (target.includes('.')) return;
      setTarget(target === '' ? '0.' : `${target}.`);
      return;
    }

    // Two decimal places, and no leading zero salad.
    if (qty === null) {
      const [, frac] = target.split('.');
      if (frac !== undefined && frac.length >= 2) return;
      if (target === '0' && key !== '.') {
        setTarget(key);
        return;
      }
      if (target.replace('.', '').length >= 7) return;
    } else if (target.length >= 3) {
      return;
    }

    setTarget(target + key);
  };

  const startQty = () => {
    if (!priceReady || qty !== null) return;
    setQty('');
  };

  const add = () => {
    if (!canAdd) return;
    const unit = Number(entry || 0);
    const q = qty === null || qty === '' ? 1 : Number(qty);
    // Taken BEFORE setLines: a state updater must be pure, and React may run
    // it twice, which would burn or duplicate an id.
    const id = nextId.current;
    nextId.current += 1;
    setLines((prev) => [...prev, { id, unit, qty: q }]);
    setEntry('');
    setQty(null);
  };

  const removeLine = (id: number) => setLines((prev) => prev.filter((l) => l.id !== id));

  const clearAll = () => {
    setLines([]);
    setEntry('');
    setQty(null);
  };

  const display =
    qty === null
      ? entry || '0'
      : `${entry} × ${qty === '' ? '' : qty}`;

  return (
    <View style={s.container}>
      {/* Pushed over the merchant tab bar, so it needs its own way back —
          see the same note on the calendar screen. */}
      <ScreenHeader
        subtitle={t('mCalcEyebrow')}
        title={t('mCalcTitle')}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ---- tape ---- */}
        <Card style={s.tapeCard}>
          <View style={s.tapeHead}>
            <Text style={s.tapeTitle}>{t('mTapeTitle')}</Text>
            {lines.length > 0 ? (
              <TouchableOpacity onPress={clearAll} hitSlop={slopTo(40)}>
                <Text style={s.clearText}>{t('mClearAll')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {lines.length === 0 ? (
            <Text style={s.tapeEmpty}>{t('mTapeEmpty')}</Text>
          ) : (
            <View style={s.tapeList}>
              {lines.map((l, i) => (
                <View key={l.id} style={s.tapeRow}>
                  <Text style={s.tapeIndex}>{i + 1}</Text>
                  <Text style={s.tapeCalc}>
                    {money(l.unit)}{l.qty > 1 ? `  ×  ${l.qty}` : ''}
                  </Text>
                  <Text style={s.tapeAmount}>{money(l.unit * l.qty)}</Text>
                  <TouchableOpacity onPress={() => removeLine(l.id)} hitSlop={slopTo(38)}>
                    <Icon name="xCircle" size={17} color={colors.muted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </Card>

        {/* ---- the money ---- */}
        <Card style={s.totalCard}>
          <View style={s.totalRow}>
            <Text style={s.totalLabel}>{t('mBillTotal')}</Text>
            <Text style={s.totalValue}>{money(total)}</Text>
          </View>

          <View style={s.splitRow}>
            <View style={s.splitCell}>
              <Text style={s.splitLabel}>
                {t('mCommissionLabel')} {rate > 0 ? `(${rate}%)` : ''}
              </Text>
              <Text style={s.splitMinus}>− {money(commission)}</Text>
            </View>
            <View style={s.splitDivider} />
            <View style={s.splitCell}>
              <Text style={s.splitLabel}>{t('mYouGetLabel')}</Text>
              <Text style={s.splitPayout}>{money(payout)}</Text>
            </View>
          </View>

          <Text style={s.totalNote}>{t('mCalcNote')}</Text>
        </Card>

        {/* ---- keypad ---- */}
        <Card style={s.padCard}>
          <View style={s.display}>
            <Text style={s.displayText} numberOfLines={1} adjustsFontSizeToFit>
              {display}
            </Text>
            {pending > 0 && qty !== null && qty !== '' ? (
              <Text style={s.displayHint}>= {money(pending)}</Text>
            ) : null}
          </View>

          {KEYS.map((row, r) => (
            <View key={r} style={s.padRow}>
              {row.map((key) => (
                <TouchableOpacity
                  key={key}
                  style={s.key}
                  onPress={() => press(key)}
                  activeOpacity={0.7}
                >
                  {key === 'back' ? (
                    <Icon name="backspace" size={21} color={colors.body} />
                  ) : (
                    <Text style={s.keyText}>{key}</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          ))}

          <View style={s.padRow}>
            <TouchableOpacity
              style={[s.key, s.keyTimes, (!priceReady || qty !== null) && s.keyOff]}
              onPress={startQty}
              disabled={!priceReady || qty !== null}
              activeOpacity={0.7}
            >
              <Text style={[s.keyTimesText, (!priceReady || qty !== null) && s.keyTextOff]}>×</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[s.key, s.keyAdd, !canAdd && s.keyOff]}
              onPress={add}
              disabled={!canAdd}
              activeOpacity={0.85}
            >
              <Icon
                name="plus"
                size={20}
                color={canAdd ? colors.onAccent : colors.disabledFg}
              />
              <Text style={[s.keyAddText, !canAdd && s.keyTextOff]}>{t('mAddLine')}</Text>
            </TouchableOpacity>
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg },

  tapeCard: {},
  tapeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tapeTitle: { ...typo.h3, color: colors.ink },
  clearText: { fontSize: 12, fontFamily: 'Figtree-Bold', color: colors.danger },
  tapeEmpty: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: spacing.md },
  tapeList: { marginTop: spacing.md },
  tapeRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: 7, minHeight: 40,
  },
  tapeIndex: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.faint, width: 16 },
  tapeCalc: { flex: 1, ...typo.body, color: colors.body },
  tapeAmount: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.ink },

  totalCard: {},
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { ...typo.h3, color: colors.ink },
  totalValue: { fontSize: 25, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  splitRow: {
    flexDirection: 'row', alignItems: 'stretch',
    marginTop: spacing.lg, borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    paddingVertical: spacing.md,
  },
  splitCell: { flex: 1, paddingHorizontal: spacing.md, gap: 4 },
  splitDivider: { width: 1, backgroundColor: colors.line },
  splitLabel: { ...typo.tiny, fontSize: 9, fontFamily: 'Figtree-Regular', color: colors.muted },
  splitMinus: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.danger },
  splitPayout: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  totalNote: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: spacing.md, lineHeight: 17 },

  padCard: { gap: spacing.sm },
  display: {
    minHeight: 62, borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    justifyContent: 'center', paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  displayText: { fontSize: 27, fontFamily: 'Figtree-ExtraBold', color: colors.ink, textAlign: 'right' },
  displayHint: { ...typo.small, color: colors.green900, fontFamily: 'Figtree-Bold', textAlign: 'right', marginTop: 2 },

  padRow: { flexDirection: 'row', gap: spacing.sm },
  key: {
    flex: 1, minHeight: 54, borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: spacing.sm,
  },
  keyText: { fontSize: 21, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  keyTimes: { flex: 0.6 },
  keyTimesText: { fontSize: 21, fontFamily: 'Figtree-ExtraBold', color: colors.body },
  keyAdd: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  keyAddText: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },
  // A disabled key states itself rather than fading out — a half-transparent
  // key on a dark pad is unreadable, which is the one state that has to
  // explain why nothing happened.
  keyOff: { backgroundColor: colors.disabledBg, borderColor: colors.disabledFg },
  keyTextOff: { color: colors.disabledFg },
});
