import React, { createContext, useContext, useState } from 'react';

export type Language = 'te' | 'en';

// Every user-facing string in the app lives here in both languages.
// Add a key, then call t('thatKey') in the component — this keeps
// translations in one reviewable file instead of scattered inline
// ternaries across a dozen screens.
const translations = {
  // ---------- Shared ----------
  appName: { te: 'Kwiko', en: 'Kwiko' },
  tagline: { te: 'కొవ్వూరు డెలివరీ', en: 'Kovvur Delivery' },
  retry: { te: 'మళ్ళీ ప్రయత్నించండి', en: 'Try again' },
  cancel: { te: 'రద్దు', en: 'Cancel' },
  confirm: { te: 'నిర్ధారించండి', en: 'Confirm' },
  loading: { te: 'లోడ్ అవుతోంది…', en: 'Loading…' },
  soon: { te: 'త్వరలో', en: 'soon' },
  open: { te: 'తెరిచి ఉంది', en: 'Open' },
  closed: { te: 'మూసివేసారు', en: 'Closed' },

  // ---------- Order status ----------
  statusPlaced: { te: 'ఆర్డర్ చేయబడింది', en: 'Order placed' },
  statusConfirmed: { te: 'నిర్ధారించబడింది', en: 'Confirmed' },
  statusPreparing: { te: 'సిద్ధం అవుతోంది', en: 'Preparing' },
  statusReady: { te: 'పికప్‌కు సిద్ధం', en: 'Ready for pickup' },
  statusPickedUp: { te: 'బయలుదేరింది', en: 'On the way' },
  statusDelivered: { te: 'డెలివరీ అయింది', en: 'Delivered' },
  statusCancelled: { te: 'రద్దు చేయబడింది', en: 'Cancelled' },
  // For a status this build of the app does not have a stage for. Vague on
  // purpose — better than confidently naming the wrong stage.
  statusInProgress: { te: 'ఆర్డర్ నడుస్తోంది', en: 'Order in progress' },

  // ---------- Role select (dev entry) ----------
  devPreview: { te: 'డెవ్ ప్రివ్యూ', en: 'Dev Preview' },
  customerApp: { te: 'కస్టమర్ యాప్', en: 'Customer app' },
  customerAppSub: { te: 'షాపింగ్ చేసి ఆర్డర్ ట్రాక్ చేయండి', en: 'Shop and track your orders' },
  merchantMode: { te: 'షాప్ మోడ్', en: 'Merchant mode' },
  merchantModeSub: { te: 'వచ్చిన ఆర్డర్లు నిర్వహించండి', en: 'Manage incoming orders' },
  testShopIdLabel: { te: 'షాప్ ID (టెస్టింగ్)', en: 'Shop ID (testing)' },
  testShopIdHint: {
    te: 'ఈ షాప్ యొక్క ఆర్డర్లు చూడటానికి Supabase నుండి shops.id అతికించండి',
    en: "Paste a shop's id from Supabase to view its orders",
  },
  openMerchantMode: { te: 'షాప్ ఆర్డర్లు తెరవండి', en: 'Open shop orders' },

  // ---------- Login ----------
  loginNote: { te: 'మీ ఫోన్‌కు 6 అంకెల కోడ్ పంపుతాం', en: "We'll send a 6-digit code to your phone" },
  phonePlaceholder: { te: '10 అంకెల మొబైల్ నంబర్', en: '10-digit mobile number' },
  otpPlaceholder: { te: '6 అంకెల OTP', en: '6-digit OTP' },
  sendOtp: { te: 'OTP పంపండి', en: 'Send OTP' },
  verifyContinue: { te: 'నిర్ధారించి కొనసాగండి', en: 'Verify & continue' },
  pleaseWait: { te: 'దయచేసి వేచి ఉండండి…', en: 'Please wait…' },
  changeNumber: { te: 'నంబర్ మార్చండి', en: 'Change number' },
  skipLogin: { te: 'లాగిన్ దాటవేయండి (టెస్టింగ్)', en: 'Skip login (testing)' },
  otpSendFailed: { te: 'OTP పంపడం సాధ్యం కాలేదు', en: "Couldn't send OTP" },
  otpWrong: { te: 'OTP సరిపోలలేదు', en: 'That OTP did not match' },
  smsNotSetUp: {
    te: 'SMS సేవ ఇంకా అనుసంధానించలేదు. ప్రస్తుతానికి కింద ఉన్న టెస్టింగ్ లింక్ వాడండి.',
    en: 'SMS delivery is not connected yet. Use the testing link below for now.',
  },

  // ---------- Home ----------
  brandEyebrow: { te: 'కొవ్వూరులో KWIKO', en: 'KWIKO IN KOVVUR' },
  deliveryTime: { te: '~20 నిమిషాల్లో డెలివరీ', en: 'Delivery in ~20 min' },
  locationLabel: { te: 'ఇల్లు · కొవ్వూరు', en: 'Home · Kovvur' },
  searchPlaceholder: { te: 'పిండి, పాలు, కూరగాయలు వెతకండి', en: 'Search "atta, milk, vegetables"' },
  tabGroceries: { te: 'కిరాణా', en: 'Groceries' },
  tabFood: { te: 'ఆహారం', en: 'Food' },
  tabMedicine: { te: 'మందులు', en: 'Medicine' },
  promoEyebrow: { te: 'కొవ్వూరులో ఇప్పుడు అందుబాటులో', en: 'NOW LIVE IN KOVVUR' },
  promoTitle: { te: 'మీ మొదటి ఆర్డర్‌పై ₹20 డెలివరీ మాత్రమే', en: 'Flat ₹20 delivery on your first order' },
  promoSub: { te: 'మీకిష్టమైన స్థానిక షాపుల నుండి తాజాగా', en: 'Fresh from your favourite local shops' },
  shopByCategory: { te: 'వర్గాల వారీగా షాపింగ్', en: 'Shop by category' },
  shopsNearYou: { te: 'మీ దగ్గరి షాపులు', en: 'Shops near you' },
  seeAll: { te: 'అన్నీ చూడండి', en: 'See all' },
  noShops: { te: 'ఇంకా షాపులు చేరలేదు', en: 'No shops onboarded yet' },
  noShopsSub: { te: 'కొవ్వూరులో మొదటి షాపులు త్వరలో వస్తాయి', en: 'The first Kovvur shops are coming soon' },
  callToOrder: { te: 'ఫోన్ చేసి ఆర్డర్ చేయండి', en: 'Call to order' },

  // ---------- Sub-categories ----------
  catVeg: { te: 'కూరగాయలు & పండ్లు', en: 'Vegetables & Fruits' },
  catStaples: { te: 'పిండి, బియ్యం & పప్పు', en: 'Atta, Rice & Dal' },
  catOil: { te: 'నూనె, నెయ్యి & మసాలా', en: 'Oil, Ghee & Masala' },
  catDairy: { te: 'పాలు, బ్రెడ్ & గుడ్లు', en: 'Dairy, Bread & Eggs' },
  catSnacks: { te: 'స్నాక్స్ & పానీయాలు', en: 'Snacks & Drinks' },
  catMedicine: { te: 'మందులు', en: 'Medicine' },
  catHomeCare: { te: 'ఇల్లు & వ్యక్తిగతం', en: 'Home & Personal' },
  catAllShops: { te: 'అన్ని షాపులు', en: 'All Shops' },

  // ---------- Meat & Fish vertical ----------
  tabMeat: { te: 'మాంసం & చేపలు', en: 'Meat & Fish' },
  catChicken: { te: 'చికెన్', en: 'Chicken' },
  catMutton: { te: 'మటన్', en: 'Mutton' },
  catFish: { te: 'చేపలు', en: 'Fish' },
  catPrawns: { te: 'రొయ్యలు', en: 'Prawns' },
  catCrab: { te: 'పీతలు', en: 'Crab' },
  catEggs: { te: 'గుడ్లు', en: 'Eggs' },
  catDryFish: { te: 'ఎండు చేపలు', en: 'Dry Fish' },
  catAllMeatShops: { te: 'అన్ని మాంసం షాపులు', en: 'All Meat Shops' },
  titleMeatShops: { te: 'మాంసం & చేపల షాపులు', en: 'Meat & Fish shops' },
  noMeatShops: { te: 'ఇంకా మాంసం షాపులు లేవు', en: 'No meat shops yet' },
  noMeatShopsSub: { te: 'కొవ్వూరులో త్వరలో చేరుతాయి', en: 'They will join in Kovvur soon' },
  bannerCutTitle: { te: 'ఆర్డర్ తర్వాతే కట్', en: 'Cut after you order' },
  bannerCutSub: { te: 'ముందే ప్యాక్ చేసినది కాదు', en: 'Never pre-packed' },
  bannerCatchTitle: { te: 'ఈరోజు తాజా క్యాచ్', en: "Today's fresh catch" },
  bannerCatchSub: { te: 'గోదావరి & సముద్రం నుండి', en: 'From the river and the sea' },

  // ---------- Food vertical ----------
  catBiryani: { te: 'బిర్యానీ', en: 'Biryani' },
  catTiffins: { te: 'టిఫిన్లు', en: 'Tiffins' },
  catCurries: { te: 'కూరలు & మీల్స్', en: 'Curries & Meals' },
  catFastFood: { te: 'ఫాస్ట్ ఫుడ్', en: 'Fast Food' },
  catSweets: { te: 'స్వీట్లు', en: 'Sweets' },
  catBakery: { te: 'బేకరీ', en: 'Bakery' },
  catDrinks: { te: 'పానీయాలు', en: 'Drinks' },
  catAllKitchens: { te: 'అన్ని హోటళ్ళు', en: 'All Kitchens' },
  titleKitchens: { te: 'హోటళ్ళు & టిఫిన్ సెంటర్లు', en: 'Kitchens & Tiffin centres' },
  noKitchens: { te: 'ఇంకా హోటళ్ళు లేవు', en: 'No kitchens yet' },
  noKitchensSub: { te: 'కొవ్వూరులో త్వరలో చేరుతాయి', en: 'They will join in Kovvur soon' },
  bannerHotTitle: { te: 'వేడి వేడిగా', en: 'Hot from the kitchen' },
  bannerHotSub: { te: 'బిర్యానీ మధ్యాహ్నం నుండి', en: 'Biryani from noon' },
  bannerTiffinTitle: { te: 'ఉదయం 6 నుండి టిఫిన్లు', en: 'Tiffins from 6am' },
  bannerTiffinSub: { te: 'ఇడ్లీ, దోస, పెసరట్టు', en: 'Idli, dosa, pesarattu' },

  // ---------- Category browse ----------
  filterAll: { te: 'అన్నీ', en: 'All' },
  filterVeg: { te: 'వెజ్', en: 'Veg' },
  filterNonVeg: { te: 'నాన్-వెజ్', en: 'Non-veg' },
  filterOffers: { te: 'ఆఫర్లు', en: 'On offer' },
  sortRecommended: { te: 'సిఫార్సు', en: 'Recommended' },
  sortPriceLow: { te: 'ధర ↑', en: 'Price ↑' },
  sortPriceHigh: { te: 'ధర ↓', en: 'Price ↓' },
  searchInCategory: { te: 'ఈ విభాగంలో వెతకండి', en: 'Search in this category' },
  categoryEmpty: { te: 'ఇక్కడ ఇంకా ఏమీ లేవు', en: 'Nothing here yet' },
  categoryEmptySub: {
    te: 'ఈ విభాగంలో షాపులు త్వరలో వస్తువులు చేరుస్తాయి',
    en: 'Shops will stock this category soon',
  },
  fromWord: { te: 'నుండి', en: 'from' },
  ratingNew: { te: 'కొత్తది', en: 'New' },
  minsShort: { te: 'నిమి', en: 'min' },
  greetingNight: { te: 'శుభ రాత్రి', en: 'Good night' },
  orderAgain: { te: 'మళ్ళీ ఆర్డర్ చేయండి', en: 'Order again' },
  orderAgainSub: { te: 'మీరు ఇంతకు ముందు తీసుకున్నవి', en: 'Things you have bought before' },
  shopClosedNow: { te: 'ఇప్పుడు మూసి ఉంది', en: 'Closed right now' },
  loadFailed: { te: 'లోడ్ చేయలేకపోయాం', en: "Couldn't load" },
  loadFailedSub: {
    te: 'ఇంటర్నెట్ కనెక్షన్ చూసి మళ్ళీ ప్రయత్నించండి',
    en: 'Check your connection and try again',
  },
  mShopTypeChangeTitle: { te: 'షాప్ రకం మార్చాలా?', en: 'Change shop type?' },
  mShopTypeChangeSub: {
    te: 'మీ వస్తువుల విభాగాలు పాత రకానికి చెందినవి — వాటిని మళ్ళీ ఎంచుకోవాలి',
    en: 'Your products keep their current categories, which belong to the old type. You will need to re-file them.',
  },
  mShopTypeLegacySub: {
    te: 'మీ ప్రస్తుత రకం ఈ యాప్‌లో లేదు. మార్చిన తర్వాత తిరిగి దానికి మార్చలేరు.',
    en: 'Your current type is not offered in the app any more. Once you change it you cannot switch back to it.',
  },
  mProductMissing: { te: 'ఈ వస్తువు కనిపించలేదు', en: "This product no longer exists" },
  mBackToCatalogue: { te: 'జాబితాకు తిరిగి వెళ్ళండి', en: 'Back to catalogue' },
  mProductMissingSub: {
    te: 'ఇది తీసివేయబడి ఉండవచ్చు. జాబితాకు తిరిగి వెళ్ళండి.',
    en: 'It may have been deleted. Go back to your catalogue.',
  },
  mShopLoadFailed: { te: 'షాప్ వివరాలు రాలేదు', en: "Couldn't load this shop" },
  mShopLoadFailedSub: {
    te: 'విభాగాలు చూపడానికి షాప్ వివరాలు అవసరం',
    en: 'The shop details decide which categories this form can offer',
  },
  mShopTypeGrocery: { te: 'కిరాణా షాప్', en: 'Grocery store' },
  mShopTypeMeat: { te: 'మాంసం & చేపల షాప్', en: 'Meat & fish shop' },
  mShopTypeFood: { te: 'హోటల్ / టిఫిన్ సెంటర్', en: 'Kitchen / tiffin centre' },

  // ---------- Merchant: catalogue fields ----------
  mCategory: { te: 'విభాగం', en: 'Category' },
  mCategoryHint: {
    te: 'కస్టమర్లు విభాగాల ద్వారా వెతుకుతారు — సరైనది ఎంచుకోండి',
    en: 'Customers browse by category, so pick the one this belongs in',
  },
  mUncategorised: { te: 'విభాగం లేదు', en: 'No category' },
  mFoodType: { te: 'వెజ్ / నాన్-వెజ్', en: 'Veg / Non-veg' },
  mFoodTypeHint: {
    te: 'ఆహారం & మాంసం జాబితాలలో ఈ గుర్తు కనిపిస్తుంది',
    en: 'This mark shows on every food and meat listing',
  },
  mShopType: { te: 'షాప్ రకం', en: 'Shop type' },
  mShopTypeHint: {
    te: 'ఇది కస్టమర్ యాప్‌లో మీ షాప్ ఎక్కడ కనిపిస్తుందో నిర్ణయిస్తుంది',
    en: 'This decides where your shop appears in the customer app',
  },
  mDeliveryTime: { te: 'డెలివరీ సమయం (నిమిషాలు)', en: 'Delivery time (minutes)' },
  mDeliveryTimeHint: {
    te: 'కస్టమర్లకు చూపే అంచనా సమయం',
    en: 'The estimate customers see on your shop',
  },
  mDeliveryTimeInvalid: {
    te: '5 నుండి 120 నిమిషాల మధ్య ఇవ్వండి',
    en: 'Enter a value between 5 and 120 minutes',
  },

  // ---------- Bottom nav ----------
  navHome: { te: 'హోమ్', en: 'Home' },
  navCategories: { te: 'వర్గాలు', en: 'Categories' },
  navOrders: { te: 'ఆర్డర్లు', en: 'Orders' },
  navAccount: { te: 'ఖాతా', en: 'Account' },

  // ---------- Shop list ----------
  titleShops: { te: 'షాపులు', en: 'Shops' },
  searchShops: { te: 'షాప్ పేరు వెతకండి', en: 'Search shop name' },
  noShopsFound: { te: 'ఏ షాప్ కనిపించలేదు', en: 'No shops found' },
  noShopsFoundSub: { te: 'వేరే పేరుతో వెతికి చూడండి', en: 'Try a different search' },
  noShopsOpen: { te: 'ఇప్పుడు ఏదీ తెరిచి లేదు', en: 'Nothing open right now' },
  noShopsOpenSub: {
    te: '"అన్నీ" నొక్కి మూసిన షాపులు కూడా చూడండి',
    en: 'Tap "All" to see the shops that are closed too',
  },

  // ---------- Shop catalogue ----------
  add: { te: 'చేర్చు', en: 'ADD' },
  viewCart: { te: 'కార్ట్ చూడండి', en: 'View cart' },
  itemsWord: { te: 'వస్తువులు', en: 'items' },
  itemWord: { te: 'వస్తువు', en: 'item' },
  noProducts: { te: 'ఈ షాప్‌లో వస్తువులు లేవు', en: 'No items in this shop yet' },
  noProductsSub: { te: 'షాప్ యజమాని త్వరలో చేరుస్తారు', en: 'The shop owner will add them soon' },
  searchInShop: { te: 'ఈ షాప్‌లో వెతకండి', en: 'Search in this shop' },

  // ---------- Checkout ----------
  titleCheckout: { te: 'చెక్అవుట్', en: 'Checkout' },
  orderSummary: { te: 'ఆర్డర్ వివరాలు', en: 'Order summary' },
  billDetails: { te: 'బిల్లు వివరాలు', en: 'Bill details' },
  itemsTotal: { te: 'వస్తువుల మొత్తం', en: 'Items total' },
  deliveryFee: { te: 'డెలివరీ ఛార్జి', en: 'Delivery fee' },
  toPay: { te: 'చెల్లించాల్సినది', en: 'To pay' },
  paymentMethod: { te: 'చెల్లింపు విధానం', en: 'Payment method' },
  cod: { te: 'డెలివరీ సమయంలో నగదు', en: 'Cash on delivery' },
  codNote: { te: 'వస్తువులు అందిన తర్వాత చెల్లించండి', en: 'Pay the rider when your order arrives' },
  deliveryAddress: { te: 'డెలివరీ చిరునామా', en: 'Delivery address' },
  addressPlaceholder: { te: 'ఇంటి నంబర్, వీధి, ప్రాంతం', en: 'House no., street, area' },
  landmarkPlaceholder: { te: 'గుర్తు (ఉదా: గుడి పక్కన)', en: 'Landmark (e.g. near temple)' },
  saveAddress: { te: 'చిరునామా సేవ్ చేయండి', en: 'Save address' },
  editAddress: { te: 'మార్చండి', en: 'Edit' },
  addressRequired: { te: 'దయచేసి డెలివరీ చిరునామా ఇవ్వండి', en: 'Please enter a delivery address' },
  placeOrder: { te: 'ఆర్డర్ చేయండి', en: 'Place order' },
  placingOrder: { te: 'ఆర్డర్ చేస్తున్నాం…', en: 'Placing order…' },
  emptyCart: { te: 'మీ కార్ట్ ఖాళీగా ఉంది', en: 'Your cart is empty' },
  emptyCartSub: { te: 'ఏదైనా షాప్ నుండి వస్తువులు చేర్చండి', en: 'Add items from any shop to get started' },
  browseShops: { te: 'షాపులు చూడండి', en: 'Browse shops' },
  orderFailed: { te: 'ఆర్డర్ చేయడం సాధ్యం కాలేదు', en: "Couldn't place order" },
  loginRequired: { te: 'ఆర్డర్ చేయడానికి లాగిన్ అవ్వాలి', en: 'You need to log in to place an order' },
  loginRequiredSub: {
    te: 'SMS సేవ అనుసంధానించిన తర్వాత ఇది పని చేస్తుంది.',
    en: 'This works once SMS login is connected.',
  },

  // ---------- Order tracking ----------
  titleTracking: { te: 'ఆర్డర్ ట్రాకింగ్', en: 'Track order' },
  orderNumber: { te: 'ఆర్డర్ నం.', en: 'Order' },
  orderTotal: { te: 'మొత్తం', en: 'Order total' },
  stagePlaced: { te: 'ఆర్డర్ నిర్ధారించబడింది', en: 'Order confirmed' },
  stagePlacedSub: { te: 'మీ ఆర్డర్ షాప్‌కు చేరింది', en: 'The shop has received your order' },
  stagePreparing: { te: 'షాప్ సిద్ధం చేస్తోంది', en: 'Shop is preparing' },
  stagePreparingSub: { te: 'మీ వస్తువులు ప్యాక్ అవుతున్నాయి', en: 'Your items are being packed' },
  stageReady: { te: 'పికప్‌కు సిద్ధం', en: 'Ready for pickup' },
  stageReadySub: { te: 'డెలివరీ కోసం ఎదురుచూస్తోంది', en: 'Waiting for the delivery partner' },
  stagePickedUp: { te: 'డెలివరీ బయలుదేరింది', en: 'On the way' },
  stagePickedUpSub: { te: 'త్వరలో మీ ఇంటికి చేరుతుంది', en: 'Arriving at your address shortly' },
  stageDelivered: { te: 'డెలివరీ పూర్తయింది', en: 'Delivered' },
  stageDeliveredSub: { te: 'ఆర్డర్ చేసినందుకు ధన్యవాదాలు', en: 'Thank you for ordering' },
  cancelledNote: { te: 'ఈ ఆర్డర్ రద్దు చేయబడింది', en: 'This order was cancelled' },
  backToHome: { te: 'హోమ్‌కు వెళ్ళండి', en: 'Back to home' },
  liveUpdates: { te: 'ప్రత్యక్ష అప్‌డేట్లు', en: 'Live updates' },

  // ---------- Order history ----------
  titleOrders: { te: 'నా ఆర్డర్లు', en: 'My orders' },
  noOrders: { te: 'ఇంకా ఆర్డర్లు లేవు', en: 'No orders yet' },
  noOrdersSub: { te: 'మీ మొదటి ఆర్డర్ ఇక్కడ కనిపిస్తుంది', en: 'Your first order will show up here' },

  // ---------- Merchant ----------
  titleIncoming: { te: 'వచ్చిన ఆర్డర్లు', en: 'Incoming orders' },
  noActiveOrders: { te: 'ప్రస్తుతం ఆర్డర్లు లేవు', en: 'No active orders right now' },
  noActiveOrdersSub: { te: 'కొత్త ఆర్డర్ వస్తే వెంటనే ఇక్కడ కనిపిస్తుంది', en: 'New orders appear here instantly' },
  acceptOrder: { te: 'ఆర్డర్ స్వీకరించండి', en: 'Accept order' },
  startPreparing: { te: 'సిద్ధం చేయడం మొదలుపెట్టండి', en: 'Start preparing' },
  markReady: { te: 'పికప్‌కు సిద్ధం', en: 'Mark ready for pickup' },
  rejectOrder: { te: 'తిరస్కరించండి (స్టాక్ లేదు)', en: 'Reject (out of stock)' },
  justNow: { te: 'ఇప్పుడే', en: 'just now' },
  minutesAgo: { te: 'నిమి క్రితం', en: 'min ago' },
  hoursAgo: { te: 'గం క్రితం', en: 'h ago' },

  // ---------- Merchant: shell & tabs ----------
  mTabDashboard: { te: 'డాష్‌బోర్డ్', en: 'Dashboard' },
  mTabOrders: { te: 'ఆర్డర్లు', en: 'Orders' },
  mTabCatalogue: { te: 'ఉత్పత్తులు', en: 'Catalogue' },
  mTabEarnings: { te: 'సంపాదన', en: 'Earnings' },
  mShopNotFound: { te: 'షాప్ కనబడలేదు', en: 'Shop not found' },
  mShopNotFoundSub: {
    te: 'ఈ ID తో షాప్ లేదు. RoleSelect లో సరైన shop ID ఇవ్వండి.',
    en: 'No shop matches this ID. Go back and enter a valid shop ID.',
  },

  // ---------- Merchant: dashboard ----------
  mGreeting: { te: 'మీ షాప్', en: 'Your shop' },
  mShopOpen: { te: 'షాప్ తెరిచి ఉంది', en: 'Shop is open' },
  mShopClosed: { te: 'షాప్ మూసి ఉంది', en: 'Shop is closed' },
  mShopOpenSub: { te: 'కస్టమర్లు ఇప్పుడు ఆర్డర్ చేయగలరు', en: 'Customers can order right now' },
  mShopClosedSub: { te: 'మీ షాప్ కస్టమర్లకు కనిపిస్తుంది కానీ ఆర్డర్ రాదు', en: 'Customers can see you but cannot order' },
  mTodayOrders: { te: 'నేటి ఆర్డర్లు', en: "Today's orders" },
  mTodaySales: { te: 'నేటి అమ్మకాలు', en: "Today's sales" },
  mTodayEarnings: { te: 'నేటి సంపాదన', en: "Today's earnings" },
  mNeedsAction: { te: 'మీ చర్య అవసరం', en: 'Needs your action' },
  mNeedsActionSub: { te: 'ఈ ఆర్డర్లను స్వీకరించండి లేదా తిరస్కరించండి', en: 'Accept or reject these orders' },
  mAllCaughtUp: { te: 'అంతా పూర్తయింది', en: 'All caught up' },
  mAllCaughtUpSub: { te: 'కొత్త ఆర్డర్ల కోసం ఎదురు చూస్తున్నాం', en: 'Waiting for new orders' },
  mQuickActions: { te: 'త్వరిత చర్యలు', en: 'Quick actions' },
  mViewOrders: { te: 'ఆర్డర్లు చూడండి', en: 'View orders' },
  mEditCatalogue: { te: 'ఉత్పత్తులు మార్చండి', en: 'Edit catalogue' },
  mViewEarnings: { te: 'సంపాదన చూడండి', en: 'View earnings' },
  mAddProduct: { te: 'కొత్త ఉత్పత్తి', en: 'Add product' },
  mOutOfStockAlert: { te: 'స్టాక్ అయిపోయిన వస్తువులు', en: 'Items marked out of stock' },
  mOutOfStockAlertSub: { te: 'ఇవి కస్టమర్లకు కనిపించవు — స్టాక్ వస్తే తిరిగి ఆన్ చేయండి', en: "These are hidden from customers — switch them back on when restocked" },
  mFixNow: { te: 'సరిచేయండి', en: 'Fix now' },

  // ---------- Merchant: orders ----------
  mOrdersTitle: { te: 'ఆర్డర్లు', en: 'Orders' },
  mFilterNew: { te: 'కొత్తవి', en: 'New' },
  mFilterActive: { te: 'నడుస్తున్నవి', en: 'Active' },
  mFilterDone: { te: 'పూర్తయినవి', en: 'Completed' },
  mNoNewOrders: { te: 'కొత్త ఆర్డర్లు లేవు', en: 'No new orders' },
  mNoNewOrdersSub: { te: 'ఆర్డర్ వచ్చిన వెంటనే ఇక్కడ కనిపిస్తుంది', en: 'A new order shows up here the moment it is placed' },
  mNoActiveSub: { te: 'స్వీకరించిన ఆర్డర్లు ఇక్కడ కనిపిస్తాయి', en: 'Orders you have accepted appear here' },
  mNoDone: { te: 'పూర్తయిన ఆర్డర్లు లేవు', en: 'No completed orders yet' },
  mNoDoneSub: { te: 'డెలివరీ అయిన, రద్దైన ఆర్డర్లు ఇక్కడ ఉంటాయి', en: 'Delivered and cancelled orders are kept here' },
  mMarkPickedUp: { te: 'రైడర్ తీసుకెళ్లారు', en: 'Rider picked up' },
  mMarkDelivered: { te: 'డెలివరీ అయింది', en: 'Mark delivered' },
  mRejectConfirm: { te: 'ఈ ఆర్డర్ రద్దు చేయాలా?', en: 'Reject this order?' },
  mRejectConfirmSub: { te: 'కస్టమర్‌కు వెంటనే తెలుస్తుంది. దీన్ని వెనక్కి తీసుకోలేరు.', en: 'The customer is told immediately. This cannot be undone.' },
  mViewDetails: { te: 'వివరాలు', en: 'Details' },

  // ---------- Merchant: order detail ----------
  mOrderDetail: { te: 'ఆర్డర్ వివరాలు', en: 'Order details' },
  mCustomer: { te: 'కస్టమర్', en: 'Customer' },
  mNoName: { te: 'పేరు ఇవ్వలేదు', en: 'No name given' },
  mCall: { te: 'కాల్', en: 'Call' },
  mDeliverTo: { te: 'డెలివరీ చిరునామా', en: 'Delivery address' },
  mItems: { te: 'వస్తువులు', en: 'Items' },
  mYourPayout: { te: 'మీకు వచ్చేది', en: 'Your payout' },
  mGoodsTotal: { te: 'వస్తువుల విలువ', en: 'Goods total' },
  mCommission: { te: 'Kwiko కమిషన్', en: 'Kwiko commission' },
  mDeliveryFeeNote: { te: 'డెలివరీ ఫీజు (రైడర్‌కు)', en: 'Delivery fee (to rider)' },
  mCustomerPays: { te: 'కస్టమర్ చెల్లించేది', en: 'Customer pays' },
  mPayoutNote: {
    te: 'COD: డబ్బు మీరే తీసుకుంటారు. కమిషన్ వారానికి ఒకసారి సెటిల్ అవుతుంది.',
    en: 'COD: you collect the cash. Commission is settled weekly.',
  },

  // ---------- Merchant: catalogue ----------
  mCatalogueTitle: { te: 'నా ఉత్పత్తులు', en: 'My catalogue' },
  mProductCount: { te: 'ఉత్పత్తులు', en: 'products' },
  mSearchProducts: { te: 'ఉత్పత్తి వెతకండి', en: 'Search your products' },
  mFilterAll: { te: 'అన్నీ', en: 'All' },
  mFilterInStock: { te: 'స్టాక్ ఉంది', en: 'In stock' },
  mFilterOutOfStock: { te: 'స్టాక్ లేదు', en: 'Out of stock' },
  mFilterOnOffer: { te: 'ఆఫర్‌లో', en: 'On offer' },
  mInStock: { te: 'స్టాక్ ఉంది', en: 'In stock' },
  mOutOfStock: { te: 'స్టాక్ లేదు', en: 'Out of stock' },
  mEmptyCatalogue: { te: 'ఇంకా ఉత్పత్తులు లేవు', en: 'No products yet' },
  mEmptyCatalogueSub: { te: 'మీ మొదటి ఉత్పత్తిని చేర్చండి — కస్టమర్లు వెంటనే చూడగలరు', en: 'Add your first product — customers see it straight away' },
  mNoMatch: { te: 'ఏదీ దొరకలేదు', en: 'Nothing matches' },
  mNoMatchSub: { te: 'వేరే పేరు లేదా ఫిల్టర్ ప్రయత్నించండి', en: 'Try a different name or filter' },
  mOff: { te: 'తగ్గింపు', en: 'OFF' },

  // ---------- Merchant: product editor ----------
  mNewProduct: { te: 'కొత్త ఉత్పత్తి', en: 'New product' },
  mEditProduct: { te: 'ఉత్పత్తి మార్చండి', en: 'Edit product' },
  mProductName: { te: 'ఉత్పత్తి పేరు', en: 'Product name' },
  mProductNameHint: { te: 'ఉదా: తూర్ పప్పు', en: 'e.g. Toor Dal' },
  mProductDesc: { te: 'వివరణ (ఐచ్ఛికం)', en: 'Description (optional)' },
  mProductDescHint: { te: 'ఉదా: 1 కేజీ ప్యాక్', en: 'e.g. 1 kg pack' },
  mSellingPrice: { te: 'అమ్మే ధర', en: 'Selling price' },
  mMrpLabel: { te: 'పాత ధర (ఆఫర్ కోసం)', en: 'Was price (for offers)' },
  mMrpHint: {
    te: 'పాత ధర ఇస్తే కస్టమర్‌కు కొట్టివేసిన ధర, తగ్గింపు శాతం కనిపిస్తుంది. ఆఫర్ వద్దంటే ఖాళీగా వదిలేయండి.',
    en: 'Fill this to show a struck-through price and a discount badge. Leave empty for no offer.',
  },
  mUnit: { te: 'యూనిట్', en: 'Unit' },
  mAvailability: { te: 'లభ్యత', en: 'Availability' },
  mAvailabilitySub: { te: 'ఆఫ్ చేస్తే కస్టమర్లకు కనిపించదు', en: 'Switched off, customers cannot see this item' },
  mPreview: { te: 'కస్టమర్‌కు ఇలా కనిపిస్తుంది', en: 'How customers see it' },
  mSaveProduct: { te: 'సేవ్ చేయండి', en: 'Save product' },
  mDeleteProduct: { te: 'ఉత్పత్తిని తొలగించండి', en: 'Delete product' },
  mDeleteConfirm: { te: 'ఈ ఉత్పత్తిని తొలగించాలా?', en: 'Delete this product?' },
  mDeleteConfirmSub: {
    te: 'కేవలం కొంతకాలం అమ్మకపోతే, తొలగించే బదులు "స్టాక్ లేదు" చేయండి.',
    en: 'If you are only out of it for now, switch it out of stock instead of deleting.',
  },
  mDelete: { te: 'తొలగించు', en: 'Delete' },
  mNameRequired: { te: 'ఉత్పత్తి పేరు ఇవ్వండి', en: 'Enter a product name' },
  mPriceRequired: { te: 'సరైన ధర ఇవ్వండి', en: 'Enter a valid price' },
  mMrpTooLow: { te: 'పాత ధర అమ్మే ధర కంటే ఎక్కువ ఉండాలి', en: 'The was price must be higher than the selling price' },
  mSaveFailed: { te: 'సేవ్ కాలేదు', en: 'Could not save' },
  mSaved: { te: 'సేవ్ అయింది', en: 'Saved' },
  mDeleteBlocked: { te: 'తొలగించలేము', en: 'Cannot delete this product' },
  mDeleteBlockedSub: {
    te: 'ఇది పాత ఆర్డర్లలో ఉంది. ఆర్డర్ చరిత్ర సరిగ్గా ఉండటానికి దీన్ని "స్టాక్ లేదు" చేయండి.',
    en: 'It appears in past orders. Switch it out of stock instead so your order history stays correct.',
  },

  // ---------- Merchant: earnings ----------
  mEarningsTitle: { te: 'సంపాదన', en: 'Earnings' },
  mNetEarnings: { te: 'నికర సంపాదన', en: 'Net earnings' },
  mPeriodToday: { te: 'ఈ రోజు', en: 'Today' },
  mPeriodWeek: { te: '7 రోజులు', en: '7 days' },
  mPeriodMonth: { te: '30 రోజులు', en: '30 days' },
  mPeriodAll: { te: 'మొత్తం', en: 'All time' },
  mDelivered: { te: 'డెలివరీ అయినవి', en: 'Delivered' },
  mAvgOrder: { te: 'సగటు ఆర్డర్', en: 'Avg order' },
  mBreakdown: { te: 'లెక్క', en: 'Breakdown' },
  mGrossSales: { te: 'మొత్తం అమ్మకాలు', en: 'Gross sales' },
  mNetToYou: { te: 'మీకు మిగిలేది', en: 'Net to you' },
  mOrderWise: { te: 'ఆర్డర్ల వారీగా', en: 'Order by order' },
  mNoEarnings: { te: 'ఈ కాలంలో సంపాదన లేదు', en: 'No earnings in this period' },
  mNoEarningsSub: { te: 'డెలివరీ పూర్తయిన ఆర్డర్లు మాత్రమే ఇక్కడ లెక్కిస్తాం', en: 'Only delivered orders are counted here' },
  mPendingNote: {
    te: 'నడుస్తున్న ఆర్డర్లు డెలివరీ అయ్యాక ఇక్కడ కలుస్తాయి.',
    en: 'Orders still in progress are added here once delivered.',
  },

  // ---------- Shared actions ----------
  save: { te: 'సేవ్ చేయండి', en: 'Save' },
  edit: { te: 'మార్చండి', en: 'Edit' },
  remove: { te: 'తీసివేయండి', en: 'Remove' },
  done: { te: 'పూర్తయింది', en: 'Done' },
  optional: { te: 'ఐచ్ఛికం', en: 'optional' },

  // ---------- Bottom navigation ----------
  navSearch: { te: 'వెతకండి', en: 'Search' },
  navCart: { te: 'బండి', en: 'Cart' },

  // ---------- Account ----------
  accountEyebrow: { te: 'మీ ఖాతా', en: 'Your account' },
  accountGuest: { te: 'లాగిన్ కాలేదు', en: 'Not signed in' },
  accountGuestSub: {
    te: 'ఆర్డర్లు, చిరునామాలు సేవ్ చేయడానికి లాగిన్ అవ్వండి',
    en: 'Sign in to save your orders and addresses',
  },
  accountSignIn: { te: 'లాగిన్ అవ్వండి', en: 'Sign in' },
  statOrders: { te: 'ఆర్డర్లు', en: 'Orders' },
  statActive: { te: 'నడుస్తున్నవి', en: 'Active' },
  statSpent: { te: 'ఖర్చు', en: 'Spent' },
  sectionAccount: { te: 'ఖాతా', en: 'Account' },
  sectionPreferences: { te: 'ప్రాధాన్యతలు', en: 'Preferences' },
  sectionSupport: { te: 'సహాయం', en: 'Support' },
  menuProfile: { te: 'నా వివరాలు', en: 'My profile' },
  menuAddresses: { te: 'నా చిరునామాలు', en: 'My addresses' },
  menuOrders: { te: 'నా ఆర్డర్లు', en: 'My orders' },
  menuLanguage: { te: 'భాష', en: 'Language' },
  menuHelp: { te: 'సహాయం కావాలి', en: 'Help & support' },
  menuAbout: { te: 'Kwiko గురించి', en: 'About Kwiko' },
  menuLogout: { te: 'లాగ్ అవుట్', en: 'Log out' },
  logoutConfirm: { te: 'లాగ్ అవుట్ అవ్వాలా?', en: 'Log out?' },
  logoutConfirmSub: {
    te: 'మీ బండిలోని వస్తువులు తీసివేయబడతాయి.',
    en: 'Anything in your cart will be cleared.',
  },
  helpCallUs: { te: 'మాకు కాల్ చేయండి', en: 'Call us' },
  aboutLine: {
    te: 'కొవ్వూరులో స్థానిక షాపుల నుండి డెలివరీ.',
    en: 'Delivery from local shops in Kovvur.',
  },
  versionLabel: { te: 'వెర్షన్', en: 'Version' },

  // ---------- Profile ----------
  profileEyebrow: { te: 'నా వివరాలు', en: 'My profile' },
  yourName: { te: 'మీ పేరు', en: 'Your name' },
  yourNameHint: {
    te: 'డెలివరీ చేసేవారు మిమ్మల్ని పిలవడానికి ఉపయోగపడుతుంది',
    en: 'Helps the delivery person greet you by name',
  },
  phoneLabel: { te: 'ఫోన్ నంబర్', en: 'Phone number' },
  phoneLockedHint: {
    te: 'ఇది మీ ఖాతా నంబర్ — దీన్ని మార్చలేరు',
    en: 'This is your account number and cannot be changed here',
  },
  profileSaved: { te: 'వివరాలు సేవ్ అయ్యాయి', en: 'Profile saved' },
  profileSaveFailed: { te: 'వివరాలు సేవ్ కాలేదు', en: 'Could not save your profile' },
  nameRequired: { te: 'పేరు రాయండి', en: 'Please enter your name' },

  // ---------- Addresses ----------
  addressesEyebrow: { te: 'నా చిరునామాలు', en: 'My addresses' },
  addAddress: { te: 'కొత్త చిరునామా', en: 'Add address' },
  newAddress: { te: 'కొత్త చిరునామా', en: 'New address' },
  addressLabelField: { te: 'పేరు పెట్టండి', en: 'Label' },
  addressLabelHint: { te: 'ఇల్లు, ఆఫీసు లాంటివి', en: 'Home, Work, and so on' },
  addressLineField: { te: 'పూర్తి చిరునామా', en: 'Full address' },
  landmarkField: { te: 'గుర్తు (ల్యాండ్‌మార్క్)', en: 'Landmark' },
  makeDefault: { te: 'డిఫాల్ట్‌గా పెట్టండి', en: 'Use as default' },
  defaultBadge: { te: 'డిఫాల్ట్', en: 'Default' },
  addressSaved: { te: 'చిరునామా సేవ్ అయింది', en: 'Address saved' },
  addressCheckFailed: {
    te: 'మీ ఇతర చిరునామాలు చూడలేకపోయాం. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.',
    en: "Couldn't check your other addresses. Check your connection and try again.",
  },
  // Covers both overrides — the only address, and a lookup that failed while
  // this row held the flag — so it says what happened without claiming a
  // reason that may not apply.
  addressStaysDefault: {
    te: 'సేవ్ అయింది — ప్రస్తుతానికి ఇదే మీ డిఫాల్ట్ చిరునామాగా ఉంటుంది',
    en: 'Saved — this stays your default address for now',
  },
  addressSaveFailed: { te: 'చిరునామా సేవ్ కాలేదు', en: 'Could not save the address' },
  deleteAddressTitle: { te: 'చిరునామా తొలగించాలా?', en: 'Delete this address?' },
  deleteAddressSub: {
    te: 'పాత ఆర్డర్లలో ఇది అలాగే ఉంటుంది.',
    en: 'Past orders will still show it.',
  },
  addressDeleted: { te: 'చిరునామా తొలగించబడింది', en: 'Address deleted' },
  addressDeleteFailed: { te: 'తొలగించలేకపోయాం', en: 'Could not delete the address' },
  addressNoDefault: {
    te: 'తొలగించాం, కానీ డిఫాల్ట్ చిరునామా లేదు — ఒకటి ఎంచుకోండి',
    en: 'Deleted, but you now have no default address — please pick one',
  },
  noAddresses: { te: 'చిరునామాలు లేవు', en: 'No addresses yet' },
  noAddressesSub: {
    te: 'ఒకసారి చేర్చితే, ప్రతి ఆర్డర్‌కు మళ్ళీ టైప్ చేయనవసరం లేదు',
    en: 'Add one now and you will not have to type it at every order',
  },
  labelHome: { te: 'ఇల్లు', en: 'Home' },
  labelWork: { te: 'ఆఫీసు', en: 'Work' },
  labelOther: { te: 'ఇతరం', en: 'Other' },

  // ---------- Search ----------
  searchEyebrow: { te: 'వెతకండి', en: 'Search' },
  searchAllPlaceholder: { te: 'వస్తువులు, షాపులు వెతకండి…', en: 'Search products and shops…' },
  searchEmpty: { te: 'ఏం కావాలి?', en: 'What are you looking for?' },
  searchEmptySub: {
    te: 'వస్తువు పేరు లేదా షాపు పేరు టైప్ చేయండి',
    en: 'Type a product name or a shop name',
  },
  searchNone: { te: 'ఏమీ దొరకలేదు', en: 'Nothing found' },
  searchNoneSub: {
    te: 'వేరే పదంతో ప్రయత్నించండి',
    en: 'Try a different word',
  },
  resProducts: { te: 'వస్తువులు', en: 'Products' },
  resShops: { te: 'షాపులు', en: 'Shops' },

  // ---------- Cart ----------
  cartEyebrow: { te: 'మీ బండి', en: 'Your cart' },
  cartFromShop: { te: 'ఈ షాపు నుండి', en: 'From' },
  clearCart: { te: 'బండి ఖాళీ చేయండి', en: 'Clear cart' },
  clearCartSub: {
    te: 'బండిలోని అన్ని వస్తువులు తీసివేయబడతాయి.',
    en: 'Everything in your cart will be removed.',
  },
  cartCleared: { te: 'బండి ఖాళీ అయింది', en: 'Cart cleared' },
  itemRemoved: { te: 'తీసివేశాం', en: 'Removed' },

  // ---------- Rating a delivered order ----------
  rateEyebrow: { te: 'రేటింగ్', en: 'Rate your order' },
  rateQuestion: { te: 'ఈ ఆర్డర్ ఎలా ఉంది?', en: 'How was this order?' },
  rateComment: { te: 'ఏమైనా చెప్పాలనుకుంటున్నారా?', en: 'Anything you want to add?' },
  rateCommentHint: {
    te: 'షాపు యజమానికి ఇది కనిపిస్తుంది',
    en: 'The shop owner will see this',
  },
  rateSubmit: { te: 'రేటింగ్ ఇవ్వండి', en: 'Submit rating' },
  rateThanks: { te: 'ధన్యవాదాలు! మీ రేటింగ్ చేరింది', en: 'Thank you — your rating was saved' },
  rateFailed: { te: 'రేటింగ్ చేరలేదు', en: 'Could not save your rating' },
  rateRequired: { te: 'ముందు నక్షత్రాలు ఎంచుకోండి', en: 'Pick a star rating first' },
  rateAction: { te: 'రేటింగ్ ఇవ్వండి', en: 'Rate' },
  rated: { te: 'రేటింగ్ ఇచ్చారు', en: 'Rated' },
  rateTerrible: { te: 'చాలా చెడ్డది', en: 'Terrible' },
  ratePoor: { te: 'బాగోలేదు', en: 'Poor' },
  rateOk: { te: 'ఫర్వాలేదు', en: 'Okay' },
  rateGood: { te: 'బాగుంది', en: 'Good' },
  rateGreat: { te: 'చాలా బాగుంది', en: 'Excellent' },

  // ---------- Merchant: shop settings ----------
  mSettingsEyebrow: { te: 'షాపు సెట్టింగ్‌లు', en: 'Shop settings' },
  mSettings: { te: 'సెట్టింగ్‌లు', en: 'Settings' },
  mShopDetails: { te: 'షాపు వివరాలు', en: 'Shop details' },
  mShopNameField: { te: 'షాపు పేరు', en: 'Shop name' },
  mTaglineField: { te: 'చిన్న వివరణ', en: 'Tagline' },
  mTaglineHint: {
    te: 'కస్టమర్లకు షాపు కింద కనిపిస్తుంది',
    en: 'Shown under your shop name to customers',
  },
  mAddressField: { te: 'షాపు చిరునామా', en: 'Shop address' },
  mPhoneField: { te: 'యజమాని ఫోన్', en: 'Owner phone' },
  mPhoneHint: {
    te: 'ఇదే మీ లాగిన్ నంబర్ — ఇక్కడ మార్చలేరు',
    en: 'This is your login number and cannot be changed here',
  },
  mHours: { te: 'పని వేళలు', en: 'Business hours' },
  mOpensAt: { te: 'తెరిచే సమయం', en: 'Opens at' },
  mClosesAt: { te: 'మూసే సమయం', en: 'Closes at' },
  mHoursHint: {
    te: '24-గంటల పద్ధతిలో రాయండి, ఉదా. 07:00 మరియు 22:00',
    en: 'Use 24-hour time, for example 07:00 and 22:00',
  },
  mInvalidTime: { te: 'సమయం HH:MM లా ఉండాలి', en: 'Time must look like HH:MM' },
  mCategoryLabel: { te: 'విభాగం', en: 'Category' },
  mCommissionLabel: { te: 'Kwiko కమిషన్', en: 'Kwiko commission' },
  mCommissionHint: {
    te: 'ఇది Kwiko టీమ్ మాత్రమే మార్చగలదు',
    en: 'Only the Kwiko team can change this',
  },
  mShopIdLabel: { te: 'షాపు ID', en: 'Shop ID' },
  mShopSaved: { te: 'షాపు వివరాలు సేవ్ అయ్యాయి', en: 'Shop details saved' },
  mShopSaveFailed: { te: 'సేవ్ కాలేదు', en: 'Could not save your shop details' },
  mShopNameRequired: { te: 'షాపు పేరు రాయండి', en: 'Please enter a shop name' },
  mSwitchShop: { te: 'వేరే షాపుకు మారండి', en: 'Switch shop' },
  mSwitchShopSub: {
    te: 'టెస్టింగ్ కోసం రోల్ స్క్రీన్‌కు తిరిగి వెళ్తుంది',
    en: 'Goes back to the role screen (testing only)',
  },
  mShopStatus: { te: 'షాపు స్థితి', en: 'Shop status' },

  mProductImage: { te: 'ఫోటో లింక్', en: 'Photo link' },
  mProductImageHint: {
    te: 'వస్తువు ఫోటో URL అతికించండి. ఖాళీగా వదిలితే యాప్ దాని స్వంత డిజైన్ చూపిస్తుంది.',
    en: 'Paste a photo URL. Left blank, the app shows its own generated artwork.',
  },

  switchShopTitle: { te: 'బండి ఖాళీ చేయాలా?', en: 'Start a new cart?' },
  switchShopSub: {
    te: 'ఒక ఆర్డర్‌లో ఒకే షాపు వస్తువులు ఉండాలి. కొత్త షాపు నుండి చేర్చితే ఇప్పటి వస్తువులు తీసివేయబడతాయి.',
    en: 'An order can only come from one shop. Adding this will remove what is already in your cart.',
  },
  switchShopConfirm: { te: 'కొత్తగా మొదలుపెట్టు', en: 'Start new cart' },

  // ---------- Home sections ----------
  exploreCategories: { te: 'విభాగాలు', en: 'Shop by category' },
  bestOffers: { te: 'ఉత్తమ ఆఫర్లు', en: 'Best offers' },
  bestOffersSub: { te: 'ఈరోజు తగ్గిన ధరలు', en: 'Reduced prices today' },
  freshPicks: { te: 'తాజా వస్తువులు', en: 'Fresh picks' },
  freshPicksSub: { te: 'మీ దగ్గరి షాపుల నుండి', en: 'From shops near you' },
  popularNow: { te: 'ఇప్పుడు ట్రెండింగ్', en: 'Popular right now' },
  viewAll: { te: 'అన్నీ చూడండి', en: 'View all' },
  greetingMorning: { te: 'శుభోదయం', en: 'Good morning' },
  greetingAfternoon: { te: 'నమస్కారం', en: 'Good afternoon' },
  greetingEvening: { te: 'శుభ సాయంత్రం', en: 'Good evening' },
  deliverTo: { te: 'డెలివరీ ఇక్కడికి', en: 'Delivering to' },
  setLocation: { te: 'చిరునామా చేర్చండి', en: 'Add an address' },

  // ---------- Location ----------
  useMyLocation: { te: 'నా ప్రస్తుత లొకేషన్ వాడండి', en: 'Use my current location' },
  useMyLocationSub: {
    te: 'చిరునామా నింపి, డెలివరీ కోసం పిన్ పెడతాం',
    en: "We'll fill in the address and drop a pin for the rider",
  },
  useShopLocationSub: {
    te: 'షాపులో నిలబడి నొక్కండి — కస్టమర్లకు దూరం సరిగ్గా కనిపిస్తుంది',
    en: 'Tap this while standing in your shop so the pin lands on your door',
  },
  locationUse: { te: 'వాడండి', en: 'Use' },
  locationUpdate: { te: 'మార్చండి', en: 'Update' },
  locating: { te: 'మీ లొకేషన్ చూస్తున్నాం…', en: 'Finding you…' },
  locationPinned: { te: 'లొకేషన్ పిన్ అయింది', en: 'Location pinned' },
  locationPinnedSub: {
    te: 'డెలివరీ చేసేవారికి ఇది కనిపిస్తుంది',
    en: 'The delivery person will see this pin',
  },
  locationWithin: { te: 'కచ్చితత్వం', en: 'accurate to' },
  locationStale: { te: 'చివరిగా తెలిసిన చోటు', en: 'last known position' },
  locationCleared: { te: 'పిన్ తీసివేశాం', en: 'Pin removed' },
  locationRemove: { te: 'పిన్ తీసివేయండి', en: 'Remove pin' },
  locationReplaceTitle: { te: 'చిరునామా మార్చాలా?', en: 'Replace the address?' },
  locationReplaceSub: {
    te: 'మీరు రాసిన చిరునామా స్థానంలో లొకేషన్ నుండి వచ్చినది పెడతాం. ఇంటి నంబర్ మళ్ళీ చేర్చండి.',
    en: 'The address you typed will be replaced with the one from your location. Add your house number back afterwards.',
  },
  locationReplaceConfirm: { te: 'మార్చండి', en: 'Replace' },
  locationKeepTyped: { te: 'నేను రాసినదే ఉంచండి', en: 'Keep what I typed' },
  locErrDenied: {
    te: 'లొకేషన్ అనుమతి ఇవ్వలేదు. మళ్ళీ నొక్కి అనుమతించండి.',
    en: 'Location permission was refused. Tap again and choose Allow.',
  },
  locErrBlocked: {
    te: 'ఫోన్ సెట్టింగ్‌లలో Kwiko కు లొకేషన్ అనుమతి ఇవ్వండి.',
    en: 'Turn on location for Kwiko in your phone settings, then tap again.',
  },
  locErrDisabled: {
    te: 'ఫోన్‌లో లొకేషన్ ఆఫ్‌లో ఉంది. ఆన్ చేసి మళ్ళీ నొక్కండి.',
    en: 'Location is switched off on your phone. Turn it on and tap again.',
  },
  locErrTimeout: {
    te: 'సిగ్నల్ అందలేదు. బయటికి వచ్చి మళ్ళీ ప్రయత్నించండి.',
    en: 'No signal indoors. Step outside and try again.',
  },
  locErrGeneric: { te: 'లొకేషన్ తీసుకోలేకపోయాం', en: "Couldn't get your location" },
  addressPinned: { te: 'పిన్ ఉంది', en: 'Pinned' },
  addressFoundTitle: { te: 'మీ చిరునామా దొరికింది', en: 'Found your saved address' },
  addressFoundSub: {
    te: 'ఇంతకుముందు లోడ్ కాలేదు. ఇది సరిగ్గా ఉందో చూసి, మళ్ళీ "ఆర్డర్ చేయండి" నొక్కండి.',
    en: 'It could not be loaded a moment ago. Check it is right, then tap Place order again.',
  },
  mNavigate: { te: 'దారి చూపించు', en: 'Navigate' },
  mNoPin: { te: 'ఈ ఆర్డర్‌కు లొకేషన్ పిన్ లేదు', en: 'No location pin on this order' },
  mOrderGone: { te: 'ఈ ఆర్డర్ ఇక లేదు', en: 'This order no longer exists' },
  mOrderGoneSub: {
    te: 'ఇది తీసివేయబడి ఉండవచ్చు. ఆర్డర్ల జాబితాకు తిరిగి వెళ్ళండి.',
    en: 'It may have been removed. Go back to your orders list.',
  },
  mShopLocation: { te: 'షాపు లొకేషన్', en: 'Shop location' },
  mapsFailed: { te: 'మ్యాప్స్ తెరవలేకపోయాం', en: "Couldn't open Maps" },

  // ---------- Home banners ----------
  bannerFreeTitle: { te: '₹149 పైన ఫ్రీ డెలివరీ', en: 'Free delivery over ₹149' },
  bannerFreeSub: { te: 'కొవ్వూరు లోపల ఎక్కడైనా', en: 'Anywhere inside Kovvur' },
  bannerOfferTitle: { te: 'రోజువారీ ఆఫర్లు', en: 'Everyday offers' },
  bannerOfferSub: { te: 'తగ్గిన ధరల వస్తువులు చూడండి', en: 'See what has dropped in price' },
  bannerFreshTitle: { te: 'తాజా కూరగాయలు', en: 'Fresh vegetables' },
  bannerFreshSub: { te: 'ప్రతి రోజు ఉదయం తెచ్చినవి', en: 'Brought in every morning' },

  // ---------- Cart suggestions ----------
  addMoreTitle: { te: 'ఇవి కూడా కావాలా?', en: 'Anything else?' },
  // Reads as "…from <shop name>", so it has no full stop.
  addMoreSub: { te: 'ఇక్కడి నుండి —', en: 'More from' },
  addMoreSubPlain: { te: 'ఈ షాపులో ఇంకా', en: 'More from this shop' },

  // ---------- Tracking ----------
  etaArrivingIn: { te: 'ఇంకా', en: 'Arriving in' },
  minuteWord: { te: 'నిమిషం', en: 'minute' },
  minutesWord: { te: 'నిమిషాల్లో', en: 'minutes' },
  etaAnyMinute: { te: 'ఏ క్షణంలోనైనా వస్తుంది', en: 'Arriving any minute' },
  etaDelivered: { te: 'డెలివరీ పూర్తయింది', en: 'Delivered' },
  etaSoon: { te: 'త్వరలో వస్తుంది', en: 'Arriving soon' },
  liveWord: { te: 'లైవ్', en: 'LIVE' },

  theShop: { te: 'షాపు', en: 'Shop' },
  yourAddress: { te: 'మీ ఇల్లు', en: 'Your place' },
  shopIsAbout: { te: 'షాపు సుమారు', en: 'Shop is about' },
  awayWord: { te: 'దూరం', en: 'away' },
  routeNoPin: {
    te: 'ఈ ఆర్డర్‌కు లొకేషన్ పిన్ లేదు',
    en: 'No location pin on this order yet',
  },

  riderPending: {
    te: 'ఆర్డర్ ప్యాక్ అవగానే డెలివరీ పార్టనర్‌ను కేటాయిస్తాం.',
    en: "We'll assign a delivery partner as soon as your order is packed.",
  },
  riderOnWay: {
    te: 'మీ ఆర్డర్ బయలుదేరింది. డెలివరీ పార్టనర్ దారిలో ఉన్నారు.',
    en: 'Your order has left the shop. The delivery partner is on the way.',
  },

  tipTitle: { te: 'కొంచెం దయ చాలు', en: 'A little kindness goes far' },
  tipSub: {
    te: 'డెలివరీ పార్టనర్‌కు టిప్ ఇవ్వండి — పూర్తిగా వారికే',
    en: 'Add a tip for your delivery partner — they keep all of it',
  },
  tipCodNote: {
    te: 'డెలివరీ సమయంలో అదనంగా చెల్లించాల్సినది:',
    en: 'Pay this extra at the door:',
  },
  tipLabel: { te: 'టిప్', en: 'Tip' },
  tipAdded: { te: 'టిప్ చేర్చాం:', en: 'Tip added:' },
  tipRemoved: { te: 'టిప్ తీసివేశాం', en: 'Tip removed' },
  tipFailed: { te: 'టిప్ సేవ్ కాలేదు', en: "Couldn't save the tip" },

  noteTitle: { te: 'డెలివరీ సూచనలు', en: 'Add delivery instructions' },
  noteSub: {
    te: 'ఇల్లు తేలికగా దొరకడానికి సాయపడండి',
    en: 'Help the partner find you faster',
  },
  notePlaceholder: {
    te: 'ఉదా: గేటు దగ్గర కాల్ చేయండి, రెండో అంతస్తు',
    en: 'e.g. Call at the gate, second floor',
  },
  noteSaved: { te: 'సూచనలు సేవ్ అయ్యాయి', en: 'Instructions saved' },
  noteFailed: { te: 'సూచనలు సేవ్ కాలేదు', en: "Couldn't save the instructions" },

  deliveryDetails: { te: 'డెలివరీ వివరాలు', en: 'Your delivery details' },
  deliveringTo: { te: 'ఇక్కడికి డెలివరీ', en: 'Delivering to' },
  addressMissing: { te: 'చిరునామా అందుబాటులో లేదు', en: 'Address unavailable' },
  yourNumber: { te: 'మీ నంబర్', en: 'Your number' },
  numberMissing: { te: 'నంబర్ లేదు', en: 'Not available' },
  placedAt: { te: 'ఆర్డర్ చేసిన సమయం', en: 'Order placed' },

  needHelp: { te: 'సహాయం కావాలా?', en: 'Need help?' },
  needHelpSub: {
    te: 'ఈ ఆర్డర్ గురించి మాకు కాల్ చేయండి',
    en: 'Call us about anything on this order',
  },
  waTitle: { te: 'వాట్సాప్‌లో అప్‌డేట్స్', en: 'Get updates on WhatsApp' },
  waSub: {
    te: 'ఈ ఆర్డర్ నంబర్‌తో మాకు మెసేజ్ పంపండి',
    en: 'Message us with this order number',
  },
  waPrefill: { te: 'నా ఆర్డర్ ట్రాక్ చేయండి', en: 'Please track my order' },
  waFailed: { te: 'వాట్సాప్ తెరవలేకపోయాం', en: "Couldn't open WhatsApp" },

  viewOrderSummary: { te: 'పూర్తి వివరాలు చూడండి', en: 'View order summary' },
  hideOrderSummary: { te: 'వివరాలు దాచండి', en: 'Hide order summary' },

  popularKovvur: { te: 'కొవ్వూరులో ఇప్పుడు', en: 'Popular in Kovvur' },
  popularKovvurSub: { te: 'ఈ వారం ఎక్కువ మంది తీసుకున్నవి', en: 'What people are ordering this week' },

  watermarkLine1: { te: 'కొవ్వూరు సొంత', en: "Kovvur's own" },
  watermarkLine2: { te: 'డెలివరీ యాప్', en: 'delivery app' },

  // ---------- Merchant: calendar ----------
  mCalendarEyebrow: { te: 'నెలవారీ వ్యాపారం', en: 'THE TRADING MONTH' },
  mCalendarTitle: { te: 'అమ్మకాల క్యాలెండర్', en: 'Sales calendar' },
  mViewCalendar: { te: 'క్యాలెండర్', en: 'Sales calendar' },
  mViewCalendarSub: {
    te: 'ఏ రోజు బాగా అమ్ముడైందో చూడండి',
    en: 'See which days sold best',
  },
  wdSun: { te: 'ఆది', en: 'Sun' },
  wdMon: { te: 'సోమ', en: 'Mon' },
  wdTue: { te: 'మంగళ', en: 'Tue' },
  wdWed: { te: 'బుధ', en: 'Wed' },
  wdThu: { te: 'గురు', en: 'Thu' },
  wdFri: { te: 'శుక్ర', en: 'Fri' },
  wdSat: { te: 'శని', en: 'Sat' },
  monJan: { te: 'జనవరి', en: 'January' },
  monFeb: { te: 'ఫిబ్రవరి', en: 'February' },
  monMar: { te: 'మార్చి', en: 'March' },
  monApr: { te: 'ఏప్రిల్', en: 'April' },
  monMay: { te: 'మే', en: 'May' },
  monJun: { te: 'జూన్', en: 'June' },
  monJul: { te: 'జూలై', en: 'July' },
  monAug: { te: 'ఆగస్టు', en: 'August' },
  monSep: { te: 'సెప్టెంబర్', en: 'September' },
  monOct: { te: 'అక్టోబర్', en: 'October' },
  monNov: { te: 'నవంబర్', en: 'November' },
  monDec: { te: 'డిసెంబర్', en: 'December' },
  mOrderWord: { te: 'ఆర్డర్', en: 'order' },
  mOrdersWord: { te: 'ఆర్డర్లు', en: 'orders' },
  mCancelledWord: { te: 'రద్దు', en: 'cancelled' },
  mHeatLow: { te: 'తక్కువ', en: 'Quiet' },
  mHeatHigh: { te: 'ఎక్కువ', en: 'Busy' },
  mSalesLabel: { te: 'ఆ రోజు అమ్మకాలు', en: 'Sales that day' },
  mPayoutLabel: { te: 'మీకు అందేది', en: 'Your payout' },
  mNoOrdersDay: { te: 'ఈ రోజు ఆర్డర్లు లేవు', en: 'No orders on this day' },
  mNoMonthData: { te: 'ఈ నెల ఆర్డర్లు లేవు', en: 'No orders this month' },
  mNoMonthDataSub: {
    te: 'వేరే నెల చూడటానికి పైన ఉన్న బాణాలు వాడండి',
    en: 'Use the arrows above to look at another month',
  },

  // ---------- Merchant: calculator ----------
  mCalcEyebrow: { te: 'కౌంటర్ సాధనం', en: 'COUNTER TOOL' },
  mCalcTitle: { te: 'బిల్ కాలిక్యులేటర్', en: 'Bill calculator' },
  mOpenCalculator: { te: 'కాలిక్యులేటర్', en: 'Calculator' },
  mTapeTitle: { te: 'ఈ బిల్లు', en: 'This bill' },
  mTapeEmpty: {
    te: 'ధర టైప్ చేసి కింద + నొక్కండి. ఒకే వస్తువు ఎక్కువ ఉంటే × వాడండి.',
    en: 'Type a price and tap + below. Use × for more than one of the same thing.',
  },
  mClearAll: { te: 'అన్నీ తీసివేయి', en: 'Clear all' },
  mBillTotal: { te: 'మొత్తం బిల్లు', en: 'Bill total' },
  mYouGetLabel: { te: 'మీకు అందేది', en: 'You get' },
  mAddLine: { te: 'చేర్చు', en: 'Add' },
  mCalcNote: {
    te: 'ఇది అంచనా మాత్రమే. డెలివరీ ఫీజు వేరుగా ఉంటుంది, అది మీ డబ్బు కాదు.',
    en: 'An estimate. The delivery fee is separate and was never the shop’s money.',
  },

  // ---- Notifications (Kwiko 008) --------------------------------------
  notifTitle: { te: 'నోటిఫికేషన్లు', en: 'Notifications' },
  notifEmptyTitle: { te: 'ఇంకా నోటిఫికేషన్లు లేవు', en: 'No notifications yet' },
  notifEmptySub: {
    te: 'ఆర్డర్ అప్‌డేట్లు, ఆఫర్లు, ఇంకా మరిన్ని ఇక్కడ కనిపిస్తాయి.',
    en: 'Order updates, offers and more will show up here.',
  },
  minutesShort: { te: 'ని', en: 'm' },
  hoursShort: { te: 'గం', en: 'h' },
  daysShort: { te: 'రో', en: 'd' },

  sectionNotifications: { te: 'నోటిఫికేషన్లు', en: 'Notifications' },
  menuNotifications: { te: 'నోటిఫికేషన్లు', en: 'Notifications' },
  prefOrderUpdates: { te: 'ఆర్డర్ అప్‌డేట్లు', en: 'Order updates' },
  prefAlwaysOn: { te: 'ఎల్లప్పుడూ ఆన్', en: 'Always on' },
  prefCartReminders: { te: 'కార్ట్ రిమైండర్లు', en: 'Cart reminders' },
  prefPromotions: { te: 'ఆఫర్లు & తగ్గింపులు', en: 'Offers & discounts' },
  prefRestockAlerts: { te: 'స్టాక్ వచ్చినప్పుడు తెలియజేయి', en: 'Back-in-stock alerts' },

  notifyMe: { te: 'నాకు తెలియజేయి', en: 'Notify me' },
  notifyRequested: { te: 'మేము తెలియజేస్తాం', en: "We'll notify you" },
} as const;

export type TranslationKey = keyof typeof translations;

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Telugu by default — that's this app's primary audience, and it matches
  // the customers.preferred_language default of 'te' in the schema.
  const [language, setLanguage] = useState<Language>('te');

  const t = (key: TranslationKey) => translations[key][language];
  const toggleLanguage = () => setLanguage((l) => (l === 'te' ? 'en' : 'te'));

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
