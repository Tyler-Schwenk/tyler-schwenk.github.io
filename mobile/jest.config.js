/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  resolver: "react-native-reanimated/jest/resolver.js",
  setupFiles: ["react-native-gesture-handler/jestSetup.js", "<rootDir>/src/test/native.ts"],
  moduleNameMapper: {
    "^~/(.*)$": "<rootDir>/src/$1",
    "^@/(.*)$": "<rootDir>/../website/$1",
  },
  // the shared website files find expo here, not in the site's own node_modules
  modulePaths: ["<rootDir>/node_modules"],
  testPathIgnorePatterns: ["/node_modules/", "/android/", "/ios/"],
};
