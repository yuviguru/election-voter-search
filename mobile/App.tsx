import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { theme } from './src/theme';
import { DEFAULT_FILTERS, getMeta, searchVoters } from './src/db';
import type { DbMeta } from './src/db';
import type { Filters, SortKey, Voter } from './src/types';
import { SearchBar } from './src/components/SearchBar';
import { FilterBar } from './src/components/FilterBar';
import { VoterCard } from './src/components/VoterCard';
import { ImageBundleGate } from './src/components/ImageBundleGate';

const PAGE_SIZE = 30;

export default function App() {
  const [meta, setMeta] = useState<DbMeta | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortKey>('relevance');

  const [voters, setVoters] = useState<Voter[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  // Initial DB warmup so the first query is fast
  useEffect(() => {
    getMeta()
      .then(setMeta)
      .catch(err => setBootError(String(err?.message ?? err)));
  }, []);

  // Re-run search whenever query / filters / sort change
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    searchVoters({ query, filters, sort, limit: PAGE_SIZE, offset: 0 })
      .then(result => {
        if (cancelled) return;
        setVoters(result.voters);
        setTotal(result.total);
        setHasMore(result.voters.length < result.total);
      })
      .catch(err => {
        if (!cancelled) {
          console.warn('search failed', err);
          setVoters([]);
          setTotal(0);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, filters, sort]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    try {
      const result = await searchVoters({
        query,
        filters,
        sort,
        limit: PAGE_SIZE,
        offset: voters.length,
      });
      setVoters(prev => [...prev, ...result.voters]);
      setHasMore(voters.length + result.voters.length < result.total);
    } catch (err) {
      console.warn('loadMore failed', err);
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore, query, filters, sort, voters.length]);

  const headerSubtitle = useMemo(() => {
    if (!meta) return 'Loading...';
    return `${meta.totalActive.toLocaleString()} voters in ${meta.partCount} part${meta.partCount === 1 ? '' : 's'}`;
  }, [meta]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <StatusBar barStyle="dark-content" backgroundColor={theme.colors.bg} />
        <ImageBundleGate>
          <View style={styles.header}>
            <Text style={styles.title}>Voter Search</Text>
            <Text style={styles.subtitle}>{headerSubtitle}</Text>
          </View>
          {bootError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>Failed to open database</Text>
            <Text style={styles.errorDetail}>{bootError}</Text>
          </View>
        ) : (
          <>
            <SearchBar onChange={setQuery} />
            <FilterBar
              filters={filters}
              sort={sort}
              totalResults={total}
              onChangeFilters={setFilters}
              onChangeSort={setSort}
            />
            <FlatList
              data={voters}
              keyExtractor={v => `${v.constituency_no}-${v.part_no}-${v.voter_id}`}
              renderItem={({ item }) => <VoterCard voter={item} />}
              contentContainerStyle={styles.list}
              onEndReached={loadMore}
              onEndReachedThreshold={0.5}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                loading ? null : (
                  <View style={styles.empty}>
                    <Text style={styles.emptyText}>
                      {query ? 'No voters match your search.' : 'Type to search.'}
                    </Text>
                  </View>
                )
              }
              ListFooterComponent={
                loading ? (
                  <View style={styles.footer}>
                    <ActivityIndicator color={theme.colors.primary} />
                  </View>
                ) : null
              }
              removeClippedSubviews
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
            />
          </>
        )}
        </ImageBundleGate>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
  },
  title: {
    fontSize: theme.font.xxl,
    fontWeight: '800',
    color: theme.colors.text,
  },
  subtitle: {
    fontSize: theme.font.sm,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  list: {
    paddingVertical: theme.spacing.sm,
    paddingBottom: theme.spacing.xl,
  },
  empty: {
    paddingTop: theme.spacing.xxl,
    alignItems: 'center',
  },
  emptyText: {
    color: theme.colors.textMuted,
    fontSize: theme.font.md,
  },
  footer: {
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
  },
  errorBox: {
    margin: theme.spacing.lg,
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.danger,
  },
  errorText: {
    fontSize: theme.font.md,
    fontWeight: '700',
    color: theme.colors.danger,
    marginBottom: theme.spacing.xs,
  },
  errorDetail: {
    fontSize: theme.font.sm,
    color: theme.colors.textMuted,
    fontFamily: 'monospace',
  },
});
