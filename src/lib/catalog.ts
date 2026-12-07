import { TranslationKey } from './LanguageContext';
import { IconName } from '../components/Icon';
import { CategoryArtKey } from '../components/art';

// The catalogue vocabulary, in one place.
//
// Home's category grid, the category browse screen, the product card's
// artwork and the merchant's category picker all read from here, and the
// slugs match the check constraint in supabase/003_catalog.sql exactly. If a
// category is added, it gets added in two places — that file and this one —
// and every screen picks it up.
//
// Why a flat slug on the product rather than the per-shop `categories` table
// the original schema had: a per-shop table cannot answer "show me all the
// chicken in Kovvur", because each shop's rows are its own. Cross-shop
// browsing is the whole point of the category tiles, so the slug is global.

export type Vertical = 'grocery' | 'meat' | 'food' | 'services';

export type ProductCategory =
  // grocery
  | 'veg' | 'staples' | 'oil' | 'dairy' | 'snacks' | 'homecare'
  // meat & fish
  | 'chicken' | 'mutton' | 'fish' | 'prawns' | 'crab' | 'eggs' | 'dryfish'
  // food
  | 'biryani' | 'tiffins' | 'curries' | 'fastfood' | 'sweets' | 'bakery' | 'drinks'
  // medicine
  | 'medicine'
  // home services — cleaning
  | 'cleaning' | 'bathroom' | 'kitchen' | 'sofa'
  // home services — care
  | 'shoecare' | 'laundry'
  // home services — repair
  | 'plumbing' | 'electrical' | 'appliance' | 'painting' | 'carpentry'
  // home services — utility and outdoor
  | 'pest' | 'watertank' | 'vehicle';

interface CategoryDef {
  vertical: Vertical;
  labelKey: TranslationKey;
  icon: IconName;
  art: CategoryArtKey;
  /** Shown on the tile but not yet orderable. */
  comingSoon?: boolean;
}

export const CATEGORIES: Record<ProductCategory, CategoryDef> = {
  // ---- Groceries ----
  veg:      { vertical: 'grocery', labelKey: 'catVeg',      icon: 'veg',      art: 'veg' },
  staples:  { vertical: 'grocery', labelKey: 'catStaples',  icon: 'staples',  art: 'staples' },
  oil:      { vertical: 'grocery', labelKey: 'catOil',      icon: 'oil',      art: 'oil' },
  dairy:    { vertical: 'grocery', labelKey: 'catDairy',    icon: 'dairy',    art: 'dairy' },
  snacks:   { vertical: 'grocery', labelKey: 'catSnacks',   icon: 'snacks',   art: 'snacks' },
  homecare: { vertical: 'grocery', labelKey: 'catHomeCare', icon: 'homecare', art: 'homecare' },

  // ---- Meat & fish ----
  chicken:  { vertical: 'meat', labelKey: 'catChicken', icon: 'chicken', art: 'chicken' },
  mutton:   { vertical: 'meat', labelKey: 'catMutton',  icon: 'mutton',  art: 'mutton' },
  fish:     { vertical: 'meat', labelKey: 'catFish',    icon: 'fish',    art: 'fish' },
  prawns:   { vertical: 'meat', labelKey: 'catPrawns',  icon: 'prawn',   art: 'prawns' },
  crab:     { vertical: 'meat', labelKey: 'catCrab',    icon: 'crab',    art: 'crab' },
  eggs:     { vertical: 'meat', labelKey: 'catEggs',    icon: 'egg',     art: 'eggs' },
  dryfish:  { vertical: 'meat', labelKey: 'catDryFish', icon: 'fish',    art: 'dryfish' },

  // ---- Food ----
  biryani:  { vertical: 'food', labelKey: 'catBiryani',  icon: 'biryani', art: 'biryani' },
  tiffins:  { vertical: 'food', labelKey: 'catTiffins',  icon: 'tiffin',  art: 'tiffins' },
  curries:  { vertical: 'food', labelKey: 'catCurries',  icon: 'curry',   art: 'curries' },
  fastfood: { vertical: 'food', labelKey: 'catFastFood', icon: 'burger',  art: 'fastfood' },
  sweets:   { vertical: 'food', labelKey: 'catSweets',   icon: 'sweets',  art: 'sweets' },
  bakery:   { vertical: 'food', labelKey: 'catBakery',   icon: 'bakery',  art: 'bakery' },
  drinks:   { vertical: 'food', labelKey: 'catDrinks',   icon: 'drink',   art: 'drinks' },

  // ---- Medicine (vertical not launched; kept so the slug is legal) ----
  medicine: { vertical: 'grocery', labelKey: 'catMedicine', icon: 'medicine', art: 'medicine', comingSoon: true },

  // ---- Home services ----
  // Ordered the way the grid should read rather than alphabetically: the
  // cleaning work first, because that is what someone opening a housekeeping
  // tab is usually after, then the things that break, then the outdoor jobs.
  cleaning:   { vertical: 'services', labelKey: 'catCleaning',   icon: 'bucket', art: 'cleaning' },
  bathroom:   { vertical: 'services', labelKey: 'catBathroom',   icon: 'shower', art: 'bathroom' },
  kitchen:    { vertical: 'services', labelKey: 'catKitchen',    icon: 'pan',    art: 'kitchen' },
  sofa:       { vertical: 'services', labelKey: 'catSofa',       icon: 'sofa',   art: 'sofa' },
  shoecare:   { vertical: 'services', labelKey: 'catShoeCare',   icon: 'shoe',   art: 'shoecare' },
  laundry:    { vertical: 'services', labelKey: 'catLaundry',    icon: 'iron',   art: 'laundry' },
  plumbing:   { vertical: 'services', labelKey: 'catPlumbing',   icon: 'tap',    art: 'plumbing' },
  electrical: { vertical: 'services', labelKey: 'catElectrical', icon: 'plug',   art: 'electrical' },
  appliance:  { vertical: 'services', labelKey: 'catAppliance',  icon: 'washer', art: 'appliance' },
  painting:   { vertical: 'services', labelKey: 'catPainting',   icon: 'roller', art: 'painting' },
  carpentry:  { vertical: 'services', labelKey: 'catCarpentry',  icon: 'hammer', art: 'carpentry' },
  pest:       { vertical: 'services', labelKey: 'catPest',       icon: 'bug',    art: 'pest' },
  watertank:  { vertical: 'services', labelKey: 'catWaterTank',  icon: 'tank',   art: 'watertank' },
  vehicle:    { vertical: 'services', labelKey: 'catVehicle',    icon: 'car',    art: 'vehicle' },
};

