import React, { createContext, useContext, useMemo } from 'react';

// Customer-adjustable text size for the catalogue.
//
// WHY THIS IS NOT A GLOBAL FONT SCALE
// -----------------------------------
// The obvious implementation is to intercept React Native's `Text` once at
// startup and multiply every fontSize that passes through it. That is what
// most "app font size" tutorials do, and on React Native 0.86 it silently
// does nothing: `Text` is now a plain function component (Libraries/Text/
// Text.js exports `TextImpl` directly), not a `forwardRef`, so the `.render`
// property those patches reassign does not exist. The setting would appear
// to work, change nothing, and take a long time for anyone to notice.
//
// The other obvious implementation is to make the `type` tokens in theme.ts
// depend on the scale. That does not work either: every style in this app
// goes through `StyleSheet.create`, which is evaluated once at module load,
// long before any customer has opened Settings.
//
// So the scale is applied where it is actually read — inside the components
// that draw the catalogue, which rebuild their stylesheet when the scale
// changes. That is a smaller promise than "everything in the app", and it is
// the promise the control makes: it is labelled as catalogue text, and it
// covers what a shopper spends their time reading — product cards, the
// category grid, section headings and rail titles.
//
// WHERE THE STATE LIVES
// ---------------------
// In App.tsx, at the root, NOT in this file. That is deliberate and it is
// load-bearing. A provider that holds its own state re-renders itself when
// the state changes, but React bails out of re-rendering `children` because
// the element reference has not changed — so the screens below would keep
// their old sizes until something else happened to re-render them. Holding
// the value at the root means the root's render rebuilds the tree, and every
// screen picks up the new scale immediately.

/** The steps the − / + control walks through. 1 is the design size; the ends
 *  are deliberately close in, because a grocery card is a fixed-width box and
 *  past about 1.25 the product name stops fitting in two lines whatever the
 *  minHeight says. */
export const TEXT_STEPS = [0.9, 1, 1.12, 1.25] as const;

export const DEFAULT_STEP_INDEX = 1;

/** The label under the control, by step. Not a percentage: "112%" is a number
 *  a customer has to interpret, and the four words do the same job. */
export const STEP_LABEL_KEYS = [
  'textSizeSmall',
  'textSizeDefault',
  'textSizeLarge',
  'textSizeHuge',
] as const;

interface DisplayValue {
  /** Multiply a font size by this. Always a positive number near 1. */
  scale: number;
  stepIndex: number;
  canShrink: boolean;
  canGrow: boolean;
  shrink: () => void;
  grow: () => void;
}

const DisplayContext = createContext<DisplayValue>({
  scale: 1,
  stepIndex: DEFAULT_STEP_INDEX,
  canShrink: true,
  canGrow: true,
  shrink: () => {},
  grow: () => {},
});

export function DisplayProvider({
  stepIndex,
  setStepIndex,
  children,
}: {
  stepIndex: number;
  setStepIndex: (next: number) => void;
  children: React.ReactNode;
}) {
  const value = useMemo<DisplayValue>(() => {
    const clamped = Math.min(Math.max(stepIndex, 0), TEXT_STEPS.length - 1);
    return {
      scale: TEXT_STEPS[clamped],
      stepIndex: clamped,
      canShrink: clamped > 0,
      canGrow: clamped < TEXT_STEPS.length - 1,
      shrink: () => setStepIndex(Math.max(0, clamped - 1)),
      grow: () => setStepIndex(Math.min(TEXT_STEPS.length - 1, clamped + 1)),
    };
  }, [stepIndex, setStepIndex]);

  return <DisplayContext.Provider value={value}>{children}</DisplayContext.Provider>;
}

export const useDisplay = () => useContext(DisplayContext);

/**
 * Round to the nearest half point.
 *
 * Font sizes are handed to the platform as floats, and 14.5 * 1.12 is
 * 16.240000000000002. That renders identically to 16.25, but it makes every
 * scaled stylesheet a wall of noise when read in a debugger, and half-point
 * steps are finer than any phone can actually resolve anyway.
 */
export const fs = (size: number, scale: number) => Math.round(size * scale * 2) / 2;
