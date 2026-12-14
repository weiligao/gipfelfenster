/** The URL without its query and fragment: "https://x.ch/?a=1#b" → "https://x.ch/". */
export function withoutQuery(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? url;
}
