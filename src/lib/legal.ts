import { Role } from './AuthContext';

// The rules everybody agrees to, in both languages, for all three roles.
//
// NOT LEGAL ADVICE, AND THIS COMMENT IS PART OF THE FILE ON PURPOSE.
// These are written to be honest, readable, and specific to how Kwiko
// actually works in Kovvur — which is more than most small apps ship with.
// They are not a substitute for a lawyer reading them before real money and
// real strangers are involved. Have a local advocate look at the merchant and
// delivery sets in particular: those two create commercial relationships and
// touch other people's income, which is where the real exposure is.
//
// WHY THE THREE SETS ARE SEPARATE
// A customer, a shop owner and a delivery partner are agreeing to genuinely
// different things. One combined document would be four pages of which three
// do not apply to whoever is reading it, which is the reliable way to make
// sure nobody reads any of it. Each role sees only what binds them.
//
// WHY IT IS VERSIONED
// `terms_acceptances` records which version somebody accepted and in which
// language (see 010_auth_roles.sql). Bump TERMS_VERSION whenever the wording
// changes in a way that matters, and every user is asked to accept again on
// their next launch — because consent to v1 is not consent to v2, and a
// boolean column could never tell you which one somebody actually saw.

export const TERMS_VERSION = '1.0';

/** When these terms were last written. Shown at the top of the reader. */
export const TERMS_UPDATED = '15 September 2026';

export type Lang = 'en' | 'te';

export interface Clause {
  title: Record<Lang, string>;
  text: Record<Lang, string>;
}

export interface TermsDoc {
  /** The one-line description of what this document is. */
  intro: Record<Lang, string>;
  /** The three or four things that matter most, shown on the login screen
   *  itself so the tick-box is not the first time anybody sees them. */
  highlights: Record<Lang, string>[];
  clauses: Clause[];
}

// ---------------------------------------------------------------------------
// Customer
// ---------------------------------------------------------------------------

