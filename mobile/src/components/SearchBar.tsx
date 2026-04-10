import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { theme } from '../theme';

interface Props {
  onChange: (query: string) => void;
  placeholder?: string;
  debounceMs?: number;
}

/**
 * Debounced search input. Calls onChange (debounceMs) after the user stops
 * typing so we don't fire a SQL query on every keystroke.
 */
export function SearchBar({
  onChange,
  placeholder = 'Search by name, ID, house...',
  debounceMs = 180,
}: Props) {
  const [value, setValue] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      onChange(value);
    }, debounceMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [value, debounceMs, onChange]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.inputRow}>
        <Text style={styles.icon}>⌕</Text>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={setValue}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {value.length > 0 && (
          <Pressable onPress={() => setValue('')} hitSlop={10}>
            <Text style={styles.clear}>✕</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    backgroundColor: theme.colors.bg,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    height: 44,
  },
  icon: {
    fontSize: 20,
    color: theme.colors.textMuted,
    marginRight: theme.spacing.sm,
  },
  input: {
    flex: 1,
    fontSize: theme.font.md,
    color: theme.colors.text,
    paddingVertical: 0,
  },
  clear: {
    fontSize: 16,
    color: theme.colors.textMuted,
    paddingHorizontal: theme.spacing.xs,
  },
});
