const CJK = /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
export const hasForeignScript = (text: string) => CJK.test(text);

/** A query is translated only when it is written in Latin letters: Chinese input is left alone. */
export const shouldTranslateQuery = (text: string) => !CJK.test(text) && /\p{Script=Latin}/u.test(text);

/** Reads the nested array returned by Google's translate endpoint. */
export function parseGoogle(data: unknown): string {
  const segments = Array.isArray(data) ? data[0] : null;
  if (!Array.isArray(segments)) throw new Error('Dịch vụ dịch trả về dữ liệu lạ.');
  return segments.map((s) => (Array.isArray(s) && typeof s[0] === 'string' ? s[0] : '')).join('');
}