const CUSTOMER: TermsDoc = {
  intro: {
    en: 'These are the terms for ordering on Kwiko. Please read them before you continue.',
    te: 'Kwiko లో ఆర్డర్ చేయడానికి ఇవి నిబంధనలు. కొనసాగే ముందు దయచేసి చదవండి.',
  },
  highlights: [
    {
      en: 'Payment is cash on delivery. We do not ask for card or UPI details in the app.',
      te: 'చెల్లింపు డెలివరీ సమయంలో నగదు రూపంలో మాత్రమే. యాప్‌లో కార్డ్ లేదా UPI వివరాలు ఎప్పుడూ అడగము.',
    },
    {
      en: 'We use your phone number, address and location only to deliver your order.',
      te: 'మీ ఆర్డర్ డెలివరీ చేయడానికి మాత్రమే మీ ఫోన్ నంబర్, చిరునామా, లొకేషన్ ఉపయోగిస్తాము.',
    },
    {
      en: 'You can cancel free of charge until the shop starts preparing your order.',
      te: 'షాప్ మీ ఆర్డర్ సిద్ధం చేయడం మొదలుపెట్టే వరకు ఉచితంగా రద్దు చేసుకోవచ్చు.',
    },
    {
      en: 'You must be 18 or older to place an order.',
      te: 'ఆర్డర్ చేయడానికి మీ వయసు 18 సంవత్సరాలు లేదా అంతకంటే ఎక్కువ ఉండాలి.',
    },
  ],
  clauses: [
    {
      title: { en: 'Who can use Kwiko', te: 'Kwiko ఎవరు ఉపయోగించవచ్చు' },
      text: {
        en: 'You must be at least 18 years old and have a phone number you control. We verify that number with a one-time code every time you sign in. Do not let anybody else order using your account — orders placed from your account are treated as yours.',
        te: 'మీకు కనీసం 18 సంవత్సరాలు ఉండాలి, మరియు మీ స్వంత ఫోన్ నంబర్ ఉండాలి. ప్రతిసారి సైన్ ఇన్ అయినప్పుడు OTP ద్వారా ఆ నంబర్‌ను ధృవీకరిస్తాము. మీ ఖాతా నుండి ఇతరులు ఆర్డర్ చేయనివ్వకండి — మీ ఖాతా నుండి వచ్చిన ఆర్డర్లు మీవిగానే పరిగణించబడతాయి.',
      },
    },
    {
      title: { en: 'What Kwiko is', te: 'Kwiko అంటే ఏమిటి' },
      text: {
        en: 'Kwiko connects you with shops and service providers in and around Kovvur. The shops sell the goods and set their own prices; the service providers do the work. Kwiko carries the order between you and them and arranges delivery. We are not the manufacturer or the seller of what you buy.',
        te: 'Kovvur మరియు చుట్టుపక్కల ఉన్న షాపులు, సేవలు అందించేవారితో Kwiko మిమ్మల్ని కలుపుతుంది. వస్తువులను షాపులు అమ్ముతాయి, ధరలను వారే నిర్ణయిస్తారు; సేవలను ఆ సేవకులే చేస్తారు. Kwiko మీ మధ్య ఆర్డర్‌ను చేరవేసి డెలివరీని ఏర్పాటు చేస్తుంది. మీరు కొనే వస్తువులకు మేము తయారీదారులం లేదా విక్రేతలం కాదు.',
      },
    },
    {
      title: { en: 'Prices, availability and substitutions', te: 'ధరలు, లభ్యత, ప్రత్యామ్నాయాలు' },
      text: {
        en: 'Prices and stock are set by each shop and can change. If something you ordered is not available, the shop may contact you to offer a replacement or may remove it from the order — you are only charged for what is actually delivered. Weights of loose items such as vegetables, meat and fish are approximate.',
        te: 'ధరలు మరియు స్టాక్ ప్రతి షాప్ నిర్ణయిస్తుంది, అవి మారవచ్చు. మీరు ఆర్డర్ చేసినది అందుబాటులో లేకపోతే, షాప్ మిమ్మల్ని సంప్రదించి ప్రత్యామ్నాయం ఇవ్వవచ్చు లేదా ఆ వస్తువును తీసివేయవచ్చు — నిజంగా డెలివరీ అయిన వాటికి మాత్రమే మీరు చెల్లిస్తారు. కూరగాయలు, మాంసం, చేపలు వంటి వాటి బరువులు సుమారుగా ఉంటాయి.',
      },
    },
    {
      title: { en: 'Payment', te: 'చెల్లింపు' },
      text: {
        en: 'All orders are cash on delivery. Please keep the amount shown in the app ready. Kwiko will never ask you for a card number, UPI PIN, bank details or an OTP for a payment — if anybody asks you for these claiming to be from Kwiko, it is a fraud and you should refuse and report it.',
        te: 'అన్ని ఆర్డర్లు డెలివరీ సమయంలో నగదు చెల్లింపు. యాప్‌లో చూపిన మొత్తాన్ని సిద్ధంగా ఉంచుకోండి. Kwiko ఎప్పుడూ మీ కార్డ్ నంబర్, UPI PIN, బ్యాంక్ వివరాలు లేదా చెల్లింపు OTP అడగదు — Kwiko నుండి అని చెప్పి ఎవరైనా ఇవి అడిగితే అది మోసం, నిరాకరించి మాకు తెలియజేయండి.',
      },
    },
    {
      title: { en: 'Delivery fee and tips', te: 'డెలివరీ ఛార్జి మరియు టిప్' },
      text: {
        en: 'A flat delivery fee is shown before you confirm. Home service bookings have no delivery fee. Any tip you add is passed to the delivery partner in full; Kwiko takes no commission on a tip.',
        te: 'మీరు నిర్ధారించే ముందు స్థిరమైన డెలివరీ ఛార్జి చూపబడుతుంది. హోమ్ సర్వీస్ బుకింగ్‌లకు డెలివరీ ఛార్జి ఉండదు. మీరు ఇచ్చే టిప్ మొత్తం డెలివరీ పార్టనర్‌కు పూర్తిగా చేరుతుంది; టిప్ మీద Kwiko ఎటువంటి కమిషన్ తీసుకోదు.',
      },
    },
    {
      title: { en: 'Your address and being there', te: 'మీ చిరునామా మరియు అందుబాటులో ఉండటం' },
      text: {
        en: 'Give an accurate address and landmark, and keep your phone reachable while the order is on its way. If nobody is available and we cannot reach you, the order may be returned and you may be asked to pay the delivery fee on your next order. For home services, please be at the address during the time slot you booked.',
        te: 'ఖచ్చితమైన చిరునామా, ల్యాండ్‌మార్క్ ఇవ్వండి, ఆర్డర్ వస్తున్నప్పుడు మీ ఫోన్ అందుబాటులో ఉంచండి. ఎవరూ అందుబాటులో లేక మిమ్మల్ని సంప్రదించలేకపోతే, ఆర్డర్ వెనక్కి వెళ్ళవచ్చు, తదుపరి ఆర్డర్‌లో డెలివరీ ఛార్జి చెల్లించమని అడగవచ్చు. హోమ్ సర్వీసుల కోసం, మీరు బుక్ చేసిన సమయంలో చిరునామా వద్ద ఉండండి.',
      },
    },
    {
      title: { en: 'Cancelling an order', te: 'ఆర్డర్ రద్దు చేయడం' },
      text: {
        en: 'You can cancel free of charge while the order is still placed or confirmed. Once the shop starts preparing it, it cannot be cancelled from the app — call the support number and we will help where we can. A shop may also cancel if an item turns out to be unavailable.',
        te: 'ఆర్డర్ placed లేదా confirmed స్థితిలో ఉన్నంత వరకు ఉచితంగా రద్దు చేయవచ్చు. షాప్ సిద్ధం చేయడం మొదలుపెట్టాక యాప్ నుండి రద్దు చేయలేరు — సపోర్ట్ నంబర్‌కు కాల్ చేయండి, మేము సాధ్యమైనంత సహాయం చేస్తాము. వస్తువు అందుబాటులో లేకపోతే షాప్ కూడా రద్దు చేయవచ్చు.',
      },
    },
    {
      title: { en: 'If something is wrong', te: 'ఏదైనా తప్పుగా ఉంటే' },
      text: {
        en: 'Check your order at the door. If an item is missing, damaged, spoiled or clearly not what you ordered, tell the delivery partner and contact support the same day. We will arrange a replacement or an adjustment with the shop. Perishable goods that have been accepted and kept cannot be returned later.',
        te: 'తలుపు వద్దే మీ ఆర్డర్ చూసుకోండి. ఏదైనా వస్తువు లేకపోతే, పాడైపోతే, చెడిపోతే లేదా ఆర్డర్ చేసినది కాకపోతే, డెలివరీ పార్టనర్‌కు చెప్పి అదే రోజు సపోర్ట్‌ను సంప్రదించండి. షాప్‌తో మాట్లాడి ప్రత్యామ్నాయం లేదా సర్దుబాటు ఏర్పాటు చేస్తాము. తీసుకుని ఉంచుకున్న పాడైపోయే వస్తువులను తర్వాత తిరిగి ఇవ్వలేరు.',
      },
    },
    {
      title: { en: 'Your information', te: 'మీ సమాచారం' },
      text: {
        en: 'We store your phone number, your name if you give it, your saved addresses, your order history and — when you allow it — your device location, which is used to fill in your address and to help the delivery partner find your door. The shop you order from sees your name, phone and address for that order only. The delivery partner sees them while the order is with them, and loses access once it is delivered. We do not sell your information to anybody.',
        te: 'మీ ఫోన్ నంబర్, మీరు ఇస్తే మీ పేరు, సేవ్ చేసిన చిరునామాలు, ఆర్డర్ చరిత్ర, మరియు మీరు అనుమతిస్తే మీ పరికర లొకేషన్ నిల్వ చేస్తాము — లొకేషన్ చిరునామా నింపడానికి, డెలివరీ పార్టనర్ మీ ఇంటిని కనుగొనడానికి ఉపయోగిస్తాము. మీరు ఆర్డర్ చేసిన షాప్‌కు ఆ ఆర్డర్ కోసం మాత్రమే మీ పేరు, ఫోన్, చిరునామా కనిపిస్తాయి. డెలివరీ పార్టనర్‌కు ఆర్డర్ వారి వద్ద ఉన్నంత వరకే కనిపిస్తాయి, డెలివరీ అయ్యాక కనిపించవు. మీ సమాచారాన్ని మేము ఎవరికీ అమ్మము.',
      },
    },
    {
      title: { en: 'Tracking your order', te: 'మీ ఆర్డర్ ట్రాకింగ్' },
      text: {
        en: 'While a delivery partner is carrying your order you can see their position on a map and an estimated arrival time. The estimate is a guess based on distance and normal local conditions — traffic, weather and the shop being busy all move it, and it is not a promise.',
        te: 'డెలివరీ పార్టనర్ మీ ఆర్డర్ తీసుకువస్తున్నప్పుడు వారి స్థానం మ్యాప్‌లో, రావడానికి అంచనా సమయం చూడవచ్చు. ఈ అంచనా దూరం మరియు సాధారణ పరిస్థితుల ఆధారంగా ఒక అంచనా మాత్రమే — ట్రాఫిక్, వాతావరణం, షాప్ రద్దీ వల్ల మారుతుంది, ఇది హామీ కాదు.',
      },
    },
    {
      title: { en: 'How you behave', te: 'మీ ప్రవర్తన' },
      text: {
        en: 'Please treat shop staff and delivery partners with basic courtesy. Abuse, threats, harassment or refusing to pay for a delivered order will get your account suspended. Ratings and reviews should be about your actual order — do not post abuse or anything untrue.',
        te: 'షాప్ సిబ్బంది, డెలివరీ పార్టనర్‌లతో మర్యాదగా ప్రవర్తించండి. దుర్భాషలు, బెదిరింపులు, వేధింపులు, లేదా డెలివరీ అయిన ఆర్డర్‌కు చెల్లించకపోవడం వల్ల మీ ఖాతా నిలిపివేయబడుతుంది. రేటింగ్‌లు, రివ్యూలు మీ నిజమైన ఆర్డర్ గురించే ఉండాలి — దుర్భాషలు లేదా అబద్ధాలు రాయవద్దు.',
      },
    },
    {
      title: { en: 'Service area and availability', te: 'సేవా ప్రాంతం మరియు అందుబాటు' },
      text: {
        en: 'Kwiko currently serves Kovvur and nearby areas. Delivery times depend on the shop, the distance and the weather. We may pause service without notice during floods, festivals, power cuts or other disruptions.',
        te: 'ప్రస్తుతం Kwiko Kovvur మరియు చుట్టుపక్కల ప్రాంతాలలో సేవలు అందిస్తుంది. డెలివరీ సమయాలు షాప్, దూరం, వాతావరణం మీద ఆధారపడతాయి. వరదలు, పండుగలు, కరెంట్ కోతలు లేదా ఇతర అంతరాయాల సమయంలో ముందస్తు సమాచారం లేకుండా సేవలు నిలిపివేయవచ్చు.',
      },
    },
    {
      title: { en: 'Changes and contact', te: 'మార్పులు మరియు సంప్రదింపు' },
      text: {
        en: 'We may update these terms. If they change in a way that matters, you will be asked to accept the new version the next time you open the app. For any question or complaint, use the support number on the Account screen.',
        te: 'ఈ నిబంధనలను మేము మార్చవచ్చు. ముఖ్యమైన మార్పు ఉంటే, తదుపరిసారి యాప్ తెరిచినప్పుడు కొత్త వెర్షన్‌ను అంగీకరించమని అడుగుతాము. ఏదైనా ప్రశ్న లేదా ఫిర్యాదు కోసం Account స్క్రీన్‌లోని సపోర్ట్ నంబర్ ఉపయోగించండి.',
      },
    },
  ],
};

