const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const website = path.resolve(__dirname, "../website");

// the site's react-free files are imported as they are (@/ in tsconfig.json), so a changed
// api type fails this app's type check too. only these folders: watching all of website/
// would crawl its node_modules
config.watchFolders = [...(config.watchFolders ?? []), ...["app", "components", "lib"].map((dir) => path.join(website, dir))];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];

module.exports = config;
