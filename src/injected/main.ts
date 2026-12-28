import { ANTI_PAUSE_ATTR, CHANNEL, type BridgeMessage } from '../shared/bridge';
import { sourceFromUrl } from '../shared/extract';

// Runs in the page's own JavaScript world, before any site script.

/* Anti-pause: the site is told the tab is always visible. */
const antiPause = () => document.documentElement?.getAttribute(ANTI_PAUSE_ATTR) !== 'off';

function maskVisibility<T>(property: string, masked: T) {
  const native = Object.getOwnPropertyDescriptor(Document.prototype, property)?.get;
  if (!native) return;
  Object.defineProperty(document, property, {
    configurable: true,
    get: () => (antiPause() ? masked : native.call(document)),
  });
}
maskVisibility('hidden', false);
maskVisibility('webkitHidden', false);
maskVisibility('visibilityState', 'visible');
maskVisibility('webkitVisibilityState', 'visible');

for (const type of ['visibilitychange', 'webkitvisibilitychange']) {
  window.addEventListener(type, (event) => antiPause() && event.stopImmediatePropagation(), true);
}

/* Network: hand a copy of the video lists to the content script. */
function publish(url: string, body: unknown) {
  const source = sourceFromUrl(url);
  if (!source || !body || typeof body !== 'object') return;
  const message: BridgeMessage = { channel: CHANNEL, source, path: location.pathname, body };
  window.postMessage(message, location.origin);
}

const nativeFetch = window.fetch;
window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
  const result = Reflect.apply(nativeFetch, this ?? window, args) as Promise<Response>;
  const input = args[0];
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url ?? '';
  if (sourceFromUrl(url)) {
    result
      .then((response) => response.clone().json())
      .then((body) => publish(url, body))
      .catch(() => undefined);
  }
  return result;
};

const urlOf = new WeakMap<XMLHttpRequest, string>();
const nativeOpen = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: any[]) {
  urlOf.set(this, String(args[1]));
  return Reflect.apply(nativeOpen, this, args);
} as typeof nativeOpen;

const nativeSend = XMLHttpRequest.prototype.send;
XMLHttpRequest.prototype.send = function (body) {
  const url = urlOf.get(this);
  if (url && sourceFromUrl(url)) {
    this.addEventListener('load', () => {
      try {
        if (this.responseType === 'json') publish(url, this.response);
        else if (this.responseType === '' || this.responseType === 'text') publish(url, JSON.parse(this.responseText));
      } catch {
        // Not JSON, so it is not a video list.
      }
    });
  }
  return nativeSend.call(this, body);
};
