import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import type { Voter } from '../types';
import { getImageDataUri } from '../images';

interface Props {
  voter: Voter;
}

/**
 * Each voter is rendered as the original scanned card image (text + photo).
 * While the image is loading from SQLite we show a lightweight text
 * skeleton so the row height stays stable and the list does not jump.
 */
export const VoterCard = React.memo(function VoterCard({ voter }: Props) {
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getImageDataUri(voter.voter_id)
      .then(u => {
        if (!cancelled) setUri(u);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [voter.voter_id]);

  return (
    <View style={styles.outer}>
      {uri ? (
        <Image
          source={{ uri }}
          style={styles.cardImage}
          resizeMode="contain"
          accessible
          accessibilityLabel={`Voter card for ${voter.name}`}
        />
      ) : (
        <TextSkeleton voter={voter} loading={!error && !uri} />
      )}
      {voter.is_active === 0 && (
        <View style={styles.deletedBadge}>
          <Text style={styles.deletedText}>DELETED</Text>
        </View>
      )}
    </View>
  );
});

function TextSkeleton({ voter, loading }: { voter: Voter; loading: boolean }) {
  return (
    <View style={styles.skeleton}>
      <View style={styles.skeletonHeader}>
        <Text style={styles.skeletonSerial}>{voter.serial_no}</Text>
        <Text style={styles.skeletonVoterId}>{voter.voter_id}</Text>
      </View>
      <Text style={styles.skeletonName}>{voter.name}</Text>
      {voter.relation_name ? (
        <Text style={styles.skeletonRel}>
          {voter.relation_type ?? ''}: {voter.relation_name}
        </Text>
      ) : null}
      <Text style={styles.skeletonMeta}>
        Age {voter.age} · {voter.gender}
        {voter.house_number ? ` · House ${voter.house_number}` : ''}
      </Text>
      {loading && (
        <ActivityIndicator
          style={styles.spinner}
          size="small"
          color={theme.colors.primary}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    marginHorizontal: theme.spacing.lg,
    marginVertical: theme.spacing.xs,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    aspectRatio: 296 / 115,
    backgroundColor: theme.colors.card,
  },
  skeleton: {
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    minHeight: 110,
    justifyContent: 'center',
  },
  skeletonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xs,
  },
  skeletonSerial: {
    fontSize: theme.font.sm,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  skeletonVoterId: {
    fontSize: theme.font.xs,
    color: theme.colors.textFaint,
    fontVariant: ['tabular-nums'],
  },
  skeletonName: {
    fontSize: theme.font.lg,
    fontWeight: '600',
    color: theme.colors.text,
  },
  skeletonRel: {
    fontSize: theme.font.sm,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  skeletonMeta: {
    fontSize: theme.font.xs,
    color: theme.colors.textMuted,
    marginTop: 4,
  },
  spinner: {
    position: 'absolute',
    right: theme.spacing.md,
    top: theme.spacing.md,
  },
  deletedBadge: {
    position: 'absolute',
    top: theme.spacing.sm,
    right: theme.spacing.sm,
    backgroundColor: theme.colors.danger,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
    borderRadius: theme.radius.sm,
    transform: [{ rotate: '-12deg' }],
  },
  deletedText: {
    color: 'white',
    fontSize: theme.font.xs,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
