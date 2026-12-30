import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface SyncTransactionToggleProps {
  value: boolean;
  onChange: (next: boolean) => void;
  hint: string;
  disabled?: boolean;
}

export function SyncTransactionToggle({
  value,
  onChange,
  hint,
  disabled = false,
}: SyncTransactionToggleProps) {
  return (
    <Pressable
      onPress={() => {
        if (!disabled) onChange(!value);
      }}
      disabled={disabled}
      style={[
        styles.container,
        value && styles.containerActive,
        disabled && { opacity: 0.5 },
      ]}
    >
      <View style={[styles.checkbox, value && styles.checkboxActive]}>
        {value && <Text style={styles.checkmark}>✓</Text>}
      </View>

      <View style={styles.textWrap}>
        <Text style={styles.title}>บันทึกลงหน้ารายรับ-รายจ่ายอัตโนมัติ</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#111115',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  containerActive: {
    borderColor: 'rgba(232, 204, 111, 0.38)',
    backgroundColor: 'rgba(232, 204, 111, 0.07)',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#6B6B76',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxActive: {
    backgroundColor: '#E8CC6F',
    borderColor: '#E8CC6F',
  },
  checkmark: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 15,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: '#F5F5F7',
    fontSize: 12,
    fontWeight: '700',
  },
  hint: {
    color: '#8E8E98',
    fontSize: 11,
    lineHeight: 16,
  },
});
