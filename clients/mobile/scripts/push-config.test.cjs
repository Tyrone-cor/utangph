const { afterEach, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const {
    mkdtempSync,
    writeFileSync,
    unlinkSync,
    rmdirSync,
    existsSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { checkPushConfig } = require("./push-config.cjs");
let root;
const app = {
    expo: {
        extra: { eas: { projectId: "9134f6ba-64ca-4f73-aee5-032ecc3d0622" } },
        android: { package: "com.untangph.app" },
    },
};
beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "untangph-push-"));
    writeFileSync(join(root, "app.json"), JSON.stringify(app));
});
afterEach(() => {
    for (const file of ["app.json", "google-services.json", "eas-file.json"])
        if (existsSync(join(root, file))) unlinkSync(join(root, file));
    rmdirSync(root);
});
test("requires the matching Android Firebase client configuration", () => {
    assert.throws(
        () => checkPushConfig({ root, env: {} }),
        /google-services.json/,
    );
    writeFileSync(
        join(root, "google-services.json"),
        JSON.stringify({
            project_info: { project_number: "123" },
            client: [
                {
                    client_info: {
                        android_client_info: { package_name: "other.app" },
                    },
                },
            ],
        }),
    );
    assert.throws(
        () => checkPushConfig({ root, env: {} }),
        /must include package/,
    );
    writeFileSync(
        join(root, "google-services.json"),
        JSON.stringify({
            project_info: { project_number: "123" },
            client: [
                {
                    client_info: {
                        android_client_info: {
                            package_name: "com.untangph.app",
                        },
                    },
                },
            ],
        }),
    );
    assert.match(checkPushConfig({ root, env: {} }), /matches the app/);
});
test("accepts an EAS file environment variable and rejects a server private key", () => {
    const file = join(root, "eas-file.json");
    writeFileSync(
        file,
        JSON.stringify({ type: "service_account", private_key: "test-only" }),
    );
    assert.throws(
        () => checkPushConfig({ root, env: { GOOGLE_SERVICES_JSON: file } }),
        /only to EAS Credentials/,
    );
    writeFileSync(
        file,
        JSON.stringify({
            project_info: { project_number: "123" },
            client: [
                {
                    client_info: {
                        android_client_info: {
                            package_name: "com.untangph.app",
                        },
                    },
                },
            ],
        }),
    );
    assert.match(
        checkPushConfig({ root, env: { GOOGLE_SERVICES_JSON: file } }),
        /matches the app/,
    );
    const configure = require("../app.config.js");
    const old = process.env.GOOGLE_SERVICES_JSON;
    try {
        process.env.GOOGLE_SERVICES_JSON = file;
        assert.equal(
            configure({ config: app.expo }).android.googleServicesFile,
            file,
        );
    } finally {
        if (old === undefined) delete process.env.GOOGLE_SERVICES_JSON;
        else process.env.GOOGLE_SERVICES_JSON = old;
    }
});
test("keeps iOS signing separate from Android Firebase and rejects missing project identity", () => {
    assert.match(
        checkPushConfig({ root, env: {}, platform: "ios" }),
        /APNs key/,
    );
    writeFileSync(
        join(root, "app.json"),
        JSON.stringify({ expo: { android: { package: "com.untangph.app" } } }),
    );
    assert.throws(
        () => checkPushConfig({ root, env: {}, platform: "ios" }),
        /projectId/,
    );
});
