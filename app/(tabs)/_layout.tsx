
import { Tabs } from 'expo-router';
import { Text } from 'react-native';

const COLORS = {
  card: '#060608',
  active: '#E5C158',
  inactive: '#6B6B76',
  border: '#1C1C24',
};

export default function TabLayout() {
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.active,
        tabBarInactiveTintColor: COLORS.inactive,
        tabBarStyle: {
          backgroundColor: COLORS.card,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: 78,
          paddingTop: 8,
          paddingBottom: 12,
        },
        tabBarItemStyle: {
          justifyContent: 'center',
          alignItems: 'center',
          paddingVertical: 2,
        },
        tabBarIconStyle: {
          height: 26,
          marginBottom: 2,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          lineHeight: 18,
          fontWeight: '600',
          letterSpacing: 0.1,
          paddingBottom: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'ภาพรวม',
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 21 }}>⌂</Text>
          ),
        }}
      />

      <Tabs.Screen
        name="transactions"
        options={{
          title: 'รายรับ-จ่าย',
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 21 }}>⇅</Text>
          ),
        }}
      />

      <Tabs.Screen
        name="finance"
        options={{
          title: 'การเงิน',
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 21 }}>฿</Text>
          ),
        }}
      />

      <Tabs.Screen
        name="life-notes"
        options={{
          title: 'บันทึกชีวิต',
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 21 }}>▤</Text>
          ),
        }}
      />

      <Tabs.Screen name="categories" options={{ href: null }} />
      <Tabs.Screen name="transaction-descriptions" options={{ href: null }} />
      <Tabs.Screen name="liabilities" options={{ href: null }} />
      <Tabs.Screen name="liability/[id]" options={{ href: null }} />
      <Tabs.Screen name="investments" options={{ href: null }} />
      <Tabs.Screen name="investment/[id]" options={{ href: null }} />
      <Tabs.Screen name="savings" options={{ href: null }} />
      <Tabs.Screen name="saving/[id]" options={{ href: null }} />
      <Tabs.Screen name="emergency-fund" options={{ href: null }} />
      <Tabs.Screen name="notes" options={{ href: null }} />
      <Tabs.Screen name="note-categories" options={{ href: null }} />
      <Tabs.Screen name="agile" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="backup" options={{ href: null }} />
      <Tabs.Screen name="two" options={{ href: null }} />
    </Tabs>
  );
}
