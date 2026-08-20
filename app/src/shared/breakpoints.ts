/** Matches Ionic's `md` breakpoint (--ion-breakpoint-md), used to switch the
 * home search panel between an inline card (desktop) and a dedicated page (mobile). */
export const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';

/** Detects the device's primary pointer rather than viewport width, so a
 * narrowed desktop browser window still counts as mouse-driven, not touch. */
export const TOUCH_MEDIA_QUERY = '(pointer: coarse)';
