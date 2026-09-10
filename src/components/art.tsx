import { ImageSourcePropType } from 'react-native';

// Generated gradient artwork. These exist because the catalogue has no
// photography yet: a shop that has not uploaded an image still needs to look
// deliberate rather than broken. Every one is a dark gradient with a single
// corner light and a bottom vignette, so white text laid over it stays
// readable without a second scrim.
//
// When a real `image_url` arrives, it is drawn ON TOP of these — so artwork is
// the floor, never the ceiling.

export const CATEGORY_ART = {
  veg: require('../../assets/art/cat-veg.png'),
  staples: require('../../assets/art/cat-staples.png'),
  oil: require('../../assets/art/cat-oil.png'),
  dairy: require('../../assets/art/cat-dairy.png'),
  snacks: require('../../assets/art/cat-snacks.png'),
  medicine: require('../../assets/art/cat-medicine.png'),
  homecare: require('../../assets/art/cat-homecare.png'),
  shops: require('../../assets/art/cat-shops.png'),

  // Meat & fish
  chicken: require('../../assets/art/cat-chicken.png'),
  mutton: require('../../assets/art/cat-mutton.png'),
  fish: require('../../assets/art/cat-fish.png'),
  prawns: require('../../assets/art/cat-prawns.png'),
  crab: require('../../assets/art/cat-crab.png'),
  eggs: require('../../assets/art/cat-eggs.png'),
  dryfish: require('../../assets/art/cat-dryfish.png'),
  meatshops: require('../../assets/art/cat-meatshops.png'),

  // Food
  biryani: require('../../assets/art/cat-biryani.png'),
  tiffins: require('../../assets/art/cat-tiffins.png'),
  curries: require('../../assets/art/cat-curries.png'),
  fastfood: require('../../assets/art/cat-fastfood.png'),
  sweets: require('../../assets/art/cat-sweets.png'),
  bakery: require('../../assets/art/cat-bakery.png'),
  drinks: require('../../assets/art/cat-drinks.png'),
  foodshops: require('../../assets/art/cat-foodshops.png'),
} as const;

export type CategoryArtKey = keyof typeof CATEGORY_ART;

export const BANNER_ART = {
  delivery: require('../../assets/art/banner-delivery.png'),
  offer: require('../../assets/art/banner-offer.png'),
  fresh: require('../../assets/art/banner-fresh.png'),
  meat: require('../../assets/art/banner-meat.png'),
  food: require('../../assets/art/banner-food.png'),
} as const;

export const HERO_ART: ImageSourcePropType = require('../../assets/art/hero.png');
export const SPLASH_ART: ImageSourcePropType = require('../../assets/art/splash-bg.png');

const PRODUCT_TILES: ImageSourcePropType[] = [
  require('../../assets/art/tile-1.png'),
  require('../../assets/art/tile-2.png'),
  require('../../assets/art/tile-3.png'),
  require('../../assets/art/tile-4.png'),
  require('../../assets/art/tile-5.png'),
  require('../../assets/art/tile-6.png'),
];

// Deterministic so a given product keeps the same backdrop between renders,
// between screens, and between app launches. A random pick would make the
// catalogue visibly reshuffle its colours on every scroll.
export const tileFor = (seed: string): ImageSourcePropType => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return PRODUCT_TILES[Math.abs(hash) % PRODUCT_TILES.length];
};

// A product's backdrop follows its category, so every chicken card shares one
// warm tone and every fish card one cold one — a grid then reads as a system
// rather than as six unrelated gradients. Uncategorised products fall back to
// the deterministic tile so they still get something designed.
export const tileForCategory = (
  category: string | null | undefined,
  seed: string
): ImageSourcePropType => {
  if (category && category in CATEGORY_ART) {
    return CATEGORY_ART[category as CategoryArtKey];
  }
  return tileFor(seed);
};
