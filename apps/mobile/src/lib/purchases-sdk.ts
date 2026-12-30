/** RevenueCat's SDK, loaded when first asked for. A file of its own so a test can stand in for it. */
export const loadPurchases = () => import('react-native-purchases').then((sdk) => sdk.default)
