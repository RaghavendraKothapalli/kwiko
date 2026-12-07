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

  // Home services. These are the one group that is genuinely DRAWN rather
  // than a gradient — a service has no product photo to fall back on and no
  // packaging to recognise, so the tile has to do the explaining by itself.
  // A real image_url on the product still draws over the top, same as
  // everywhere else.
  cleaning: require('../../assets/art/cat-cleaning.png'),
  bathroom: require('../../assets/art/cat-bathroom.png'),
  kitchen: require('../../assets/art/cat-kitchen.png'),
  sofa: require('../../assets/art/cat-sofa.png'),
  shoecare: require('../../assets/art/cat-shoecare.png'),
  laundry: require('../../assets/art/cat-laundry.png'),
  plumbing: require('../../assets/art/cat-plumbing.png'),
  electrical: require('../../assets/art/cat-electrical.png'),
  appliance: require('../../assets/art/cat-appliance.png'),
  painting: require('../../assets/art/cat-painting.png'),
  pest: require('../../assets/art/cat-pest.png'),
  carpentry: require('../../assets/art/cat-carpentry.png'),
  watertank: require('../../assets/art/cat-watertank.png'),
  vehicle: require('../../assets/art/cat-vehicle.png'),
  services: require('../../assets/art/cat-services.png'),
} as const;

export type CategoryArtKey = keyof typeof CATEGORY_ART;

/**
 * Whether this category has a DRAWN tile behind it.
 *
 * It matters because the tiles used to be bare gradients, so every surface
 * that showed one also drew the category's outline icon on top to say what it
 * was. Now that each tile carries its own illustration, that icon is a second
 * subject competing with the first — a drawn tomato with a 46px outline
 * tomato stamped over it. Callers ask this and skip the glyph when the art is
 * already doing the explaining.
 *
 * Uncategorised products still fall through to the deterministic gradient
 * tiles, which carry no subject — so those keep their glyph.
 */
export const hasCategoryArt = (category: string | null | undefined): boolean =>
  !!category && category in CATEGORY_ART;

export const BANNER_ART = {
  delivery: require('../../assets/art/banner-delivery.png'),
  offer: require('../../assets/art/banner-offer.png'),
  fresh: require('../../assets/art/banner-fresh.png'),
  meat: require('../../assets/art/banner-meat.png'),
  food: require('../../assets/art/banner-food.png'),
  services: require('../../assets/art/banner-services.png'),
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
