/**
 * Returns the canonical MyFolio root domain used for absolute URLs.
 */
export function getRootDomain(): string {
  return (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "myfolio.com")
    .toLowerCase()
    .trim();
}
