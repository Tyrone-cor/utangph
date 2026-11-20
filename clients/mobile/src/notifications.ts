import * as Notifications from "expo-notifications";
export { disableNativePush, registerNativePush } from "./devicePush";

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});
