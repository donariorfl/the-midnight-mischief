/** A file from `public/`, resolved against the site's base so it also loads when the site is served from a sub-path. */
export const asset = (path: string): string => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
