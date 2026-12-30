import { useRouter } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { LUXURY_THEME as T } from '../../src/constants/luxury-theme';

const menus = [
  {
    icon: '◈',
    title: 'หมวดหมู่ธุรกรรม',
    description: 'จัดการหมวดหมู่รายรับและรายจ่าย',
    route: '/categories',
    accent: T.goldLight,
  },
  {
    icon: '◧',
    title: 'หนี้สิน & ให้ยืมเงิน',
    description: 'จัดการหนี้ที่เราติดคนอื่น การให้ยืมเงิน และหลักฐานการชำระ',
    route: '/liabilities',
    accent: T.amber,
  },
  {
    icon: '◉',
    title: 'การลงทุน',
    description: 'จัดการหุ้น รับจำนำ ธุรกิจ อสังหาริมทรัพย์ และอื่น ๆ',
    route: '/investments',
    accent: T.info,
  },
  {
    icon: '◇',
    title: 'เงินออม',
    description: 'จัดการเป้าหมายเงินออมและประวัติการออม',
    route: '/savings',
    accent: T.violet,
  },
  {
    icon: '◌',
    title: 'กองทุนฉุกเฉิน',
    description: 'จัดการเงินกองทุนและเป้าหมายกองทุนฉุกเฉิน',
    route: '/emergency-fund',
    accent: T.positive,
  },
  {
    icon: '▤',
    title: 'คำอธิบายธุรกรรม',
    description: 'จัดการคำอธิบายรายรับและรายจ่าย',
    route: '/transaction-descriptions',
    accent: T.textSecondary,
  },
];

export default function FinanceScreen() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        

        <Text style={styles.title}>การเงิน</Text>
        <Text style={styles.subtitle}>
          จัดการหมวดหมู่ หนี้สิน การลงทุน เงินออม และกองทุนฉุกเฉิน
        </Text>

        <View style={styles.menuPanel}>
          {menus.map((menu, index) => (
            <Pressable
              key={menu.title}
              disabled={!menu.route}
              onPress={() => {
                if (menu.route) {
                  router.push(menu.route as never);
                }
              }}
              style={({ pressed }) => [
                styles.menuRow,
                index > 0 && styles.menuRowBorder,
                !menu.route && { opacity: 0.45 },
                pressed && styles.menuRowPressed,
              ]}
            >
              <View style={styles.menuIcon}>
                <Text style={[styles.menuIconText, { color: menu.accent }]}>
                  {menu.icon}
                </Text>
              </View>

              <View style={styles.menuBody}>
                <Text style={styles.menuTitle}>{menu.title}</Text>
                <Text style={styles.menuDescription}>{menu.description}</Text>
              </View>

              <Text style={styles.menuArrow}>›</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.footer}>
          ข้อมูลทางการเงินจัดเก็บภายในอุปกรณ์ของคุณ · Offline Personal Finance
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: T.bg,
  },
  content: {
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: '10%',
    paddingBottom: 48,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    marginBottom: 14,
  },
  backText: {
    color: T.goldLight,
    fontSize: 13,
    fontWeight: '600',
  },
  title: {
    color: T.text,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    color: T.textMuted,
    fontSize: 13,
    marginTop: 5,
    marginBottom: 24,
  },
  menuPanel: {
    backgroundColor: '#0B0B0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 24,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    gap: 14,
  },
  menuRowBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  menuRowPressed: {
    backgroundColor: '#131318',
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconText: {
    fontSize: 19,
    fontWeight: '600',
  },
  menuBody: {
    flex: 1,
  },
  menuTitle: {
    color: T.text,
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 3,
  },
  menuDescription: {
    color: T.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  menuArrow: {
    color: '#52525B',
    fontSize: 22,
  },
  footer: {
    color: '#52525B',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 28,
  },
});
