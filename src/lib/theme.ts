// Single source of truth for the Kwiko look. Every screen pulls colors,
// spacing and radii from here — change a value once and the whole app
// follows, instead of hunting hex codes screen by screen.

// Kwiko runs a dark theme in green and gold — the palette of the printed
// pamphlet the shops are recruited with, so the paper in a shop owner's hand
// and the app on their phone read as one brand. Every screen reads its
// colours from here, so the whole app's skin is this one object.
//
// WHERE THE GREEN GOES. The brand green fills the header band and nothing
// else. The page beneath it is a near-black neutral. An earlier pass made the
// whole page green, and the result was that everything on it — tiles, cards,
// artwork, the bottom bar — had to fight the background for attention, and
// the app read as a wash of one colour rather than as content. Every serious
// delivery app does the same thing: a coloured top, then a near-black page,
// so the colour that reaches the eye is the colour of the goods.
//
// Gold is the second brand colour, not a highlight colour. It carries the
// primary button, the brand mark, and the hairline "lining" along the bottom
// of the header band — the one motif the pamphlet and the app share. It is
// deliberately NOT on every card: a gold edge on everything is the same
// mistake as a green everything, one step quieter.
//
// Two greens exist because one cannot do both jobs. `green900` is accent text
// and icons ON a dark surface, so it has to be bright. `greenFill` is a
// surface WITH white text on it, so it has to be dark. A single token was
// always a compromise that failed one of the two.
export const colors = {
  // Brand — green
  green900: '#35C077',
  green100: '#17402B',
  /** A green surface carrying white text: the `dark` button, filled states. */
  greenFill: '#0F4E31',
  headerBg: '#14663D',

  // Brand — gold
  yellow: '#E9BC55',
  yellowDeep: '#B98A22',
  /** Gold for small text and fine detail on a dark ground. */
  goldSoft: '#F3D488',
  /** The lining, and the ONLY place gold is spent as an edge: the bottom of
   *  a header band, where it separates the green top section from the page.
   *  It reads at 5.2:1 against the page below it, which is the contrast that
   *  matters — the header is the thing it is drawing a line under. Cards,
   *  product cards and the tab bars use the neutral `line`; a gold edge on
   *  every box is the same mistake as a green page, one step quieter. */
  goldLine: 'rgba(233,188,85,0.45)',
  /** The logo PNG's own background. The brand mark backs itself with this so
   *  an Android elevation shadow never haloes grey around the artwork — it is
   *  the file's colour, not a palette choice, so it does not follow `yellow`. */
  logoBacking: '#FFC72C',

  // Text. Four steps, each one a real step: 15.3 / 10.4 / 6.4 / 5.2 against a
  // card. Very slightly cool-neutral rather than sage — on a neutral ground a
  // green-tinted grey reads as "the green leaked", which is the impression
  // this whole pass exists to remove.
  ink: '#F3F4F1',
  body: '#C7CCC8',
  muted: '#98A29B',
  faint: '#889189',

  // Surfaces. Near-black, with just enough green left in the mix that it sits
  // under the header band as the same family rather than as a cold grey slab.
  // The lift from page to card is small on purpose: spacing and a hairline do
  // the separating, which is what stops a list of cards reading as a stack of
  // boxes.
  bg: '#0C0F0D',
  surface: '#191E1B',
  surfaceAlt: '#212724',
  line: '#363E3A',
  /** The UNFILLED half of a progress track, and large decorative type.
   *
   *  `line` is a hairline between two surfaces and is tuned for that job at
   *  1.5:1 — correct for a divider, invisible as a bar. A route strip or a
   *  timeline drawn in `line` leaves the rider puck floating on nothing, and
   *  the whole point of a track is that you can see the part still to come.
   *  3.5:1 on a card, 4.0:1 on the page: visible, still clearly the empty
   *  half. */
  track: '#6A746F',

  // Status. Kept as their own hues rather than green-tinted: a warning that
  // has drifted toward the brand colour stops reading as a warning.
  danger: '#FF8674',
  dangerBg: '#3A1A16',
  warn: '#F5C043',
  warnBg: '#37290F',
  info: '#79B4FF',
  infoBg: '#152B3E',

  // Accents
  star: '#F5B52C',
  // The OFF track of a switch. It once borrowed `line`, which lands around
  // 1.4:1 against a card — the control was effectively invisible in exactly
  // the state a shop owner needs to find it in, since "off" is what they tap
  // to reopen a closed shop or restock a sold-out item.
  //
  // This value is chosen for the KNOB that sits on it (4.3:1). What separates
  // the track from the card is its `faint` border at 5.2:1 — the edge is what
  // draws the control. Tuning the fill for the card instead cost the knob its
  // contrast and bought a border nobody could see.
  switchOff: '#5A7A5E',
  // A disabled control states itself rather than being a half-transparent
  // ghost of an enabled one. Blanket `opacity: 0.5` composited the label down
  // to 1.8:1 on the dark button — the disabled state was unreadable, which is
  // the one state that has to explain itself.
  disabledBg: '#262B28',
  disabledFg: '#A9B5A5',
  // Skeleton placeholders sit between surfaceAlt and line so a loading
  // card reads as "content is coming" rather than as an empty card.
  skeleton: '#242A27',
  // Foreground for anything sitting on yellow or on the brand green — the
  // near-white `ink` would vanish on both.
  onAccent: '#07120B',
  // Scrim laid over artwork so white text stays readable on any image.
  scrim: 'rgba(8,11,9,0.58)',

  // --- Merchandising ---------------------------------------------------
  // A saving stated as a percentage off MRP. Green rather than the blue the
  // big apps use: on a green-and-gold brand a blue savings line reads as a
  // borrowed component, and green already means "good for you" everywhere
  // else in this app.
  savings: '#4FD18B',
  /** The ground behind a price when the discount is steep enough to shout
   *  about. Gold on near-black at 11:1 — it is the loudest thing on a product
   *  card, which is the entire point, so it is spent on roughly one card in a
   *  grid rather than on all of them. */
  priceHotBg: '#E9BC55',
  priceHotFg: '#1A1206',
  /** "6k+ sold last week", "4 left" — social proof and scarcity. Warm, and
   *  deliberately not the brand green, so a shopper's eye can tell a saving
   *  from a crowd signal without reading either. */
  proof: '#E7C98A',
  scarce: '#FFC07A',
  scarceBg: '#3A2A16',

  // An order that has slipped its promise. Its own band across the top of
  // tracking — amber rather than red, because late is not broken, and a red
  // bar over a delivery that is still coming reads as a cancellation.
  lateBg: '#4A3212',
  lateFg: '#FFD089',

  // On-dark
  onDark: '#FFFFFF',
  // 0.80, not 0.66: `headerBg` is three times brighter than the band this was
  // set against, and at 0.66 every header eyebrow and subtitle dropped to
  // 4.0:1 — and to 3.4:1 inside a translucent panel on that same band.
  onDarkMuted: 'rgba(255,255,255,0.80)',
  onDarkSurface: 'rgba(255,255,255,0.10)',
  onDarkBorder: 'rgba(255,255,255,0.18)',
} as const;

