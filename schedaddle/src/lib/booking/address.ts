/** "https://schedaddle.app/book/riley/30min" → "schedaddle.app/book/riley/30min", as the Figma shows it. */
export function displayAddress(url: string): string {
  return url.replace(/^https?:\/\//, "");
}