/** Verticals whose products are booked for a time rather than delivered now.
 *  Read by the product card (duration instead of an ETA, BOOK instead of ADD)
 *  and by checkout (a slot picker instead of a delivery promise). A set rather
 *  than `=== 'services'` so a second bookable vertical later — tuition, say —
 *  is one entry here and not a hunt through three screens. */
export const BOOKABLE_VERTICALS: ReadonlySet<Vertical> = new Set<Vertical>(['services']);

/** Whether this product is booked rather than delivered. Takes the category
 *  slug the product carries, so it works on a bare row straight out of the
 *  cart without needing the shop joined. */
export const isBookable = (category: string | null | undefined): boolean => {
  const def = category && category in CATEGORIES
    ? CATEGORIES[category as ProductCategory]
    : null;
  return def != null && BOOKABLE_VERTICALS.has(def.vertical);
};

interface VerticalDef {
  key: Vertical;
  labelKey: TranslationKey;
  /** The shops table stores this on `category`. */
  shopCategory: string;
  categories: ProductCategory[];
  /** Tile that closes the grid — "All meat shops", etc. */
  allShopsArt: CategoryArtKey;
  allShopsLabelKey: TranslationKey;
  banners: { art: 'delivery' | 'offer' | 'fresh' | 'meat' | 'food' | 'services'; titleKey: TranslationKey; subKey: TranslationKey; icon: IconName }[];
  /** Header title on the shop list for this vertical. */
  titleKey: TranslationKey;
  emptyTitleKey: TranslationKey;
  emptyKey: TranslationKey;
}

