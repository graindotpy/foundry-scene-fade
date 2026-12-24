/** Which transition a scene should play. No Foundry globals here, so `npm test` covers it. */

/**
 * @param {{type: string|null, duration: number, activeOnly: boolean}} saved  The transition saved on the scene.
 * @param {{style: string, seconds: number}} defaults                         The module's settings.
 * @returns {{type: string, duration: number, activeOnly: boolean}}
 */
export function transitionFor(saved, { style, seconds }) {
  if ( saved.type ) return { ...saved };
  return { type: style, duration: Math.round(seconds * 1000), activeOnly: false };
}
