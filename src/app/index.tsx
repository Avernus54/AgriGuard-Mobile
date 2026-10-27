import { useCallback, useEffect, useState } from 'react';

import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import {
  registerForNotifications,
  sendNotification,
  sendBirdActivityNotification,
  sendLowMoistureNotification,
  sendLowBatteryNotification,
} from '../../utils/notifications';

import {
  fallbackOverview,
  loadFarmOverview,
} from '@/lib/agriguard-data';

import type {
  SoilNodeSummary,
} from '@/lib/agriguard-data';

import { supabase } from '@/lib/supabase';


// =====================================================
// AGRIGUARD COMBINED ALERT
// =====================================================

async function checkAgriGuardAlert(
  soilStatus: string,
  birdDetected: boolean,
  nodeNumber: number
) {
  if (soilStatus === 'Dry' && birdDetected === true) {
    await sendNotification(
      '⚠️ AgriGuard Alert',
      `Bird activity detected at Node ${nodeNumber} while the soil is Dry.`
    );
  }
}


// =====================================================
// OVERVIEW SCREEN
// =====================================================

export default function OverviewScreen() {

  // ===================================================
  // NOTIFICATION PERMISSION
  // ===================================================

  useEffect(() => {
    console.log('🔥 AGRIGUARD INDEX SCREEN LOADED');

    const setupNotifications = async () => {
      try {
        console.log('🔥 CALLING registerForNotifications');

        const granted = await registerForNotifications();

        console.log('🔥 Notification permission:', granted);
      } catch (error) {
        console.error(
          '❌ Notification registration error:',
          error
        );
      }
    };

    setupNotifications();
  }, []);


  // ===================================================
  // SUPABASE REALTIME SOIL MOISTURE
  // ===================================================

  useEffect(() => {
    console.log('🔵 Setting up soil moisture realtime...');

    const channel = supabase
      .channel('soil-moisture-notifications')

      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'soil_moisture',
        },

        async (payload) => {
          console.log('🟢 REALTIME EVENT RECEIVED!');
          console.log('📦 Event type:', payload.eventType);
          console.log('📦 Payload:', payload);

          // DELETE events don't have payload.new
          if (payload.eventType === 'DELETE') {
            console.log('🗑️ Soil moisture row deleted.');
            return;
          }

          const data = payload.new as any;

          if (!data) {
            console.log('⚠️ No new data received.');
            return;
          }

          const deviceId = data.device_id;

          const moistureLevel = Number(
            data.moisture_level
          );

          const batteryLevel = Number(
            data.battery_level
          );

          console.log('📡 Device:', deviceId);
          console.log(
            '🌱 Moisture:',
            moistureLevel
          );
          console.log(
            '🔋 Battery:',
            batteryLevel
          );


          // =============================================
          // LOW SOIL MOISTURE
          // =============================================

          if (moistureLevel < 20) {
            console.log(
              '🚨 LOW MOISTURE DETECTED!'
            );

            try {
              await sendLowMoistureNotification(
                deviceId,
                moistureLevel
              );

              console.log(
                '✅ Low moisture notification sent!'
              );
            } catch (error) {
              console.error(
                '❌ Low moisture notification failed:',
                error
              );
            }
          }


          // =============================================
          // LOW BATTERY
          // =============================================

          if (batteryLevel < 20) {
            console.log(
              '🔋 LOW BATTERY DETECTED!'
            );

            try {
              await sendLowBatteryNotification(
                deviceId,
                batteryLevel
              );

              console.log(
                '✅ Low battery notification sent!'
              );
            } catch (error) {
              console.error(
                '❌ Low battery notification failed:',
                error
              );
            }
          }
        }
      )

      .subscribe((status) => {
        console.log(
          '🔔 Realtime status:',
          status
        );
      });


    // ===============================================
    // CLEANUP
    // ===============================================

    return () => {
      console.log(
        '🔴 Removing realtime channel'
      );

      supabase.removeChannel(channel);
    };

  }, []);


  // ===================================================
  // FARM DATA
  // ===================================================

  const [refreshing, setRefreshing] =
    useState(false);

  const [overview, setOverview] =
    useState(fallbackOverview);

  const [connectionError, setConnectionError] =
    useState<string | null>(null);


  // ===================================================
  // REFRESH READINGS
  // ===================================================

  const refreshReadings = useCallback(
    async () => {
      setRefreshing(true);

      try {
        setOverview(
          await loadFarmOverview()
        );

        setConnectionError(null);

      } catch {
        setConnectionError(
          'Field data is currently unavailable.'
        );

      } finally {
        setRefreshing(false);
      }
    },
    []
  );


  // ===================================================
  // INITIAL DATA LOAD
  // ===================================================

  useEffect(() => {
    const refreshTimeout =
      setTimeout(
        () => void refreshReadings(),
        0
      );

    return () => {
      clearTimeout(refreshTimeout);
    };
  }, [refreshReadings]);


  // ===================================================
  // CALCULATIONS
  // ===================================================

  const moistureChange =
    overview.moistureTrend.length > 1
      ? overview.moistureTrend[
          overview.moistureTrend.length - 1
        ] -
        overview.moistureTrend[0]
      : 0;

  const connectedDeviceCount =
    overview.devices.filter(
      (device) =>
        device.status === 'Online'
    ).length;


  // ===================================================
  // UI
  // ===================================================

  return (
    <View style={styles.screen}>

      <StatusBar style="dark" />

      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={styles.safeArea}
      >

        <ScrollView
          contentContainerStyle={
            styles.content
          }
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshReadings}
              tintColor="#2A8A58"
            />
          }
        >

          {/* =========================================
              HEADER
          ========================================= */}

          <View style={styles.topRow}>

            <View>

              <Text style={styles.eyebrow}>
                AGRICULTURE MONITORING
              </Text>

              <Text style={styles.title}>
                Good morning, Farmer
              </Text>

              <Text style={styles.location}>
                San Isidro Field · Plot A
              </Text>

            </View>


            <View style={styles.profileBadge}>

              <Text
                style={
                  styles.profileInitial
                }
              >
                AG
              </Text>

            </View>

          </View>


          {/* =========================================
              LIVE DATA STATUS
          ========================================= */}

          <Pressable
            accessibilityRole="button"
            onPress={refreshReadings}
            style={styles.liveRow}
          >

            <View
              style={[
                styles.liveDot,
                !overview.hasLiveReadings &&
                  styles.waitingDot,
              ]}
            />

            <Text style={styles.liveText}>
              {overview.hasLiveReadings
                ? 'LIVE DATA'
                : 'WAITING FOR DATA'}
            </Text>

            <Text style={styles.updatedText}>
              {overview.lastRecordedAt
                ? `Updated ${formatRelativeTime(
                    overview.lastRecordedAt
                  )}`
                : 'Pull to refresh'}
            </Text>

            <Text style={styles.refreshSymbol}>
              ↻
            </Text>

          </Pressable>


          {/* =========================================
              CONNECTION ERROR
          ========================================= */}

          {connectionError && (
            <Text
              style={
                styles.connectionNotice
              }
            >
              {connectionError}
            </Text>
          )}


          {/* =========================================
              MAIN SOIL MOISTURE CARD
          ========================================= */}

          <View style={styles.moistureCard}>

            <View style={styles.cardTopRow}>

              <View>

                <Text style={styles.cardLabel}>
                  SOIL MOISTURE
                </Text>

                <Text
                  style={styles.cardCaption}
                >
                  {overview.nodeId}
                </Text>

              </View>


              <View
                style={
                  styles.dropletCircle
                }
              >

                <Text
                  style={styles.droplet}
                >
                  💧
                </Text>

              </View>

            </View>


            <View
              style={
                styles.moistureValueRow
              }
            >

              <Text
                style={
                  styles.moistureValue
                }
              >
                {overview.moisturePercent}
              </Text>

              <Text style={styles.percent}>
                %
              </Text>

              <View
                style={styles.idealPill}
              >

                <Text
                  style={styles.idealText}
                >
                  {overview.moisturePercent < 35
                    ? 'DRY'
                    : overview.moisturePercent <= 55
                      ? 'NORMAL'
                      : 'WET'}
                </Text>

              </View>

            </View>


            <View
              style={styles.progressTrack}
            >

              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(
                      Math.max(
                        overview.moisturePercent,
                        0
                      ),
                      100
                    )}%`,
                  },
                ]}
              />

              <View
                style={styles.idealRange}
              />

            </View>


            <View
              style={
                styles.progressLabels
              }
            >

              <Text
                style={
                  styles.progressLabel
                }
              >
                Dry
              </Text>

              <Text
                style={
                  styles.progressLabel
                }
              >
                Ideal range 35–55%
              </Text>

              <Text
                style={
                  styles.progressLabel
                }
              >
                Wet
              </Text>

            </View>

          </View>


          {/* =========================================
              SOIL NODES
          ========================================= */}

          <View
            style={styles.sectionHeader}
          >

            <Text
              style={styles.sectionTitle}
            >
              Soil Moisture Nodes
            </Text>

            <Text
              style={
                styles.sectionSubtext
              }
            >
              {overview.nodes.length} nodes
            </Text>

          </View>


          <View style={styles.nodeGrid}>

            {overview.nodes.map(
              (node) => (
                <SoilNodeCard
                  key={node.id}
                  node={node}
                />
              )
            )}

          </View>


          {/* =========================================
              STATUS CARDS
          ========================================= */}

          <View
            style={styles.statusGrid}
          >

            {overview.devices.map(
              (device) => (
                <StatusCard
                  key={device.id}
                  {...device}
                />
              )
            )}

          </View>


          {/* =========================================
              MOISTURE TREND
          ========================================= */}

          <View
            style={styles.sectionHeader}
          >

            <Text
              style={styles.sectionTitle}
            >
              Moisture trend
            </Text>

            <Text
              style={
                styles.sectionSubtext
              }
            >
              Last 24 hours
            </Text>

          </View>


          <View
            style={styles.trendCard}
          >

            <View
              style={styles.trendHeader}
            >

              <View>

                <Text
                  style={
                    styles.trendValue
                  }
                >
                  {overview.moisturePercent}%
                </Text>

                <Text
                  style={
                    styles.trendChange
                  }
                >
                  {moistureChange === 0
                    ? 'Stable since the first reading'
                    : `${
                        moistureChange > 0
                          ? '↑'
                          : '↓'
                      } ${Math.abs(
                        moistureChange
                      )}% across recent readings`}
                </Text>

              </View>

              <Text
                style={styles.trendNote}
              >
                Healthy
              </Text>

            </View>


            <View style={styles.chart}>

              {overview.moistureTrend.map(
                (value, index) => (
                  <View
                    key={`${value}-${index}`}
                    style={
                      styles.barGroup
                    }
                  >

                    <View
                      style={[
                        styles.bar,
                        {
                          height:
                            value * 1.2,
                        },
                      ]}
                    />

                    <Text
                      style={
                        styles.barLabel
                      }
                    >
                      {index % 2 === 0
                        ? `${index + 1}`
                        : ''}
                    </Text>

                  </View>
                )
              )}

            </View>


            <Text
              style={styles.chartFooter}
            >
              Recent readings
            </Text>

          </View>


          {/* =========================================
              FIELD TIP
          ========================================= */}

          <View
            style={styles.tipCard}
          >

            <View style={styles.tipIcon}>

              <Text
                style={styles.tipEmoji}
              >
                ☀
              </Text>

            </View>


            <View style={styles.tipCopy}>

              <Text
                style={styles.tipTitle}
              >
                Field tip
              </Text>

              <Text
                style={styles.tipText}
              >
                Moisture is stable. Check
                readings again after the
                afternoon heat.
              </Text>

            </View>

          </View>

        </ScrollView>


        <View
          style={{ margin: 20 }}
        />

      </SafeAreaView>

    </View>
  );
}


// =====================================================
// SOIL NODE CARD
// =====================================================

function SoilNodeCard({
  node,
}: {
  node: SoilNodeSummary;
}) {
  return (
    <View style={styles.nodeCard}>

      <View style={styles.nodeHeader}>

        <Text
          style={styles.nodeTitle}
        >
          {node.title}
        </Text>

        <View
          style={styles.nodeOnline}
        >

          <View
            style={
              styles.nodeOnlineDot
            }
          />

          <Text
            style={
              styles.nodeOnlineText
            }
          >
            LIVE
          </Text>

        </View>

      </View>


      <Text style={styles.nodeLabel}>
        SOIL MOISTURE
      </Text>


      <View
        style={
          styles.nodeMoistureRow
        }
      >

        <Text
          style={styles.nodeMoisture}
        >
          {node.moisturePercent}
        </Text>

        <Text
          style={styles.nodePercent}
        >
          %
        </Text>

        <View
          style={styles.nodeStatus}
        >

          <Text
            style={
              styles.nodeStatusText
            }
          >
            {node.moistureStatus}
          </Text>

        </View>

      </View>


      <View
        style={
          styles.nodeBatteryRow
        }
      >

        <Text
          style={styles.batteryIcon}
        >
          🔋
        </Text>

        <Text
          style={styles.batteryLabel}
        >
          Battery
        </Text>

        <Text
          style={styles.batteryValue}
        >
          {node.batteryLevel !== null
            ? `${node.batteryLevel}%`
            : '--'}
        </Text>

      </View>

    </View>
  );
}


// =====================================================
// STATUS CARD
// =====================================================

function StatusCard({
  icon,
  title,
  detail,
  status,
}: {
  id: string;
  icon: string;
  title: string;
  detail: string;
  status: string;
}) {
  return (
    <View
      style={styles.statusCard}
    >

      <View
        style={
          styles.statusCardTop
        }
      >

        <View
          style={
            styles.statusIconCircle
          }
        >

          <Text
            style={styles.statusIcon}
          >
            {icon}
          </Text>

        </View>

        <View
          style={
            styles.connectedDot
          }
        />

      </View>


      <Text
        style={styles.statusTitle}
      >
        {title}
      </Text>

      <Text
        style={styles.statusDetail}
      >
        {detail}
      </Text>

      <Text
        style={styles.statusValue}
      >
        {status}
      </Text>

    </View>
  );
}


// =====================================================
// FORMAT RELATIVE TIME
// =====================================================

function formatRelativeTime(
  timestamp: string
) {
  const minutes = Math.max(
    0,
    Math.round(
      (Date.now() -
        new Date(timestamp).getTime()) /
        60000
    )
  );

  if (minutes < 1) {
    return 'just now';
  }

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.round(
    minutes / 60
  );

  return `${hours} hr${
    hours === 1 ? '' : 's'
  } ago`;
}


// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({

  nodeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },

  nodeCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5ECE7',
  },

  nodeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  nodeTitle: {
    color: '#294233',
    fontSize: 13,
    fontWeight: '800',
  },

  nodeOnline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  nodeOnlineDot: {
    width: 7,
    height: 7,
    borderRadius: 7,
    backgroundColor: '#35B66B',
  },

  nodeOnlineText: {
    color: '#3C8A5C',
    fontSize: 8,
    fontWeight: '900',
  },

  nodeLabel: {
    color: '#8A998F',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 16,
  },

  nodeMoistureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
  },

  nodeMoisture: {
    color: '#187A49',
    fontSize: 32,
    fontWeight: '800',
  },

  nodePercent: {
    color: '#5F7568',
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 2,
  },

  nodeStatus: {
    backgroundColor: '#E7F5EA',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 4,
    marginLeft: 8,
  },

  nodeStatusText: {
    color: '#287A4E',
    fontSize: 8,
    fontWeight: '900',
  },

  nodeBatteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 15,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: '#EDF1EE',
  },

  batteryIcon: {
    fontSize: 13,
  },

  batteryLabel: {
    color: '#87958C',
    fontSize: 10,
    marginLeft: 5,
  },

  batteryValue: {
    color: '#287A4E',
    fontSize: 11,
    fontWeight: '800',
    marginLeft: 'auto',
  },

  screen: {
    flex: 1,
    backgroundColor: '#F5F8F4',
  },

  safeArea: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 22,
  },

  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  eyebrow: {
    color: '#5C8068',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },

  title: {
    color: '#173A28',
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.7,
    marginTop: 4,
  },

  location: {
    color: '#718478',
    fontSize: 13,
    marginTop: 5,
  },

  profileBadge: {
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DDEDE1',
    borderRadius: 15,
  },

  profileInitial: {
    color: '#25724B',
    fontSize: 13,
    fontWeight: '800',
  },

  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: -5,
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 7,
    backgroundColor: '#32B36C',
  },

  waitingDot: {
    backgroundColor: '#D7A337',
  },

  liveText: {
    color: '#318052',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },

  updatedText: {
    color: '#8B9A8F',
    fontSize: 11,
    marginLeft: 3,
  },

  refreshSymbol: {
    color: '#4B8060',
    fontSize: 18,
    marginLeft: 'auto',
    lineHeight: 20,
  },

  connectionNotice: {
    color: '#9A6D20',
    backgroundColor: '#FFF7E7',
    borderColor: '#F0DEB5',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 11,
    lineHeight: 16,
    marginTop: -12,
  },

  moistureCard: {
    padding: 22,
    backgroundColor: '#187A49',
    borderRadius: 26,
    shadowColor: '#0B4226',
    shadowOpacity: 0.18,
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowRadius: 18,
    elevation: 6,
  },

  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  cardLabel: {
    color: '#D5F4DF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
  },

  cardCaption: {
    color: '#AFD7BC',
    fontSize: 12,
    marginTop: 5,
  },

  dropletCircle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#399362',
    alignItems: 'center',
    justifyContent: 'center',
  },

  droplet: {
    fontSize: 19,
  },

  moistureValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 22,
  },

  moistureValue: {
    color: '#FFFFFF',
    fontSize: 62,
    fontWeight: '800',
    letterSpacing: -3,
  },

  percent: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
    marginLeft: 3,
  },

  idealPill: {
    backgroundColor: '#C7F2CE',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
    marginLeft: 13,
  },

  idealText: {
    color: '#197445',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  moistureMessage: {
    color: '#D5F4DF',
    fontSize: 13,
    marginTop: 2,
  },

  progressTrack: {
    height: 8,
    borderRadius: 8,
    backgroundColor: '#5AA174',
    marginTop: 25,
    overflow: 'hidden',
  },

  progressFill: {
    height: '100%',
    width: '48%',
    backgroundColor: '#D4F5D6',
    borderRadius: 8,
  },

  idealRange: {
    position: 'absolute',
    height: '100%',
    width: '23%',
    left: '40%',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#F4FFF4',
  },

  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 7,
  },

  progressLabel: {
    color: '#B9DEBE',
    fontSize: 10,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: -11,
  },

  sectionTitle: {
    color: '#1D3A29',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },

  sectionSubtext: {
    color: '#849287',
    fontSize: 11,
  },

  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },

  statusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    width: '48.5%',
    minHeight: 146,
    borderWidth: 1,
    borderColor: '#E8EEE8',
  },

  statusCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 13,
  },

  statusIconCircle: {
    height: 32,
    width: 32,
    borderRadius: 11,
    backgroundColor: '#EEF7EF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  statusIcon: {
    color: '#287A4E',
    fontSize: 19,
    fontWeight: '700',
  },

  connectedDot: {
    width: 8,
    height: 8,
    backgroundColor: '#51B879',
    borderRadius: 8,
  },

  statusTitle: {
    color: '#294233',
    fontSize: 12,
    fontWeight: '800',
  },

  statusDetail: {
    color: '#85958A',
    fontSize: 11,
    marginTop: 4,
  },

  statusValue: {
    color: '#348258',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 'auto',
  },

  trendCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 17,
    borderWidth: 1,
    borderColor: '#E8EEE8',
  },

  trendHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },

  trendValue: {
    color: '#234333',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },

  trendChange: {
    color: '#428561',
    fontSize: 11,
    marginTop: 2,
  },

  trendNote: {
    color: '#2B8954',
    fontSize: 11,
    fontWeight: '800',
    backgroundColor: '#E6F5E9',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
  },

  chart: {
    height: 95,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EEE8',
  },

  barGroup: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    flex: 1,
    height: '100%',
  },

  bar: {
    width: 16,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: '#87C99A',
  },

  barLabel: {
    color: '#97A59B',
    fontSize: 9,
    position: 'absolute',
    bottom: -20,
  },

  chartFooter: {
    color: '#98A49B',
    fontSize: 10,
    marginTop: 28,
    textAlign: 'right',
  },

  tipCard: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    padding: 15,
    borderRadius: 17,
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#F6E9C6',
  },

  tipIcon: {
    backgroundColor: '#FFE9AD',
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  tipEmoji: {
    color: '#B98213',
    fontSize: 17,
  },

  tipCopy: {
    flex: 1,
  },

  tipTitle: {
    color: '#735A21',
    fontSize: 12,
    fontWeight: '800',
  },

  tipText: {
    color: '#8A753E',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },

});