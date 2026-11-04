import { DarkTheme, DefaultTheme, Tabs, ThemeProvider } from "expo-router";
import { type ColorValue, Text, useColorScheme } from "react-native";

type TabIconProps = {
  color: ColorValue;
  symbol: string;
};

function TabIcon({ color, symbol }: TabIconProps) {
  return <Text style={{ color, fontSize: 18, fontWeight: "700" }}>{symbol}</Text>;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: "#1B7A49",
          tabBarInactiveTintColor: "#718478",
          tabBarStyle: {
            backgroundColor: "#FFFFFF",
            borderTopColor: "#E2ECE4",
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: "700" },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Overview",
            tabBarAccessibilityLabel: "Overview",
            tabBarIcon: ({ color }) => <TabIcon color={color} symbol="⌂" />,
          }}
        />
        <Tabs.Screen
          name="explore"
          options={{
            title: "Activity",
            tabBarAccessibilityLabel: "Activity",
            tabBarIcon: ({ color }) => <TabIcon color={color} symbol="◷" />,
          }}
        />
        <Tabs.Screen
          name="control"
          options={{
            title: "Control",
            tabBarAccessibilityLabel: "Control",
            tabBarIcon: ({ color }) => <TabIcon color={color} symbol="◒" />,
          }}
        />
        <Tabs.Screen
          name="wifi-setup"
          options={{
            href: null,
            headerShown: true,
            title: "Raspberry Pi Wi-Fi",
          }}
        />
      </Tabs>
    </ThemeProvider>
  );
}
