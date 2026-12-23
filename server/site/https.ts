/** A request sent over HTTP goes to the same address over HTTPS, for good; one over HTTPS is let by. A browser gives a
 *  page it was sent over HTTP no WebGPU, which the game draws with. */
export function toHttps(address: string): Response | null {
  const url = new URL(address);
  if (url.protocol !== 'http:') return null;
  url.protocol = 'https:';
  return Response.redirect(url.toString(), 301);
}
