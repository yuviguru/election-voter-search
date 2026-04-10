import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { theme } from '../theme';
import {
  ensureImagesDb,
  type BootstrapState,
} from '../imageBundleBootstrap';

interface Props {
  children: React.ReactNode;
}

/**
 * First-launch gate. Renders nothing useful until the images.db file
 * is verified to be in place. On the first run in production this
 * triggers the download flow with progress UI.
 */
export function ImageBundleGate({ children }: Props) {
  const [state, setState] = useState<BootstrapState>({ kind: 'checking' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    ensureImagesDb(s => {
      if (!cancelled) setState(s);
    }).catch(() => {
      // ensureImagesDb has already pushed an error state
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt(a => a + 1), []);

  if (state.kind === 'ready') {
    return <>{children}</>;
  }

  return (
    <View style={styles.outer}>
      <View style={styles.card}>
        {state.kind === 'checking' && (
          <>
            <ActivityIndicator color={theme.colors.primary} size="large" />
            <Text style={styles.title}>Preparing images</Text>
            <Text style={styles.subtitle}>
              Checking the local image bundle...
            </Text>
          </>
        )}

        {state.kind === 'downloading' && (
          <DownloadingView state={state} />
        )}

        {state.kind === 'error' && (
          <>
            <Text style={styles.errorEmoji}>!</Text>
            <Text style={styles.title}>Image download failed</Text>
            <Text style={styles.errorMessage}>{state.message}</Text>
            <Pressable onPress={retry} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

function DownloadingView({
  state,
}: {
  state: Extract<BootstrapState, { kind: 'downloading' }>;
}) {
  const { progress } = state;
  const pct = Math.round(progress.fraction * 100);
  const mbReceived = (progress.receivedBytes / (1024 * 1024)).toFixed(1);
  const mbTotal =
    progress.totalBytes > 0
      ? (progress.totalBytes / (1024 * 1024)).toFixed(1)
      : null;

  return (
    <>
      <ActivityIndicator color={theme.colors.primary} size="large" />
      <Text style={styles.title}>Downloading images</Text>
      <Text style={styles.subtitle}>
        First-time setup. This only happens once.
      </Text>
      <View style={styles.progressBar}>
        <View
          style={[
            styles.progressFill,
            { width: `${Math.max(2, pct)}%` },
          ]}
        />
      </View>
      <Text style={styles.progressText}>
        {mbTotal ? `${mbReceived} of ${mbTotal} MB` : `${mbReceived} MB`} ·{' '}
        {pct}%
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.xl,
    alignItems: 'center',
  },
  title: {
    marginTop: theme.spacing.md,
    fontSize: theme.font.lg,
    fontWeight: '700',
    color: theme.colors.text,
  },
  subtitle: {
    marginTop: theme.spacing.xs,
    fontSize: theme.font.sm,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  progressBar: {
    marginTop: theme.spacing.lg,
    width: '100%',
    height: 8,
    backgroundColor: theme.colors.bg,
    borderRadius: theme.radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.pill,
  },
  progressText: {
    marginTop: theme.spacing.sm,
    fontSize: theme.font.sm,
    color: theme.colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  errorEmoji: {
    fontSize: 36,
    fontWeight: '900',
    color: theme.colors.danger,
  },
  errorMessage: {
    marginTop: theme.spacing.md,
    fontSize: theme.font.sm,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: theme.spacing.lg,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
  },
  retryButtonText: {
    color: 'white',
    fontSize: theme.font.md,
    fontWeight: '700',
  },
});
