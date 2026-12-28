// What is tested here is what the phone decides by itself: the queue of changes,
// typing, exports and copy. Every calculation is tested in packages/shared.
//
// pnpm keeps packages at node_modules/.pnpm/<name>/node_modules/<name>, and the
// usual pattern stops at the first `node_modules`. `(?!\.pnpm/)` lets it look
// further in.
const TRANSFORM = [
  '(jest-)?react-native',
  '@react-native(-community)?',
  'expo',
  '@expo',
  'nativewind',
  'standard-navigation',
]

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  maxWorkers: process.env.CI ? '75%' : '50%',
  cacheDirectory: '<rootDir>/node_modules/.cache/jest',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  transformIgnorePatterns: [`node_modules/(?!\\.pnpm/)(?!(${TRANSFORM.join('|')}))`],
}
