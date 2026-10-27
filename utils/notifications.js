import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// =====================================================
// NOTIFICATION DISPLAY SETTINGS
// =====================================================

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});


// =====================================================
// REGISTER NOTIFICATIONS
// =====================================================

export async function registerForNotifications() {
  console.log('🔔 Registering notifications...');

  // Android notification channel
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(
      'agriguard-alerts',
      {
        name: 'AgriGuard Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        sound: 'null',
        enableVibrate: true,
        showBadge: true,
      }
    );

    console.log('🔔 Android notification channel created');
  }

  const { status: existingStatus } =
    await Notifications.getPermissionsAsync();

  console.log(
    '🔔 Existing notification permission:',
    existingStatus
  );

  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } =
      await Notifications.requestPermissionsAsync();

    finalStatus = status;

    console.log(
      '🔔 Requested notification permission:',
      finalStatus
    );
  }

  if (finalStatus !== 'granted') {
    console.log(
      '❌ Notification permission DENIED'
    );

    return false;
  }

  console.log(
    '✅ Notification permission GRANTED'
  );

  return true;
}


// =====================================================
// SEND NOTIFICATION
// =====================================================

export async function sendNotification(
  title,
  body
) {
  console.log('📢 Sending notification...');
  console.log('Title:', title);
  console.log('Body:', body);

  try {
    const notificationId =
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: 'default',
          ...(Platform.OS === 'android'
            ? {
                channelId: 'agriguard-alerts-v2',
              }
            : {}),
        },
        trigger: null,
      });

    console.log(
      '✅ Notification scheduled:',
      notificationId
    );

    return notificationId;

  } catch (error) {
    console.error(
      '❌ Notification error:',
      error
    );

    throw error;
  }
}


// =====================================================
// BIRD ACTIVITY
// =====================================================

export async function sendBirdActivityNotification(
  nodeNumber
) {
  await sendNotification(
    '🐦 Bird Activity Detected',
    `Bird activity has been detected at Node ${nodeNumber}. Please check the field.`
  );
}


// =====================================================
// LOW SOIL MOISTURE
// =====================================================

export async function sendLowMoistureNotification(
  deviceId,
  moistureLevel
) {
  await sendNotification(
    '🌱 Low Soil Moisture',
    `${deviceId} has low soil moisture (${moistureLevel}%). Please check the field.`
  );
}


// =====================================================
// LOW BATTERY
// =====================================================

export async function sendLowBatteryNotification(
  deviceId,
  batteryLevel
) {
  await sendNotification(
    '🔋 Low Battery',
    `${deviceId} battery is low (${batteryLevel}%). Please check the device.`
  );
}