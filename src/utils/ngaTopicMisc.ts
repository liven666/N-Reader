export function decodeNgaTopicMisc(raw: unknown): Record<number, number> {
  if (typeof raw !== 'string' || !raw || /~1?$/.test(raw)) return {};
  try {
    const bytes = Uint8Array.from(atob(raw), char => char.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const fields: Record<number, number> = {};
    // NGA packs one-byte field IDs followed by four-byte big-endian values.
    for (let offset = 0; offset < bytes.length && bytes[offset] !== 0; offset += 5) {
      if (offset + 5 > bytes.length) return {};
      const type = bytes[offset];
      if (type >= 1 && type <= 3) {
        fields[type] = type === 3 ? view.getInt32(offset + 1) : view.getUint32(offset + 1);
      }
    }
    return fields;
  } catch {
    return {};
  }
}
