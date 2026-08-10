export const NGA_ATTACHMENT_BASE_URL = "https://img.nga.cn/attachments/";
export const NGA_SMILE_BASE_URL = "https://img4.nga.cn/ngabbs/post/smile/";

const LEGACY_IMAGE_HOST = /^img(\d*)\.nga\.178\.com$/i;
const CURRENT_IMAGE_HOST = /^img\d*\.nga\.cn$/i;
const LEGACY_USER_FILE_HOST = "user-file.nga.178.com";
const CURRENT_USER_FILE_HOST = "user-file.nga.cn";

function cleanImageUrl(rawUrl: string) {
  return rawUrl.trim().replace(/&amp;/gi, "&");
}

export function normalizeNgaImageUrl(rawUrl?: string | null): string {
  if (!rawUrl) return "";

  let value = cleanImageUrl(rawUrl);
  if (!value) return "";

  if (value.startsWith("./")) {
    const attachmentPath = value.slice(2).replace(/^attachments\//i, "");
    return `${NGA_ATTACHMENT_BASE_URL}${attachmentPath}`;
  }

  if (/^\/?attachments\//i.test(value)) {
    const attachmentPath = value.replace(/^\/?attachments\//i, "");
    return `${NGA_ATTACHMENT_BASE_URL}${attachmentPath}`;
  }

  if (/^mon_\d{6}\//i.test(value)) {
    return `${NGA_ATTACHMENT_BASE_URL}${value}`;
  }

  if (value.startsWith("//")) value = `https:${value}`;

  if (!/^https?:\/\//i.test(value)) return value;

  try {
    const url = new URL(value);
    const legacyImageMatch = url.hostname.match(LEGACY_IMAGE_HOST);

    if (legacyImageMatch) {
      url.hostname = `img${legacyImageMatch[1]}.nga.cn`;
      url.protocol = "https:";
    } else if (url.hostname.toLowerCase() === LEGACY_USER_FILE_HOST) {
      url.hostname = CURRENT_USER_FILE_HOST;
      url.protocol = "https:";
    } else if (
      CURRENT_IMAGE_HOST.test(url.hostname) ||
      url.hostname.toLowerCase() === CURRENT_USER_FILE_HOST
    ) {
      url.protocol = "https:";
    }

    return url.toString();
  } catch {
    return value;
  }
}

export function getNgaImageCandidates(rawUrl?: string | null): string[] {
  const primary = normalizeNgaImageUrl(rawUrl);
  if (!primary) return [];

  const candidates = [primary];

  try {
    const url = new URL(primary);
    if (url.hostname.toLowerCase() === CURRENT_USER_FILE_HOST) {
      url.hostname = LEGACY_USER_FILE_HOST;
      candidates.push(url.toString());
    }
  } catch {
    // Non-HTTP sources such as data URLs need no NGA fallback.
  }

  return [...new Set(candidates)];
}