export const VERTICALS: VerticalDef[] = [
  {
    key: 'grocery',
    labelKey: 'tabGroceries',
    shopCategory: 'grocery',
    categories: ['veg', 'staples', 'oil', 'dairy', 'snacks', 'homecare', 'medicine'],
    allShopsArt: 'shops',
    allShopsLabelKey: 'catAllShops',
    banners: [
      { art: 'delivery', titleKey: 'bannerFreeTitle',  subKey: 'bannerFreeSub',  icon: 'bike' },
      { art: 'offer',    titleKey: 'bannerOfferTitle', subKey: 'bannerOfferSub', icon: 'tag' },
      { art: 'fresh',    titleKey: 'bannerFreshTitle', subKey: 'bannerFreshSub', icon: 'veg' },
    ],
    titleKey: 'titleShops',
    emptyTitleKey: 'noShops',
    emptyKey: 'noShopsSub',
  },
  {
    key: 'meat',
    labelKey: 'tabMeat',
    shopCategory: 'meat',
    categories: ['chicken', 'mutton', 'fish', 'prawns', 'crab', 'eggs', 'dryfish'],
    allShopsArt: 'meatshops',
    allShopsLabelKey: 'catAllMeatShops',
    banners: [
      { art: 'meat',     titleKey: 'bannerCutTitle',   subKey: 'bannerCutSub',   icon: 'chicken' },
      { art: 'fresh',    titleKey: 'bannerCatchTitle', subKey: 'bannerCatchSub', icon: 'fish' },
      { art: 'delivery', titleKey: 'bannerFreeTitle',  subKey: 'bannerFreeSub',  icon: 'bike' },
    ],
    titleKey: 'titleMeatShops',
    emptyTitleKey: 'noMeatShops',
    emptyKey: 'noMeatShopsSub',
  },
  {
    key: 'food',
    labelKey: 'tabFood',
    shopCategory: 'food',
    categories: ['biryani', 'tiffins', 'curries', 'fastfood', 'sweets', 'bakery', 'drinks'],
    allShopsArt: 'foodshops',
    allShopsLabelKey: 'catAllKitchens',
    banners: [
      { art: 'food',     titleKey: 'bannerHotTitle',    subKey: 'bannerHotSub',    icon: 'biryani' },
      { art: 'offer',    titleKey: 'bannerTiffinTitle', subKey: 'bannerTiffinSub', icon: 'tiffin' },
      { art: 'delivery', titleKey: 'bannerFreeTitle',   subKey: 'bannerFreeSub',   icon: 'bike' },
    ],
    titleKey: 'titleKitchens',
    emptyTitleKey: 'noKitchens',
    emptyKey: 'noKitchensSub',
  },
  {
    key: 'services',
    labelKey: 'tabServices',
    shopCategory: 'services',
    categories: [
      'cleaning', 'bathroom', 'kitchen', 'sofa',
      'shoecare', 'laundry',
      'plumbing', 'electrical', 'appliance', 'painting', 'carpentry',
      'pest', 'watertank', 'vehicle',
    ],
    allShopsArt: 'services',
    allShopsLabelKey: 'catAllProviders',
    banners: [
      { art: 'services', titleKey: 'bannerServiceTitle', subKey: 'bannerServiceSub', icon: 'broom' },
      { art: 'offer',    titleKey: 'bannerShoeTitle',    subKey: 'bannerShoeSub',    icon: 'shoe' },
      { art: 'fresh',    titleKey: 'bannerFixTitle',     subKey: 'bannerFixSub',     icon: 'hammer' },
    ],
    titleKey: 'titleProviders',
    emptyTitleKey: 'noProviders',
    emptyKey: 'noProvidersSub',
  },
];

export const verticalDef = (key: Vertical): VerticalDef =>
  VERTICALS.find((v) => v.key === key) ?? VERTICALS[0];

// Categories a shop in one vertical may also legitimately stock, even though
// they belong to another vertical's tiles. Every kirana in India sells eggs
// and bread; without this the grocery picker has no chip for either, and the
// owner cannot file them correctly no matter what they do.
const PICKER_EXTRAS: Record<Vertical, ProductCategory[]> = {
  grocery: ['eggs', 'bakery'],
  meat: [],
  food: [],
  // A cleaning firm that also does pest control is one business, not two, and
  // the fourteen tiles already cover the trade — nothing to bolt on here.
  services: [],
};

/**
 * The category chips a shop in this vertical should be offered, in the order
 * the tiles are designed in. Reads VERTICALS rather than filtering CATEGORIES
 * so the picker and the Home grid can never drift apart.
 */
export const pickerCategoriesFor = (key: Vertical): ProductCategory[] => [
  ...verticalDef(key).categories.filter((c) => !CATEGORIES[c].comingSoon),
  ...PICKER_EXTRAS[key],
];

export const isCategory = (value: string | null | undefined): value is ProductCategory =>
  value != null && Object.prototype.hasOwnProperty.call(CATEGORIES, value);

export const categoryDef = (value: string | null | undefined): CategoryDef | null =>
  isCategory(value) ? CATEGORIES[value] : null;

/**
 * Meat is non-veg by definition, so a meat shop's picker should not offer the
 * veg/non-veg choice at all — one less thing for a shop owner to get wrong.
 */
/**
 * The vertical a shop belongs to, from the `category` string on its row.
 *
 * Reads VERTICALS rather than testing the two or three values somebody
 * happened to remember. The merchant product editor used to do exactly that —
 * `raw === 'meat' || raw === 'food' ? raw : 'grocery'` — which quietly handed
 * a services provider the grocery category chips and no way to file a
 * bathroom clean. Any vertical added to the list above is handled here for
 * free; nothing has to remember to come back and widen a ternary.
 */
export const verticalForShopCategory = (raw: string | null | undefined): Vertical =>
  VERTICALS.find((v) => v.shopCategory === raw)?.key ?? 'grocery';

/** Whether a loose string is a live vertical. For the callers that must
 *  distinguish "not a vertical we sell through" from "default to groceries" —
 *  a shop registered under `medicine` or `fruit_juice` is neither, and
 *  quietly filing it under groceries would reassign somebody's shop. */
export const isVertical = (value: string | null | undefined): value is Vertical =>
  VERTICALS.some((v) => v.key === value);

export const VEG_LOCKED: Partial<Record<ProductCategory, boolean>> = {
  chicken: true, mutton: true, fish: true, prawns: true, crab: true,
  eggs: true, dryfish: true,
};
