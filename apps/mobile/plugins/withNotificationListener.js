const { withAndroidManifest } = require("@expo/config-plugins");

module.exports = function withNotificationListener(config) {
  return withAndroidManifest(config, (mod) => {
    const mainApplication = mod.modResults.manifest.application?.[0];
    if (!mainApplication) return mod;

    mainApplication.service = mainApplication.service || [];
    const serviceName =
      "com.lesimoes.androidnotificationlistener.RNAndroidNotificationListener";

    const exists = mainApplication.service.some(
      (s) => s.$?.["android:name"] === serviceName
    );

    if (!exists) {
      mainApplication.service.push({
        $: {
          "android:name": serviceName,
          "android:label": "#TheCash SMS Listener",
          "android:permission":
            "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE",
          "android:exported": "true",
        },
        "intent-filter": [
          {
            action: [
              {
                $: {
                  "android:name":
                    "android.service.notification.NotificationListenerService",
                },
              },
            ],
          },
        ],
      });
    }

    return mod;
  });
};