// ---------------------------------------------------------------------------
// Merchant
// ---------------------------------------------------------------------------

const MERCHANT: TermsDoc = {
  intro: {
    en: 'These are the terms for selling on Kwiko. They cover your licences, your prices, our commission and how you get paid.',
    te: 'Kwiko లో అమ్మడానికి ఇవి నిబంధనలు. మీ లైసెన్సులు, ధరలు, మా కమిషన్, మీకు చెల్లింపు ఎలా జరుగుతుందో ఇవి వివరిస్తాయి.',
  },
  highlights: [
    {
      en: 'You are responsible for the quality, weight and safety of everything you sell.',
      te: 'మీరు అమ్మే ప్రతి వస్తువు నాణ్యత, బరువు, భద్రతకు మీరే బాధ్యులు.',
    },
    {
      en: 'Kwiko takes a commission on the goods total only — never on the delivery fee or a tip.',
      te: 'Kwiko వస్తువుల మొత్తంపై మాత్రమే కమిషన్ తీసుకుంటుంది — డెలివరీ ఛార్జి లేదా టిప్ మీద ఎప్పుడూ కాదు.',
    },
    {
      en: 'Customer details are for that one order. Using them for your own marketing is not allowed.',
      te: 'కస్టమర్ వివరాలు ఆ ఒక్క ఆర్డర్ కోసమే. మీ సొంత ప్రచారానికి వాటిని ఉపయోగించడం అనుమతించబడదు.',
    },
    {
      en: 'Keep your prices and stock accurate. Repeated cancellations can suspend your shop.',
      te: 'మీ ధరలు, స్టాక్ ఖచ్చితంగా ఉంచండి. పదే పదే రద్దు చేస్తే మీ షాప్ నిలిపివేయబడవచ్చు.',
    },
  ],
  clauses: [
    {
      title: { en: 'Your shop and your licences', te: 'మీ షాప్ మరియు మీ లైసెన్సులు' },
      text: {
        en: 'You confirm that you own or are authorised to run the shop listed, and that you hold every licence the law requires for what you sell — an FSSAI registration for prepared food, a drug licence for medicines, and any local trade licence. Keep them valid. If a licence lapses or is cancelled, tell us and stop selling that category immediately.',
        te: 'జాబితా చేసిన షాప్ మీ సొంతమని లేదా నడపడానికి మీకు అధికారం ఉందని, మీరు అమ్మే వాటికి చట్టం అడిగే ప్రతి లైసెన్స్ మీ వద్ద ఉందని మీరు ధృవీకరిస్తున్నారు — తయారుచేసిన ఆహారానికి FSSAI రిజిస్ట్రేషన్, మందులకు డ్రగ్ లైసెన్స్, మరియు స్థానిక ట్రేడ్ లైసెన్స్. వాటిని చెల్లుబాటులో ఉంచండి. లైసెన్స్ గడువు ముగిసినా రద్దయినా మాకు చెప్పి ఆ విభాగం అమ్మకం వెంటనే ఆపండి.',
      },
    },
    {
      title: { en: 'What you may sell', te: 'మీరు ఏమి అమ్మవచ్చు' },
      text: {
        en: 'Only goods and services you are legally allowed to sell. No alcohol, tobacco, prescription medicines without a valid prescription, counterfeit goods, expired stock, or anything banned under Indian law. Kwiko may remove any listing without notice.',
        te: 'చట్టపరంగా మీరు అమ్మడానికి అనుమతి ఉన్న వస్తువులు, సేవలు మాత్రమే. మద్యం, పొగాకు, చెల్లుబాటు అయ్యే ప్రిస్క్రిప్షన్ లేని మందులు, నకిలీ వస్తువులు, గడువు ముగిసిన స్టాక్, లేదా భారత చట్టం ప్రకారం నిషేధించిన వేటినీ అమ్మకూడదు. ఏ లిస్టింగ్‌నైనా ముందస్తు సమాచారం లేకుండా Kwiko తొలగించవచ్చు.',
      },
    },
    {
      title: { en: 'Prices, weights and stock', te: 'ధరలు, బరువులు, స్టాక్' },
      text: {
        en: 'You set your own prices and they must be the same as, or lower than, what you charge a walk-in customer for the same item. Stated weights and quantities must be honest. Keep availability up to date — marking something in stock that you do not have is the single fastest way to lose a customer, and repeated occurrences can suspend your shop.',
        te: 'ధరలను మీరే నిర్ణయిస్తారు, అవి షాప్‌కు నేరుగా వచ్చే కస్టమర్‌కు అదే వస్తువుకు మీరు తీసుకునే ధరతో సమానంగా లేదా తక్కువగా ఉండాలి. చెప్పిన బరువులు, పరిమాణాలు నిజాయితీగా ఉండాలి. లభ్యతను ఎప్పటికప్పుడు అప్‌డేట్ చేయండి — లేని వస్తువును ఉన్నట్టు చూపడం కస్టమర్‌ను కోల్పోవడానికి అత్యంత వేగవంతమైన మార్గం, పదే పదే జరిగితే షాప్ నిలిపివేయబడవచ్చు.',
      },
    },
    {
      title: { en: 'Accepting and preparing orders', te: 'ఆర్డర్లు స్వీకరించడం, సిద్ధం చేయడం' },
      text: {
        en: 'Accept or decline a new order promptly during your listed opening hours. Once you accept, prepare it within the time your shop advertises. If you cannot fulfil an order, cancel it immediately with a reason rather than leaving the customer waiting. Pack goods so they arrive intact; hot food, raw meat and fish must be packed separately and securely.',
        te: 'మీరు ప్రకటించిన పని వేళల్లో కొత్త ఆర్డర్‌ను వెంటనే స్వీకరించండి లేదా తిరస్కరించండి. స్వీకరించిన తర్వాత, మీ షాప్ ప్రకటించిన సమయంలోగా సిద్ధం చేయండి. ఆర్డర్ పూర్తి చేయలేకపోతే, కస్టమర్‌ను ఎదురుచూసేలా వదలకుండా కారణంతో వెంటనే రద్దు చేయండి. వస్తువులు చెక్కుచెదరకుండా చేరేలా ప్యాక్ చేయండి; వేడి ఆహారం, పచ్చి మాంసం, చేపలు వేరుగా, భద్రంగా ప్యాక్ చేయాలి.',
      },
    },
    {
      title: { en: 'Commission and payouts', te: 'కమిషన్ మరియు చెల్లింపులు' },
      text: {
        en: 'Kwiko charges a commission on the goods total of each delivered order, at the rate shown in your shop settings. The rate in effect when an order is placed is the rate applied to it, even if the rate changes later. Commission is never charged on the delivery fee or on a customer tip. Orders are cash on delivery: you or the delivery partner collect the cash, and commission is settled between us on the agreed cycle.',
        te: 'డెలివరీ అయిన ప్రతి ఆర్డర్ వస్తువుల మొత్తంపై Kwiko కమిషన్ తీసుకుంటుంది, మీ షాప్ సెట్టింగ్‌లలో చూపిన రేటు ప్రకారం. ఆర్డర్ చేసిన సమయంలో అమలులో ఉన్న రేటే ఆ ఆర్డర్‌కు వర్తిస్తుంది, తర్వాత రేటు మారినా. డెలివరీ ఛార్జి లేదా కస్టమర్ టిప్ మీద కమిషన్ ఎప్పుడూ ఉండదు. ఆర్డర్లు నగదు చెల్లింపు: మీరు లేదా డెలివరీ పార్టనర్ నగదు తీసుకుంటారు, కమిషన్ మనం అంగీకరించిన వ్యవధిలో సెటిల్ అవుతుంది.',
      },
    },
    {
      title: { en: 'Customer information', te: 'కస్టమర్ సమాచారం' },
      text: {
        en: 'For each order you can see the customer\'s name, phone number and delivery address. That information is given to you so you can fulfil that one order and nothing else. Do not save it, share it, sell it, or use it to contact the customer for your own offers. Misusing customer data will end your account and may be an offence.',
        te: 'ప్రతి ఆర్డర్‌కు కస్టమర్ పేరు, ఫోన్ నంబర్, డెలివరీ చిరునామా మీకు కనిపిస్తాయి. ఆ ఒక్క ఆర్డర్ పూర్తి చేయడానికి మాత్రమే ఆ సమాచారం ఇవ్వబడింది. దాన్ని సేవ్ చేయవద్దు, పంచవద్దు, అమ్మవద్దు, మీ సొంత ఆఫర్ల కోసం కస్టమర్‌ను సంప్రదించడానికి ఉపయోగించవద్దు. కస్టమర్ డేటా దుర్వినియోగం చేస్తే మీ ఖాతా రద్దవుతుంది, అది నేరం కూడా కావచ్చు.',
      },
    },
    {
      title: { en: 'Home services and time slots', te: 'హోమ్ సర్వీసులు మరియు సమయ స్లాట్లు' },
      text: {
        en: 'If you provide home services, set your jobs-per-slot honestly — it is the number of visits you can genuinely staff in one three-hour window. A booking you accept is an appointment somebody has arranged their day around. Arrive within the slot, and if you truly cannot, tell the customer as early as you can.',
        te: 'మీరు హోమ్ సర్వీసులు అందిస్తే, ఒక స్లాట్‌కు జాబ్‌ల సంఖ్యను నిజాయితీగా పెట్టండి — మూడు గంటల విండోలో మీరు నిజంగా చేయగల సందర్శనల సంఖ్య అది. మీరు స్వీకరించిన బుకింగ్ అంటే ఎవరో తమ రోజును దాని చుట్టూ ఏర్పాటు చేసుకున్నారని అర్థం. స్లాట్ లోపల చేరుకోండి, నిజంగా సాధ్యం కాకపోతే వీలైనంత ముందుగా కస్టమర్‌కు చెప్పండి.',
      },
    },
    {
      title: { en: 'Ratings and complaints', te: 'రేటింగ్‌లు మరియు ఫిర్యాదులు' },
      text: {
        en: 'Customers rate their orders and those ratings are public. Do not ask customers to change or remove a rating, and do not attempt to post ratings for your own shop. Repeated serious complaints — wrong weights, spoiled goods, hygiene — will be investigated and can suspend your shop.',
        te: 'కస్టమర్లు తమ ఆర్డర్లకు రేటింగ్ ఇస్తారు, ఆ రేటింగ్‌లు అందరికీ కనిపిస్తాయి. రేటింగ్ మార్చమని లేదా తీసివేయమని కస్టమర్లను అడగవద్దు, మీ సొంత షాప్‌కు మీరే రేటింగ్ పెట్టడానికి ప్రయత్నించవద్దు. తప్పు బరువులు, చెడిపోయిన వస్తువులు, పరిశుభ్రత వంటి తీవ్రమైన ఫిర్యాదులు పదే పదే వస్తే విచారణ జరిపి షాప్ నిలిపివేయబడుతుంది.',
      },
    },
    {
      title: { en: 'Your account', te: 'మీ ఖాతా' },
      text: {
        en: 'Your shop is tied to your verified phone number. Keep that number with you — anybody who can receive its OTP can open your shop. Tell us before you change the number or hand the shop to somebody else. Kwiko may suspend a shop for licence problems, repeated complaints, fraud, or anything that puts customers at risk.',
        te: 'మీ షాప్ మీ ధృవీకరించిన ఫోన్ నంబర్‌తో ముడిపడి ఉంటుంది. ఆ నంబర్‌ను మీ వద్దే ఉంచుకోండి — దాని OTP అందుకోగలిగిన ఎవరైనా మీ షాప్ తెరవగలరు. నంబర్ మార్చే ముందు లేదా షాప్‌ను వేరొకరికి అప్పగించే ముందు మాకు చెప్పండి. లైసెన్స్ సమస్యలు, పదే పదే ఫిర్యాదులు, మోసం, లేదా కస్టమర్లకు ప్రమాదం కలిగించే దేని వల్లనైనా Kwiko షాప్‌ను నిలిపివేయవచ్చు.',
      },
    },
    {
      title: { en: 'Responsibility', te: 'బాధ్యత' },
      text: {
        en: 'You remain the seller of what you sell. Kwiko carries the order and arranges delivery; we are not liable for the quality, safety or legality of your goods. If a customer is harmed by something you sold, that is your responsibility as the seller under law.',
        te: 'మీరు అమ్మే వాటికి విక్రేత మీరే. Kwiko ఆర్డర్‌ను చేరవేసి డెలివరీ ఏర్పాటు చేస్తుంది; మీ వస్తువుల నాణ్యత, భద్రత, చట్టబద్ధతకు మేము బాధ్యులం కాదు. మీరు అమ్మిన దాని వల్ల కస్టమర్‌కు హాని జరిగితే, చట్టం ప్రకారం విక్రేతగా అది మీ బాధ్యత.',
      },
    },
  ],
};

