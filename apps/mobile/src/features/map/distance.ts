/** `280 m`, `1.4 km`: rounded the way a road sign would. */
export const sayDistance = (metres: number): string =>
  metres < 950
    ? `${Math.round(metres / 10) * 10} m`
    : `${(metres / 1000).toFixed(metres < 9_950 ? 1 : 0)} km`
