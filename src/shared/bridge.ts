import type { ListSource } from './types';

/** Message from the page-world script to the content script. The payload is untrusted page data. */
export interface BridgeMessage {
  channel: typeof CHANNEL;
  source: ListSource;
  path: string;
  body: unknown;
}
export const CHANNEL = 'swipewise:response';
export const ANTI_PAUSE_ATTR = 'data-tu-anti-pause';
