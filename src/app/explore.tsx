import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { ActivityItem, loadActivity } from '@/lib/agriguard-data';

export default function ActivityScreen() {
  const [activityItems, setActivityItems] = useState<ActivityItem[]>([]);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const refreshActivity = useCallback(async () => {
    try {
      setActivityItems(await loadActivity());
      setConnectionError(null);
    } catch {
      setConnectionError('Activity data is currently unavailable.');
    }
  }, []);

  useEffect(() => {
    const refreshTimeout = setTimeout(() => void refreshActivity(), 0);
    return () => {
      clearTimeout(refreshTimeout);
    };
  }, [refreshActivity]);

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.eyebrow}>AGRICULTURE MONITORING</Text>
          <Text style={styles.title}>Activity</Text>
          <Text style={styles.subtitle}>A clear record of your field’s latest updates.</Text>

          <View style={styles.healthCard}>
            <View style={styles.healthIcon}><Text style={styles.healthIconText}>✓</Text></View>
            <View style={styles.healthCopy}>
              <Text style={styles.healthTitle}>System health: Excellent</Text>
              <Text style={styles.healthText}>All connected devices are reporting normally.</Text>
            </View>
          </View>

          {connectionError && <Text style={styles.connectionNotice}>{connectionError}</Text>}

          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Today</Text>
            <Text style={styles.sectionCount}>{activityItems.length} updates</Text>
          </View>

          <View style={styles.timeline}>
            {activityItems.map((item, index) => (
              <View key={item.id} style={styles.activityRow}>
                <View style={styles.timelineColumn}>
                  <View style={[styles.activityIcon, { backgroundColor: item.tone }]}>
                    <Text style={[styles.activityIconText, { color: item.iconTone }]}>{item.icon}</Text>
                  </View>
                  {index < activityItems.length - 1 && <View style={styles.connector} />}
                </View>
                <View style={styles.activityContent}>
                  <View style={styles.activityTitleRow}>
                    <Text style={styles.activityTitle}>{item.title}</Text>
                    <Text style={styles.activityTime}>{formatRelativeTime(item.timestamp)}</Text>
                  </View>
                  <Text style={styles.activityBody}>{item.body}</Text>
                </View>
              </View>
            ))}
            {!connectionError && activityItems.length === 0 && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateTitle}>No field activity yet</Text>
                <Text style={styles.emptyStateText}>New readings and Raspberry Pi notifications will appear here.</Text>
              </View>
            )}
          </View>

          <View style={styles.noteCard}>
            <Text style={styles.noteTitle}>About your activity log</Text>
            <Text style={styles.noteText}>
              This log will show sensor readings and field notifications as they are added.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F5F8F4' },
  safeArea: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 32 },
  eyebrow: { color: '#5C8068', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: '#173A28', fontSize: 29, fontWeight: '800', letterSpacing: -0.7, marginTop: 6 },
  subtitle: { color: '#74857A', fontSize: 13, lineHeight: 19, marginTop: 5 },
  healthCard: { flexDirection: 'row', backgroundColor: '#E5F5E9', borderColor: '#D2EED9', borderWidth: 1, padding: 16, borderRadius: 18, marginTop: 25, gap: 12, alignItems: 'center' },
  healthIcon: { height: 35, width: 35, borderRadius: 13, backgroundColor: '#2A9259', alignItems: 'center', justifyContent: 'center' },
  healthIconText: { color: '#FFFFFF', fontWeight: '900', fontSize: 17 },
  healthCopy: { flex: 1 },
  healthTitle: { color: '#1E6139', fontSize: 13, fontWeight: '800' },
  healthText: { color: '#4B7B5B', fontSize: 12, marginTop: 3 },
  connectionNotice: { color: '#9A6D20', backgroundColor: '#FFF7E7', borderColor: '#F0DEB5', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 11, lineHeight: 16, marginTop: 15 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 30, marginBottom: 17 },
  sectionTitle: { color: '#203D2B', fontSize: 17, fontWeight: '800' },
  sectionCount: { color: '#89978E', fontSize: 11 },
  timeline: { gap: 0 },
  activityRow: { flexDirection: 'row', minHeight: 94 },
  timelineColumn: { width: 48, alignItems: 'center' },
  activityIcon: { height: 34, width: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  activityIconText: { fontWeight: '900', fontSize: 16 },
  connector: { width: 1, flex: 1, backgroundColor: '#DDE7DF', marginVertical: 6 },
  activityContent: { flex: 1, paddingBottom: 15 },
  activityTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  activityTitle: { flex: 1, color: '#294233', fontSize: 13, fontWeight: '800' },
  activityTime: { color: '#96A197', fontSize: 10 },
  activityBody: { color: '#718177', fontSize: 12, lineHeight: 17, marginTop: 5 },
  emptyState: { backgroundColor: '#FFFFFF', borderRadius: 17, borderWidth: 1, borderColor: '#E7EEE8', padding: 18, marginLeft: 48 },
  emptyStateTitle: { color: '#355141', fontSize: 13, fontWeight: '800' },
  emptyStateText: { color: '#718177', fontSize: 12, lineHeight: 18, marginTop: 5 },
  noteCard: { padding: 16, marginTop: 5, backgroundColor: '#FFFFFF', borderRadius: 17, borderWidth: 1, borderColor: '#E7EEE8' },
  noteTitle: { color: '#355141', fontSize: 12, fontWeight: '800' },
  noteText: { color: '#718177', fontSize: 12, lineHeight: 18, marginTop: 6 },
});

function formatRelativeTime(timestamp: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(timestamp).getTime()) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} hr${hours === 1 ? '' : 's'} ago`;
}
