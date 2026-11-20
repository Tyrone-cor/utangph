const { existsSync } = require("node:fs");
const { resolve } = require("node:path");

module.exports = ({ config }) => {
    const file = process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
    const googleServicesFile = resolve(__dirname, file);
    return {
        ...config,
        android: {
            ...config.android,
            ...(existsSync(googleServicesFile) ? { googleServicesFile } : {}),
        },
    };
};
