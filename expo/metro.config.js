// Learn more https://docs.expo.io/guides/customizing-metro
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Assets are shared with the Flutter app, so they live outside this project.
config.watchFolders = [path.resolve(__dirname, "../assets")];

module.exports = withNativeWind(config, {
  input: "./global.css",
  inlineRem: false,
});
