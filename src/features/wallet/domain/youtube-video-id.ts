const YOUTUBE_ID_PATTERN = /^[\w-]{11}$/;

function validId(value: string | null | undefined): string | null {
  const id = value?.trim() ?? "";
  return YOUTUBE_ID_PATTERN.test(id) ? id : null;
}

/** Extracts an 11-character YouTube video id from a full URL or raw id (matches mobile). */
export function youtubeVideoIdFromUrl(input: string | null | undefined): string | null {
  const trimmed = input?.trim() ?? "";
  if (!trimmed) return null;
  if (YOUTUBE_ID_PATTERN.test(trimmed)) return trimmed;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.hostname.toLowerCase().includes("youtu.be")) {
    const first = url.pathname.split("/").filter(Boolean)[0];
    return validId(first);
  }

  const v = url.searchParams.get("v");
  if (v) return validId(v);

  const segments = url.pathname.split("/").filter(Boolean);
  for (let i = 0; i < segments.length - 1; i += 1) {
    if (segments[i] === "embed" || segments[i] === "shorts" || segments[i] === "live") {
      return validId(segments[i + 1]);
    }
  }
  return null;
}
