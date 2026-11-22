const { resolve } = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withApiProxy } = require("./scripts/api-proxy.cjs");

const config = getDefaultConfig(__dirname);
// Shared source is outside the workspace packages Expo watches automatically.
config.watchFolders = [
    ...new Set([...config.watchFolders, resolve(__dirname, "../shared")]),
];
const enhance = config.server.enhanceMiddleware;

config.server.enhanceMiddleware = (middleware, server) =>
    withApiProxy(enhance(middleware, server));

module.exports = config;
