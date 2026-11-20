const { existsSync, readFileSync } = require("node:fs");
const { resolve } = require("node:path");

function checkPushConfig({
    root = resolve(__dirname, ".."),
    env = process.env,
    platform = env.EAS_BUILD_PLATFORM || "android",
} = {}) {
    const app = JSON.parse(
        readFileSync(resolve(root, "app.json"), "utf8"),
    ).expo;
    const projectId =
        env.EXPO_PUBLIC_EAS_PROJECT_ID || app.extra?.eas?.projectId;
    if (
        !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(
            projectId || "",
        )
    )
        throw new Error(
            "Set extra.eas.projectId in app.json before building push notifications.",
        );
    if (platform === "ios")
        return "iOS push configuration is ready for signing. Configure an APNs key in EAS credentials.";
    if (platform !== "android")
        throw new Error(
            "Choose android or ios for the push configuration check.",
        );
    const file = resolve(
        root,
        env.GOOGLE_SERVICES_JSON || "google-services.json",
    );
    if (!existsSync(file))
        throw new Error(
            "Android push needs Firebase configuration. Download google-services.json for com.untangph.app into clients/mobile, or set the GOOGLE_SERVICES_JSON file variable in EAS. See clients/mobile/PUSH_SETUP.md.",
        );
    let google;
    try {
        google = JSON.parse(readFileSync(file, "utf8"));
    } catch {
        throw new Error(
            "The Firebase Android configuration must be valid JSON.",
        );
    }
    if (google.type === "service_account")
        throw new Error(
            "Use Firebase's Android google-services.json here. Upload the FCM v1 service-account private key only to EAS Credentials.",
        );
    if (
        !google.project_info?.project_number ||
        !google.client?.some(
            (client) =>
                client.client_info?.android_client_info?.package_name ===
                app.android.package,
        )
    )
        throw new Error(
            `The Firebase Android configuration must include package ${app.android.package} and its project number.`,
        );
    return "Android Firebase client configuration matches the app. The same Firebase project's FCM v1 key must be configured in EAS Credentials.";
}
module.exports = { checkPushConfig };
if (require.main === module) {
    try {
        console.log(
            checkPushConfig({
                platform:
                    process.argv[2] ||
                    process.env.EAS_BUILD_PLATFORM ||
                    "android",
            }),
        );
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
