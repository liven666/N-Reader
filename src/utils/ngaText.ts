import { decodeHTMLStrict } from 'entities';

export function decodeNgaText(value?: string | null): string {
  let text = value || '';
  for (let depth = 0; depth < 4 && text.includes('&'); depth++) {
    const decoded = decodeHTMLStrict(text);
    if (decoded === text) break;
    text = decoded;
  }

  // Pasted Word lists use a Symbol-font bullet that is missing on mobile.
  return text.replace(/\uF0B7/g, '\u2022');
}
