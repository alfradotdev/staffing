'use strict';

import crypto from 'crypto';
import { loopar, getRequest } from 'loopar';

/* Helpers of the station kiosk: token hashes and the kiosk URL of a website page. */

export const sha256 = (value?) => crypto.createHash('sha256').update(String(value)).digest('hex');

/** Origin of the current request (proxy headers first). */
export function requestOrigin() {
  const req = getRequest();
  const proto = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || 'http').split(',')[0].trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || process.env.DOMAIN || 'localhost').split(',')[0].trim();
  return `${proto}://${host}`;
}

/**
 * Kiosk path of a page from the active website's menu (`/kiosk/station`): the
 * page without the site's navigation, for station tablets.
 */
export function kioskPath(page?, hint?) {
  const item = (loopar.webApp?.menu_items || []).find((m) => m.page === page);
  if (!item?.link) loopar.throw(`The website has no page "${page}". Add a menu row (router only) with that page, e.g. link "${hint}".`);
  return `/kiosk/${item.link}`;
}
