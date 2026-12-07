// Values that are not secrets but are not code either — the things that
// change because the business changed, not because the app did.
//
// The support number used to be pasted into four screens (Home, Account,
// Order tracking twice). Changing the number meant finding all four, and the
// obvious failure is finding three: the app then quietly offers a dead number
// on whichever screen was missed, to the customer least able to work around
// it — the one already trying to report a problem.

/** Where "call us" goes. E.164, because `tel:` wants it that way. */
export const SUPPORT_PHONE = '+919030242869';

/** The same number as wa.me wants it: digits only, country code, no plus. */
export const SUPPORT_WHATSAPP = '919030242869';

/** Shown on the Account screen. Bump it when you ship a release. */
export const APP_VERSION = '1.0.0';

/** Flat delivery fee on a goods order, in rupees. Services pay nothing — see
 *  the note in CheckoutScreen. */
export const DELIVERY_FEE = 20;
