import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor="#DDEFE1"
      iconColor={{ default: '#718478', selected: '#1B7A49' }}
      labelStyle={{ default: { color: '#718478' }, selected: { color: '#1B7A49' } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Overview</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="home" sf="house.fill" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Label>Activity</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="bar_chart" sf="chart.bar.fill" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="control">
        <NativeTabs.Trigger.Label>Control</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="settings_remote" sf="dot.radiowaves.left.and.right" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
