/** URL of a file under public/assets, wherever the build is hosted. */
export const assetUrl = (path: string): string => `${import.meta.env.BASE_URL}assets/${path}`;
