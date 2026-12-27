/** Le visiteur a demandé à son navigateur d'économiser ses données. Safari ne le dit pas. */
export const savesData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
