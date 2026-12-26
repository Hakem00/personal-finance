import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { LUXURY_THEME as T } from '../src/constants/luxury-theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'ไม่พบหน้านี้', headerShown: false }} />
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.code}>404</Text>
          <Text style={styles.title}>ไม่พบหน้าที่ต้องการ</Text>
          <Text style={styles.subtitle}>
            เส้นทางที่คุณเปิดอาจถูกย้ายหรือไม่มีอยู่ในระบบ
          </Text>

          <Link href="/" style={styles.link}>
            <Text style={styles.linkText}>‹ กลับไปหน้าภาพรวม</Text>
          </Link>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: T.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#0B0B0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
  },
  code: {
    color: T.goldLight,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 8,
  },
  title: {
    color: T.text,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: T.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  link: {
    marginTop: 22,
    backgroundColor: T.goldSoft,
    borderWidth: 1,
    borderColor: T.goldBorder,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '700',
    color: T.goldLight,
  },
});
