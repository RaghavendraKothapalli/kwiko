import React from 'react';
import { Image, StyleProp, ImageStyle } from 'react-native';
import { colors } from '../lib/theme';

// All icons are single-colour PNGs with transparent backgrounds, so they can
// be tinted to any brand colour at the call site. One icon language across
// the whole app — no emoji, no third-party icon package to install.
export const ICONS = {
  // Category tiles
  veg: require('../../assets/icons/veg.png'),
  staples: require('../../assets/icons/staples.png'),
  oil: require('../../assets/icons/oil.png'),
  dairy: require('../../assets/icons/dairy.png'),
  snacks: require('../../assets/icons/snacks.png'),
  medicine: require('../../assets/icons/medicine.png'),
  homecare: require('../../assets/icons/homecare.png'),
  shops: require('../../assets/icons/shops.png'),

  // Meat & fish vertical
  chicken: require('../../assets/icons/chicken.png'),
  mutton: require('../../assets/icons/mutton.png'),
  fish: require('../../assets/icons/fish.png'),
  prawn: require('../../assets/icons/prawn.png'),
  crab: require('../../assets/icons/crab.png'),
  egg: require('../../assets/icons/egg.png'),

  // Food vertical
  biryani: require('../../assets/icons/biryani.png'),
  tiffin: require('../../assets/icons/tiffin.png'),
  curry: require('../../assets/icons/curry.png'),
  burger: require('../../assets/icons/burger.png'),
  sweets: require('../../assets/icons/sweets.png'),
  bakery: require('../../assets/icons/bakery.png'),
  drink: require('../../assets/icons/drink.png'),
  flame: require('../../assets/icons/flame.png'),
  filters: require('../../assets/icons/filters.png'),

  // Home services vertical. Blunter than the rest of the set on purpose —
  // these carry the category chips and the vertical switcher, where they are
  // drawn at 16–20px and anything finer turns to mush.
  broom: require('../../assets/icons/broom.png'),
  bucket: require('../../assets/icons/bucket.png'),
  shower: require('../../assets/icons/shower.png'),
  pan: require('../../assets/icons/pan.png'),
  sofa: require('../../assets/icons/sofa.png'),
  shoe: require('../../assets/icons/shoe.png'),
  iron: require('../../assets/icons/iron.png'),
  tap: require('../../assets/icons/tap.png'),
  plug: require('../../assets/icons/plug.png'),
  washer: require('../../assets/icons/washer.png'),
  roller: require('../../assets/icons/roller.png'),
  bug: require('../../assets/icons/bug.png'),
  hammer: require('../../assets/icons/hammer.png'),
  tank: require('../../assets/icons/tank.png'),
  car: require('../../assets/icons/car.png'),

  // Bottom nav
  navHome: require('../../assets/icons/navhome.png'),
  navGrid: require('../../assets/icons/navgrid.png'),
  navCart: require('../../assets/icons/navcart.png'),
  navOrders: require('../../assets/icons/navorders.png'),
  navAccount: require('../../assets/icons/navaccount.png'),

  // UI
  search: require('../../assets/icons/uisearch.png'),
  pin: require('../../assets/icons/uipin.png'),
  // GPS crosshair and the navigation arrow — "find me" and "take me there".
  locate: require('../../assets/icons/locate.png'),
  navigate: require('../../assets/icons/navigate.png'),
  phone: require('../../assets/icons/uiphone.png'),
  plus: require('../../assets/icons/plus.png'),
  minus: require('../../assets/icons/minus.png'),
  check: require('../../assets/icons/check.png'),
  checkCircle: require('../../assets/icons/checkcircle.png'),
  clock: require('../../assets/icons/clock.png'),
  bike: require('../../assets/icons/bike.png'),
  wallet: require('../../assets/icons/wallet.png'),
  bag: require('../../assets/icons/bag.png'),
  box: require('../../assets/icons/box.png'),
  chevronRight: require('../../assets/icons/chevright.png'),
  chevronLeft: require('../../assets/icons/chevleft.png'),
  chevronDown: require('../../assets/icons/chevdown.png'),
  star: require('../../assets/icons/star.png'),
  info: require('../../assets/icons/info.png'),

  // Tracking, suggestions and the merchant tools
  /** Four-point star. Means "picked for you" — `star` already means rating. */
  sparkle: require('../../assets/icons/sparkle.png'),
  heart: require('../../assets/icons/heart.png'),
  copy: require('../../assets/icons/copy.png'),
  bell: require('../../assets/icons/bell.png'),
  chat: require('../../assets/icons/chat.png'),
  /** The "add delivery instructions" affordance. */
  mic: require('../../assets/icons/mic.png'),
  shield: require('../../assets/icons/shield.png'),
  gift: require('../../assets/icons/gift.png'),
  route: require('../../assets/icons/route.png'),
  calculator: require('../../assets/icons/calculator.png'),
  backspace: require('../../assets/icons/backspace.png'),

  // Merchant app
  edit: require('../../assets/icons/edit.png'),
  trash: require('../../assets/icons/trash.png'),
  tag: require('../../assets/icons/tag.png'),
  alert: require('../../assets/icons/alert.png'),
  xCircle: require('../../assets/icons/xcircle.png'),
  gauge: require('../../assets/icons/gauge.png'),
  chart: require('../../assets/icons/chart.png'),
  rupee: require('../../assets/icons/rupee.png'),
  power: require('../../assets/icons/power.png'),
  clipboard: require('../../assets/icons/clipboard.png'),
  calendar: require('../../assets/icons/calendar.png'),
  user: require('../../assets/icons/user.png'),
};

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<ImageStyle>;
}

export function Icon({ name, size = 20, color = colors.ink, style }: IconProps) {
  return (
    <Image
      source={ICONS[name]}
      resizeMode="contain"
      style={[{ width: size, height: size, tintColor: color }, style]}
    />
  );
}
