import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import type { Filters, SortKey } from '../types';

interface Props {
  filters: Filters;
  sort: SortKey;
  totalResults: number;
  onChangeFilters: (next: Filters) => void;
  onChangeSort: (next: SortKey) => void;
}

const GENDERS: Array<Filters['gender']> = ['All', 'Male', 'Female'];
const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'relevance', label: 'Relevance' },
  { key: 'name', label: 'Name' },
  { key: 'age', label: 'Age' },
  { key: 'serial_no', label: 'Serial' },
];

export function FilterBar({
  filters,
  sort,
  totalResults,
  onChangeFilters,
  onChangeSort,
}: Props) {
  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {GENDERS.map(g => (
          <Chip
            key={g}
            label={g}
            active={filters.gender === g}
            onPress={() => onChangeFilters({ ...filters, gender: g })}
          />
        ))}
        <View style={styles.divider} />
        {SORTS.map(s => (
          <Chip
            key={s.key}
            label={s.label}
            active={sort === s.key}
            onPress={() => onChangeSort(s.key)}
          />
        ))}
      </ScrollView>
      <Text style={styles.count}>
        {totalResults.toLocaleString()} result{totalResults === 1 ? '' : 's'}
      </Text>
    </View>
  );
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        pressed && styles.chipPressed,
      ]}
    >
      <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: theme.colors.bg,
    paddingBottom: theme.spacing.sm,
  },
  row: {
    paddingHorizontal: theme.spacing.lg,
    gap: theme.spacing.sm,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs + 2,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipPressed: {
    opacity: 0.7,
  },
  chipLabel: {
    fontSize: theme.font.sm,
    fontWeight: '500',
    color: theme.colors.text,
  },
  chipLabelActive: {
    color: 'white',
  },
  divider: {
    width: 1,
    height: 20,
    backgroundColor: theme.colors.border,
    marginHorizontal: theme.spacing.xs,
  },
  count: {
    marginTop: theme.spacing.xs,
    paddingHorizontal: theme.spacing.lg,
    fontSize: theme.font.xs,
    color: theme.colors.textMuted,
  },
});
