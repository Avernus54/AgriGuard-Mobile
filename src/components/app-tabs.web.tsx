import {
  Tabs,
  TabList,
  TabSlot,
  TabTrigger,
  TabTriggerSlotProps,
} from 'expo-router/ui';

import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

export default function AppTabs() {
  return (
    <Tabs>

      {/* Current screen */}
      <TabSlot style={styles.slot} />

      {/* Brand */}
      <View style={styles.brand}>
        <Text style={styles.brandMark}>◒</Text>
        <Text style={styles.brandName}>AgriGuard</Text>
      </View>

      {/* Navigation tabs */}
      <TabList asChild>
        <View style={styles.tabList}>

          <TabTrigger
            name="overview"
            href="/"
            asChild
          >
            <TabButton>
              Overview
            </TabButton>
          </TabTrigger>

          <TabTrigger
            name="activity"
            href="/explore"
            asChild
          >
            <TabButton>
              Activity
            </TabButton>
          </TabTrigger>

          <TabTrigger
            name="control"
            href="/control"
            asChild
          >
            <TabButton>
              Control
            </TabButton>
          </TabTrigger>

        </View>
      </TabList>

    </Tabs>
  );
}

function TabButton({
  children,
  isFocused,
  ...props
}: TabTriggerSlotProps) {
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [
        styles.tabButton,
        isFocused && styles.tabButtonFocused,
        pressed && styles.tabButtonPressed,
      ]}
    >
      <Text
        style={[
          styles.tabText,
          isFocused && styles.tabTextFocused,
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({

  slot: {
    height: '100%',
  },

  brand: {
    position: 'absolute',
    top: 23,
    left: 30,
    zIndex: 20,

    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  brandMark: {
    color: '#1B7A49',
    fontSize: 23,
    fontWeight: '700',
  },

  brandName: {
    color: '#1E5737',
    fontWeight: '800',
    fontSize: 14,
  },

  tabList: {
    position: 'absolute',
    top: 15,
    right: 15,

    zIndex: 10,

    padding: 8,

    flexDirection: 'row',
    gap: 4,

    backgroundColor: '#FFFFFFE8',

    borderWidth: 1,
    borderColor: '#E2ECE4',

    borderRadius: 20,

    shadowColor: '#31533D',
    shadowOpacity: 0.08,
    shadowOffset: {
      width: 0,
      height: 5,
    },
    shadowRadius: 13,
  },

  tabButton: {
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 12,
  },

  tabButtonFocused: {
    backgroundColor: '#E4F3E7',
  },

  tabButtonPressed: {
    opacity: 0.7,
  },

  tabText: {
    color: '#718478',
    fontSize: 12,
    fontWeight: '700',
  },

  tabTextFocused: {
    color: '#1B7A49',
  },
});