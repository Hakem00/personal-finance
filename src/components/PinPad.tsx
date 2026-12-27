import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { LUXURY_THEME as T } from '../constants/luxury-theme';
import { PIN_LENGTH } from '../services/pin-lock';

interface PinPadProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  errorText?: string | null;
  active?: boolean;
}

const KEYS: Array<Array<string>> = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['clear', '0', 'back'],
];

export function PinPad({
  value,
  onChange,
  disabled = false,
  errorText = null,
  active = true,
}: PinPadProps) {
  useEffect(() => {
    if (!active || disabled || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      // Ignore shortcuts if user is typing inside an input/textarea
      const tag = (event.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') {
        return;
      }

      if (/^[0-9]$/.test(event.key)) {
        if (value.length < PIN_LENGTH) {
          event.preventDefault();
          onChange(value + event.key);
        }
      } else if (event.key === 'Backspace') {
        if (value.length > 0) {
          event.preventDefault();
          onChange(value.slice(0, -1));
        }
      } else if (event.key === 'Escape') {
        if (value.length > 0) {
          event.preventDefault();
          onChange('');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, disabled, onChange, value]);

  function handleKeyPress(key: string) {
    if (disabled) return;

    if (key === 'clear') {
      if (value.length > 0) onChange('');
      return;
    }

    if (key === 'back') {
      if (value.length > 0) onChange(value.slice(0, -1));
      return;
    }

    if (value.length < PIN_LENGTH) {
      onChange(value + key);
    }
  }

  return (
    <View style={styles.wrapper}>
      {/* 6 PIN Dots */}
      <View style={styles.dotsRow}>
        {Array.from({ length: PIN_LENGTH }).map((_, index) => {
          const filled = index < value.length;
          return (
            <View
              key={index}
              style={[
                styles.dot,
                filled && styles.dotFilled,
                !!errorText && styles.dotError,
              ]}
            />
          );
        })}
      </View>

      <View style={styles.errorSlot}>
        {!!errorText && <Text style={styles.errorText}>{errorText}</Text>}
      </View>

      {/* Numeric Keypad */}
      <View style={styles.keypad}>
        {KEYS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.keyRow}>
            {row.map((key) => {
              const isAction = key === 'clear' || key === 'back';
              const label =
                key === 'clear' ? 'ล้าง' : key === 'back' ? '⌫' : key;

              return (
                <Pressable
                  key={key}
                  disabled={disabled}
                  onPress={() => handleKeyPress(key)}
                  style={({ pressed }) => [
                    styles.keyButton,
                    isAction && styles.keyButtonAction,
                    pressed && !disabled && styles.keyButtonPressed,
                    disabled && styles.keyButtonDisabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    key === 'clear'
                      ? 'ล้างรหัส'
                      : key === 'back'
                        ? 'ลบตัวเลข'
                        : `เลข ${key}`
                  }
                >
                  <Text
                    style={[
                      styles.keyText,
                      key === 'clear' && styles.keyTextClear,
                      key === 'back' && styles.keyTextBack,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    width: '100%',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginTop: 6,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: T.goldLight,
    borderColor: T.goldLight,
  },
  dotError: {
    borderColor: T.negative,
  },
  errorSlot: {
    minHeight: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 14,
    paddingHorizontal: 12,
  },
  errorText: {
    color: T.negative,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  keypad: {
    width: '100%',
    maxWidth: 280,
    gap: 12,
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  keyButton: {
    flex: 1,
    aspectRatio: 1,
    maxHeight: 68,
    borderRadius: 999,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyButtonAction: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  keyButtonPressed: {
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    borderColor: 'rgba(212, 175, 55, 0.45)',
  },
  keyButtonDisabled: {
    opacity: 0.4,
  },
  keyText: {
    color: T.text,
    fontSize: 24,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  keyTextClear: {
    color: T.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  keyTextBack: {
    color: T.textSecondary,
    fontSize: 20,
  },
});
