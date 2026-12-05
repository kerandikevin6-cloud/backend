/* Sites that bring their own provider accounts.

   One API, several front ends. Most share the Novi accounts, but a site
   listed here can have its own PayHero account: its settings are the
   usual names with the site's prefix in front, set on Render beside the
   shared ones.

     rivonbinary.com   RIVON_PAYHERO_BASIC_TOKEN
                       (or RIVON_PAYHERO_API_USERNAME + RIVON_PAYHERO_API_PASSWORD)
                       RIVON_PAYHERO_CHANNEL_ID
                       RIVON_AFRICASTALKING_USERNAME
                       RIVON_AFRICASTALKING_API_KEY
                       RIVON_AFRICASTALKING_SENDER_ID (optional)

   Until a site's own keys are set it uses the shared ones, so nothing
   stops working in between. The token and the channel are taken as a
   pair: a site with its own token but no channel of its own is refused
   rather than pushed into the shared account's channel.

   Add a site with SITE_KEY_PREFIXES, e.g. "rivonbinary.com=RIVON,x.com=X". */
import { env } from '../config/env.js';

const PREFIXES = Object.fromEntries(
  (process.env.SITE_KEY_PREFIXES || 'rivonbinary.com=RIVON')
    .split(',')
    .map(pair => pair.split('=').map(s => String(s || '').trim()))
    .filter(([host, prefix]) => host && prefix)
    .map(([host, prefix]) => [host.toLowerCase().replace(/^www\./, ''), prefix.toUpperCase()])
);

function own(prefix, name) {
  const v = process.env[`${prefix}_${name}`];
  return v && v.trim() ? v.trim() : '';
}

function basicToken(raw, user, pass) {
  const value = String(raw || '').replace(/^Basic\s+/i, '').trim();
  if (value) {
    try {
      if (Buffer.from(value, 'base64').toString('utf8').includes(':')) return value;
    } catch { /* falls through to the pair */ }
  }
  return user && pass ? Buffer.from(`${user}:${pass}`).toString('base64') : '';
}

/**
 * The PayHero account a site's payments go through.
 * @returns {{ token: string, channelId: string, owner: string }}
 *   owner is the prefix ("RIVON") when the site's own keys are in use,
 *   'shared' otherwise. Never the secret itself.
 */
export function payheroFor(site, sharedToken) {
  const prefix = site && PREFIXES[String(site).toLowerCase().replace(/^www\./, '')];
  if (prefix) {
    const token = basicToken(
      own(prefix, 'PAYHERO_BASIC_TOKEN'),
      own(prefix, 'PAYHERO_API_USERNAME'),
      own(prefix, 'PAYHERO_API_PASSWORD')
    );
    if (token) return { token, channelId: own(prefix, 'PAYHERO_CHANNEL_ID'), owner: prefix };
  }
  return { token: sharedToken, channelId: env.PAYHERO_CHANNEL_ID, owner: 'shared' };
}

/** For the boot log: which sites have their own PayHero account set. */
export function payheroOwners(sharedToken) {
  return Object.entries(PREFIXES).map(([host, prefix]) => {
    const c = payheroFor(host, sharedToken);
    return c.owner === 'shared'
      ? `${host}: shared account (${prefix}_PAYHERO_* not set)`
      : `${host}: own account, channel ${c.channelId || 'NOT SET — its M-Pesa will refuse'}`;
  });
}

/* ---------------- SMS ----------------
   A site with its own Africa's Talking app texts through it, whatever the
   shared gateway is: Celcom or Africa's Talking, SMS_PROVIDER does not
   reach a site's own account. Username and key are taken as a pair, as
   they are for the shared one; half a pair is the shared account, and the
   boot log says so. */
function siteAt(site) {
  const prefix = site && PREFIXES[String(site).toLowerCase().replace(/^www\./, '')];
  if (!prefix) return { prefix: null, username: '', apiKey: '', senderId: '' };
  return {
    prefix,
    username: own(prefix, 'AFRICASTALKING_USERNAME'),
    apiKey: own(prefix, 'AFRICASTALKING_API_KEY'),
    senderId: own(prefix, 'AFRICASTALKING_SENDER_ID')
  };
}

/**
 * The Africa's Talking account a site texts through, when it has its own.
 * @returns {{ username, apiKey, senderId, owner } | null}  null means the
 *   site uses the shared gateway.
 */
export function africastalkingFor(site) {
  const c = siteAt(site);
  if (!c.prefix || !c.username || !c.apiKey) return null;
  return { username: c.username, apiKey: c.apiKey, senderId: c.senderId, owner: c.prefix };
}

/** For the boot log: which sites text through their own account. */
export function smsOwners() {
  return Object.entries(PREFIXES).map(([host, prefix]) => {
    const c = siteAt(host);
    if (c.username && c.apiKey) {
      return `${host}: own Africa's Talking (${c.username === 'sandbox' ? 'sandbox' : 'live'}), ` +
        `sender ${(c.username !== 'sandbox' && c.senderId) || 'AFRICASTKNG'}`;
    }
    if (c.username || c.apiKey) {
      return `${host}: shared gateway — ${prefix}_AFRICASTALKING_USERNAME and ` +
        `${prefix}_AFRICASTALKING_API_KEY are required together`;
    }
    return `${host}: shared gateway (${prefix}_AFRICASTALKING_* not set)`;
  });
}