// ---------------------------------------------------------------------------
// Delivery partner
// ---------------------------------------------------------------------------

const DELIVERY: TermsDoc = {
  intro: {
    en: 'These are the terms for delivering with Kwiko. They cover your documents, your safety, the cash you carry and how you are paid.',
    te: 'Kwiko తో డెలివరీ చేయడానికి ఇవి నిబంధనలు. మీ పత్రాలు, మీ భద్రత, మీరు తీసుకువెళ్ళే నగదు, మీకు చెల్లింపు ఎలా జరుగుతుందో ఇవి వివరిస్తాయి.',
  },
  highlights: [
    {
      en: 'While you are on a delivery, the app shares your live location with that customer.',
      te: 'మీరు డెలివరీలో ఉన్నప్పుడు, యాప్ మీ ప్రత్యక్ష లొకేషన్‌ను ఆ కస్టమర్‌తో పంచుతుంది.',
    },
    {
      en: 'You work for yourself. Choose when to go online and which jobs to take.',
      te: 'మీరు మీ కోసమే పని చేస్తారు. ఎప్పుడు ఆన్‌లైన్‌లో ఉండాలో, ఏ జాబ్‌లు తీసుకోవాలో మీరే నిర్ణయించుకోండి.',
    },
    {
      en: 'Cash you collect belongs to the shop until you hand it over. It is not your money.',
      te: 'మీరు వసూలు చేసిన నగదు అప్పగించే వరకు షాప్‌దే. అది మీ డబ్బు కాదు.',
    },
    {
      en: 'Tips are yours in full. Kwiko takes nothing from a tip.',
      te: 'టిప్‌లు పూర్తిగా మీవే. టిప్ నుండి Kwiko ఏమీ తీసుకోదు.',
    },
  ],
  clauses: [
    {
      title: { en: 'Who can deliver', te: 'ఎవరు డెలివరీ చేయవచ్చు' },
      text: {
        en: 'You must be at least 18 years old and legally allowed to work in India. If you deliver on a motorcycle, scooter or auto, you must hold a valid driving licence, valid vehicle registration and valid insurance for that vehicle, and you must produce them on request. Delivering without them is not allowed and is your own legal risk.',
        te: 'మీకు కనీసం 18 సంవత్సరాలు ఉండాలి, భారతదేశంలో పని చేయడానికి చట్టపరమైన అనుమతి ఉండాలి. మోటార్ సైకిల్, స్కూటర్ లేదా ఆటోపై డెలివరీ చేస్తే, ఆ వాహనానికి చెల్లుబాటు అయ్యే డ్రైవింగ్ లైసెన్స్, రిజిస్ట్రేషన్, ఇన్సూరెన్స్ ఉండాలి, అడిగినప్పుడు చూపించాలి. అవి లేకుండా డెలివరీ చేయడం అనుమతించబడదు, అది మీ సొంత చట్టపరమైన బాధ్యత.',
      },
    },
    {
      title: { en: 'You are independent', te: 'మీరు స్వతంత్రులు' },
      text: {
        en: 'You are an independent delivery partner, not an employee of Kwiko. There is no fixed salary, no guaranteed number of jobs, and no obligation on you to be online at any particular time. You use your own vehicle and pay your own fuel and maintenance.',
        te: 'మీరు స్వతంత్ర డెలివరీ పార్టనర్, Kwiko ఉద్యోగి కాదు. స్థిర జీతం లేదు, జాబ్‌ల సంఖ్యకు హామీ లేదు, ఏ సమయంలోనైనా ఆన్‌లైన్‌లో ఉండాల్సిన బాధ్యత మీపై లేదు. మీ సొంత వాహనం వాడతారు, ఇంధనం, మెయింటెనెన్స్ ఖర్చులు మీరే భరిస్తారు.',
      },
    },
    {
      title: { en: 'Going online and taking jobs', te: 'ఆన్‌లైన్‌లోకి రావడం, జాబ్‌లు తీసుకోవడం' },
      text: {
        en: 'You see available jobs only while you are online. Taking a job is your choice, but once you accept it you are expected to complete it. Repeatedly accepting jobs and abandoning them leaves a customer waiting and a shop\'s food going cold, and will suspend your account.',
        te: 'మీరు ఆన్‌లైన్‌లో ఉన్నప్పుడే అందుబాటులో ఉన్న జాబ్‌లు కనిపిస్తాయి. జాబ్ తీసుకోవడం మీ ఇష్టం, కానీ స్వీకరించిన తర్వాత దాన్ని పూర్తి చేయాలి. పదే పదే జాబ్‌లు తీసుకుని వదిలేస్తే కస్టమర్ ఎదురుచూస్తారు, షాప్ ఆహారం చల్లారిపోతుంది, మీ ఖాతా నిలిపివేయబడుతుంది.',
      },
    },
    {
      title: { en: 'Your location', te: 'మీ లొకేషన్' },
      text: {
        en: 'While you are carrying an order, the app shares your position with that customer and that shop so they can see the delivery approaching. It stops as soon as the order is delivered or cancelled. Your location is not shared with anybody else, is not shared when you are offline, and is not kept as a history of where you have been.',
        te: 'మీరు ఆర్డర్ తీసుకువెళ్తున్నప్పుడు, డెలివరీ వస్తున్నట్టు చూసేందుకు యాప్ మీ స్థానాన్ని ఆ కస్టమర్, ఆ షాప్‌తో పంచుతుంది. ఆర్డర్ డెలివరీ అయిన లేదా రద్దయిన వెంటనే అది ఆగిపోతుంది. మీ లొకేషన్ ఇతరులెవరితోనూ పంచబడదు, మీరు ఆఫ్‌లైన్‌లో ఉన్నప్పుడు పంచబడదు, మీరు ఎక్కడెక్కడ వెళ్ళారన్న చరిత్రగా నిల్వ చేయబడదు.',
      },
    },
    {
      title: { en: 'The cash you collect', te: 'మీరు వసూలు చేసే నగదు' },
      text: {
        en: 'Orders are cash on delivery. Collect exactly the amount the app shows, including any tip. The order amount belongs to the shop until you hand it over, and you must remit it on the agreed cycle. Any shortfall is recovered from your payouts. Not remitting collected cash is theft and will be treated as such.',
        te: 'ఆర్డర్లు నగదు చెల్లింపు. టిప్‌తో సహా యాప్ చూపిన మొత్తాన్ని ఖచ్చితంగా వసూలు చేయండి. ఆర్డర్ మొత్తం అప్పగించే వరకు షాప్‌దే, అంగీకరించిన వ్యవధిలో దాన్ని అప్పగించాలి. తక్కువ వస్తే మీ చెల్లింపుల నుండి వసూలు చేయబడుతుంది. వసూలు చేసిన నగదు అప్పగించకపోవడం దొంగతనం, అలాగే పరిగణించబడుతుంది.',
      },
    },
    {
      title: { en: 'What you are paid', te: 'మీకు ఎంత చెల్లిస్తారు' },
      text: {
        en: 'You earn a delivery payout for each completed delivery, fixed at the moment you accept the job so a later change to the fee schedule never reduces what you have already earned. Tips are yours in full and Kwiko takes no share of them. Payouts are settled on the agreed cycle.',
        te: 'పూర్తి చేసిన ప్రతి డెలివరీకి మీకు చెల్లింపు ఉంటుంది, జాబ్ స్వీకరించిన క్షణంలోనే అది నిర్ణయమవుతుంది — తర్వాత ఛార్జీలు మారినా మీరు అప్పటికే సంపాదించినది తగ్గదు. టిప్‌లు పూర్తిగా మీవే, వాటిలో Kwiko వాటా తీసుకోదు. చెల్లింపులు అంగీకరించిన వ్యవధిలో జరుగుతాయి.',
      },
    },
    {
      title: { en: 'The order in your hands', te: 'మీ చేతిలోని ఆర్డర్' },
      text: {
        en: 'Do not open, unpack, taste, use or tamper with anything you are carrying. Keep food upright and hot food separate from cold. If a package is damaged before you take it, tell the shop rather than carrying it. Hand the order to the customer or somebody they nominate at the address.',
        te: 'మీరు తీసుకువెళ్తున్న దేనినీ తెరవవద్దు, విప్పవద్దు, రుచి చూడవద్దు, వాడవద్దు, మార్చవద్దు. ఆహారాన్ని నిటారుగా ఉంచండి, వేడి ఆహారాన్ని చల్లని వాటి నుండి వేరుగా ఉంచండి. మీరు తీసుకునే ముందే ప్యాకేజీ పాడైతే, తీసుకువెళ్ళకుండా షాప్‌కు చెప్పండి. ఆర్డర్‌ను కస్టమర్‌కు లేదా ఆ చిరునామాలో వారు చెప్పిన వ్యక్తికి అందించండి.',
      },
    },
    {
      title: { en: 'Safety on the road', te: 'రోడ్డు మీద భద్రత' },
      text: {
        en: 'Follow every traffic law. Wear a helmet. Never ride after drinking alcohol or taking anything that affects your driving, and never use the app while riding — stop the vehicle first. No delivery is worth an accident; if the weather or the road is dangerous, go offline. You are responsible for your own safety and for any traffic offence or accident involving your vehicle.',
        te: 'ప్రతి ట్రాఫిక్ నియమాన్ని పాటించండి. హెల్మెట్ ధరించండి. మద్యం సేవించి లేదా డ్రైవింగ్‌ను ప్రభావితం చేసే దేనినైనా తీసుకుని ఎప్పుడూ నడపవద్దు, నడుపుతూ యాప్ వాడవద్దు — ముందు వాహనం ఆపండి. ఏ డెలివరీ కూడా ప్రమాదం కంటే విలువైనది కాదు; వాతావరణం లేదా రోడ్డు ప్రమాదకరంగా ఉంటే ఆఫ్‌లైన్‌లోకి వెళ్ళండి. మీ భద్రతకు, మీ వాహనానికి సంబంధించిన ఏ ట్రాఫిక్ నేరానికి లేదా ప్రమాదానికి మీరే బాధ్యులు.',
      },
    },
    {
      title: { en: 'How you behave', te: 'మీ ప్రవర్తన' },
      text: {
        en: 'Be courteous to customers and shop staff. Do not enter a customer\'s home unless you are invited, do not ask for extra money beyond what the app shows, and do not contact a customer after the delivery is finished for any reason. Harassment of any kind will end your account immediately and be reported.',
        te: 'కస్టమర్లతో, షాప్ సిబ్బందితో మర్యాదగా ఉండండి. పిలవకపోతే కస్టమర్ ఇంట్లోకి వెళ్ళవద్దు, యాప్ చూపిన దానికంటే ఎక్కువ డబ్బు అడగవద్దు, డెలివరీ పూర్తయిన తర్వాత ఏ కారణంతోనూ కస్టమర్‌ను సంప్రదించవద్దు. ఏ రకమైన వేధింపులైనా మీ ఖాతాను వెంటనే రద్దు చేస్తాయి, ఫిర్యాదు చేయబడుతుంది.',
      },
    },
    {
      title: { en: 'Customer information', te: 'కస్టమర్ సమాచారం' },
      text: {
        en: 'You see a customer\'s name, phone and address only while their order is with you, and the app stops showing them once the delivery is done. Do not save, photograph, share or reuse those details. Calling or messaging a customer for anything other than that live delivery is not allowed.',
        te: 'కస్టమర్ ఆర్డర్ మీ వద్ద ఉన్నంత వరకే వారి పేరు, ఫోన్, చిరునామా కనిపిస్తాయి, డెలివరీ పూర్తయ్యాక యాప్ వాటిని చూపించడం ఆపేస్తుంది. ఆ వివరాలను సేవ్ చేయవద్దు, ఫోటో తీయవద్దు, పంచవద్దు, తిరిగి వాడవద్దు. ఆ ప్రత్యక్ష డెలివరీ తప్ప మరే కారణంతోనూ కస్టమర్‌కు కాల్ లేదా మెసేజ్ చేయడం అనుమతించబడదు.',
      },
    },
    {
      title: { en: 'Your account', te: 'మీ ఖాతా' },
      text: {
        en: 'Your partner account is tied to your verified phone number and is personal to you. Do not let anybody else deliver using it. Kwiko may suspend an account for missing documents, repeated abandoned jobs, unremitted cash, complaints of misconduct, or unsafe riding.',
        te: 'మీ పార్టనర్ ఖాతా మీ ధృవీకరించిన ఫోన్ నంబర్‌తో ముడిపడి ఉంటుంది, అది మీ వ్యక్తిగతం. దాన్ని వాడి ఇతరులను డెలివరీ చేయనివ్వవద్దు. పత్రాలు లేకపోవడం, పదే పదే జాబ్‌లు వదిలేయడం, నగదు అప్పగించకపోవడం, దుష్ప్రవర్తన ఫిర్యాదులు, లేదా ప్రమాదకరమైన డ్రైవింగ్ కారణంగా Kwiko ఖాతాను నిలిపివేయవచ్చు.',
      },
    },
  ],
};

export const TERMS: Record<Exclude<Role, 'none'>, TermsDoc> = {
  customer: CUSTOMER,
  merchant: MERCHANT,
  delivery: DELIVERY,
};

/** The document for a role, falling back to the customer set — which is the
 *  right fallback, because everybody signing in is at minimum a customer. */
export const termsFor = (role: Role): TermsDoc =>
  role === 'merchant' || role === 'delivery' ? TERMS[role] : TERMS.customer;
