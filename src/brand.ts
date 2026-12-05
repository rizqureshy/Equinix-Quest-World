/**
 * The name this place goes by. "Equinix" is the owner's working name for it and has not been
 * through brand review, so it is one setting, not something written into every file: a build
 * made with `VITE_BRAND=` (empty) carries no company name at all.
 */
const given = (import.meta.env?.VITE_BRAND as string | undefined) ?? 'Equinix';
export const COMPANY = given.trim();
export const PLACE = COMPANY ? `${COMPANY} QuestWorld` : 'QuestWorld';
/** "an Equinix seller", or just "a seller" where no company is named. */
export const SELLER = COMPANY ? `${/^[aeiou]/i.test(COMPANY) ? 'an' : 'a'} ${COMPANY} seller` : 'a seller';
