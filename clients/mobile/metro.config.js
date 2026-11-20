const { getDefaultConfig } = require("expo/metro-config");
const { withApiProxy } = require("./scripts/api-proxy.cjs");

const config = getDefaultConfig(__dirname);
const enhance = config.server.enhanceMiddleware;

config.server.enhanceMiddleware = (middleware, server) =>
    withApiProxy(enhance(middleware, server));

module.exports = config;
