// Lets the app import the shared contract straight from the monorepo source.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const shared = path.resolve(__dirname, '../../packages/shared/src');
const config = getDefaultConfig(__dirname);
config.watchFolders = [shared];
config.resolver.extraNodeModules = { '@cms/shared': shared };
// the shared source sits outside this folder, so its Babel helpers must still resolve from here
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
module.exports = config;
