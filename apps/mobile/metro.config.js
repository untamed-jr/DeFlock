// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The bundled camera snapshot (assets/data/cameras.v1.camdata, ~7 MB of JSON) ships as a file
// asset and is read from disk at run time, so it never becomes part of the JS bundle.
config.resolver.assetExts.push('camdata');

module.exports = config;
