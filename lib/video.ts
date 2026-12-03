const VIDEO_ID = /^[\w-]{11}$/;

/**
 * Adresa de încorporare pentru un link YouTube (decizie PO, #50: youtube-nocookie.com).
 * Întoarce null dacă linkul lipsește sau nu e un clip YouTube valid.
 */
export function getEmbedUrl(videoUrl: string | null): string | null {
  if (!videoUrl || !URL.canParse(videoUrl)) return null;
  const url = new URL(videoUrl);
  if (url.protocol !== "https:") return null;

  let id: string | null = null;
  if (url.hostname === "youtu.be") {
    id = url.pathname.slice(1);
  } else if (
    ["www.youtube.com", "youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].includes(
      url.hostname,
    )
  ) {
    id = url.pathname.startsWith("/embed/")
      ? url.pathname.slice("/embed/".length)
      : url.searchParams.get("v");
  }
  return id && VIDEO_ID.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

/** Durata în minute și secunde, ex. 91 → „1:31”. */
export function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