// The customer tab bar floats over the content rather than sitting in the
// layout flow, so every scrolling tab screen has to reserve this much room at
// the bottom or its last row hides underneath the bar. One constant, so the
// bar's height and the padding that clears it can never drift apart.
export const layout = {
  tabBarSpace: 96,
  // The smallest a control may be and still be reliably hittable with a
  // thumb. Both platform guidelines land in the 44–48dp range; anything under
  // it gets either real padding or a hitSlop that brings it up to this.
  // Kwiko's users are often holding the phone one-handed behind a shop
  // counter, so this is a floor, not an aspiration.
  minTarget: 44,
} as const;

// hitSlop that lifts a control of `size` up to layout.minTarget. Returns a
// symmetric box, and never a negative one — a control that is already big
// enough gets a small courtesy margin rather than a shrinking slop.
export const slopTo = (size: number, min: number = layout.minTarget) => {
  const pad = Math.max(6, Math.ceil((min - size) / 2));
  return { top: pad, bottom: pad, left: pad, right: pad };
};

// Icon sizes. Every icon in the app used to carry its own hand-picked number,
// which is how the set drifted down to 10–15px — individually defensible,
// collectively a screen of specks. These are the defaults new code should
// reach for; existing call sites still carry their own numbers, so this is
// where the set is heading rather than where all of it already is.
export const icon = {
  /** Inline with small text: a clock beside a delivery time, a star in a chip. */
  xs: 14,
  /** Inline with body text, chevrons, field affordances. */
  sm: 17,
  /** The default: buttons, list rows, header controls. */
  md: 20,
  /** Feature icons: stat tiles, empty states, category wells. */
  lg: 26,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 36,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

// The five faces, by the job they do rather than by their numeric weight.
// New code reaches for these; the ~270 styles that pre-date the typeface
// carry the same family strings inline, which is the same thing said twice
// rather than two different things.
//
// There is no `fontWeight` anywhere in this app on purpose. React Native
// does not synthesise weights for a custom family on Android: `Figtree` at
// weight '800' renders Regular, silently, and only on Android — the kind of
// bug that survives a simulator and ships. The weight IS the file.
export const fonts = {
  regular: 'Figtree-Regular',
  medium: 'Figtree-Medium',
  semibold: 'Figtree-SemiBold',
  bold: 'Figtree-Bold',
  extrabold: 'Figtree-ExtraBold',
} as const;

// The scale sits one notch above where it started. The first pass was set
// while reading the app on a desktop simulator at 2x, where 12.5px body copy
// looks considered; on a real phone held at arm's length behind a shop
// counter it reads as fine print, and a customer skimming a grid of onions
// and biscuits is not going to squint. Every number here went up by roughly
// one step, which is a scale change rather than forty separate tweaks — the
// whole app moves together and the proportions between the steps survive.
export const type = {
  // Tracking goes NEGATIVE as size goes up. Figtree is geometric with a tall
  // x-height, and at 22px and above the default spacing reads loose and
  // cheap — the letters stop forming a word and start forming a row. Every
  // typeface wants this; it is the single change that makes headings look
  // set rather than typed.
  display: { fontSize: 34, fontFamily: 'Figtree-ExtraBold' as const, letterSpacing: -0.8 },
  /** The one number a customer actually reads on a tracking screen. */
  hero: { fontSize: 26, fontFamily: 'Figtree-ExtraBold' as const, letterSpacing: -0.5 },
  h1: { fontSize: 23, fontFamily: 'Figtree-ExtraBold' as const, letterSpacing: -0.4 },
  h2: { fontSize: 18.5, fontFamily: 'Figtree-ExtraBold' as const, letterSpacing: -0.25 },
  h3: { fontSize: 16.5, fontFamily: 'Figtree-Bold' as const, letterSpacing: -0.15 },
  body: { fontSize: 14.5, fontFamily: 'Figtree-Medium' as const },
  bodyStrong: { fontSize: 14.5, fontFamily: 'Figtree-Bold' as const },
  small: { fontSize: 13, fontFamily: 'Figtree-SemiBold' as const },
  tiny: { fontSize: 11, fontFamily: 'Figtree-Bold' as const, letterSpacing: 0.5 },
} as const;

export const shadow = {
  card: {
    shadowColor: '#04140C',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  fab: {
    shadowColor: colors.yellowDeep,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  bar: {
    shadowColor: '#04140C',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -3 },
    elevation: 12,
  },
} as const;

// One place to format money so ₹ formatting never drifts between screens.
// Grouped by hand in the Indian style (1,23,456) rather than via Intl —
// React Native's JS engine ships an incomplete Intl, and a missing locale
// there throws at runtime instead of degrading gracefully.
export const money = (value: number) => {
  const n = Number(value ?? 0);
  const rounded = Math.round(n * 100) / 100;
  const isNegative = rounded < 0;
  const abs = Math.abs(rounded);

  const whole = Math.floor(abs);
  const paise = Math.round((abs - whole) * 100);

  const digits = String(whole);
  let grouped: string;
  if (digits.length <= 3) {
    grouped = digits;
  } else {
    const last3 = digits.slice(-3);
    const rest = digits.slice(0, -3);
    grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  }

  const paiseSuffix = paise > 0 ? `.${String(paise).padStart(2, '0')}` : '';
  return `${isNegative ? '-' : ''}₹${grouped}${paiseSuffix}`;
};

// Short, locale-safe date like "3 Sep 2026" — again avoiding Intl.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const formatDate = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

// "12 Aug, 4:05 pm" — used where the time of day matters (order rows,
// status timelines) and the bare date would be ambiguous.
export const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const h24 = d.getHours();
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mins = String(d.getMinutes()).padStart(2, '0');
  const suffix = h24 < 12 ? 'am' : 'pm';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${h12}:${mins} ${suffix}`;
};

// Discount percentage for an offer, or null when no offer is running.
// Returns null (rather than 0) for a nonsense mrp — an mrp at or below
// the selling price is a data-entry slip, and showing "0% off" next to
// a struck-out price looks broken to the customer.
export const discountPercent = (price: number, mrp: number | null) => {
  if (mrp == null) return null;
  const p = Number(price);
  const m = Number(mrp);
  if (!Number.isFinite(p) || !Number.isFinite(m) || m <= p || m <= 0) return null;
  return Math.round(((m - p) / m) * 100);
};
