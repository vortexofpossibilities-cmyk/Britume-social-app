import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAppTheme } from '../src/contexts/ThemeContext';
import { withThemeBackground } from '../src/components/ThemeScreen';

function InviteFriendsScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [sharing, setSharing] = useState(false);

  const shareInvite = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await Share.share({
        message: 'Join me on BRITUME! Find friends, share moments, watch videos and connect. Search for BRITUME in Google Play.',
        title: 'Join me on BRITUME',
      });
    } catch (error) {
      Alert.alert('Could not share invitation', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={23} color={theme.text} />
        </Pressable>
        <Text style={styles.title}>Invite friends</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}><Ionicons name="people" size={34} color="#FFFFFF" /></View>
          <Text style={styles.heading}>Bring your people to BRITUME</Text>
          <Text style={styles.subtitle}>Share an invitation through the apps already on your phone.</Text>
          <Pressable onPress={() => void shareInvite()} disabled={sharing} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, sharing && styles.disabled]}>
            <Ionicons name="share-social" size={19} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>{sharing ? 'Opening share options…' : 'Share an invitation'}</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Find people already on BRITUME</Text>
        <Pressable onPress={() => router.push('/(tabs)/discover' as never)} style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}>
          <View style={styles.actionIcon}><Ionicons name="search" size={22} color={theme.cyan} /></View>
          <View style={styles.actionCopy}>
            <Text style={styles.actionTitle}>Find friends</Text>
            <Text style={styles.actionDescription}>Search BRITUME members and send friend requests.</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.muted} />
        </Pressable>

        <View style={styles.note}>
          <Ionicons name="shield-checkmark-outline" size={19} color="#1877F2" />
          <Text style={styles.noteText}>Sharing uses your phone's standard share menu. BRITUME does not read your Facebook, Instagram, WhatsApp or TikTok contacts. Direct friend-list imports require each platform's approved integration.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function makeStyles(t: ReturnType<typeof useAppTheme>['theme']) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.bg },
    header: { height: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, backgroundColor: t.panel, borderBottomWidth: 1, borderBottomColor: t.border, gap: 12 },
    back: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 19, fontWeight: '800', color: t.text },
    content: { padding: 17, paddingBottom: 36 },
    hero: { backgroundColor: t.panel, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 22, alignItems: 'center', marginTop: 10 },
    heroIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: '#1877F2', alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
    heading: { fontSize: 23, lineHeight: 29, fontWeight: '900', color: t.text, textAlign: 'center' },
    subtitle: { fontSize: 14, lineHeight: 21, color: t.muted, textAlign: 'center', marginTop: 9, marginBottom: 20 },
    primaryButton: { backgroundColor: '#1877F2', borderRadius: 12, paddingHorizontal: 20, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, width: '100%' },
    primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
    pressed: { opacity: 0.78 },
    disabled: { opacity: 0.6 },
    sectionTitle: { color: t.text, fontSize: 17, fontWeight: '800', marginTop: 25, marginBottom: 11 },
    actionCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: t.panel, borderWidth: 1, borderColor: t.border, borderRadius: 14 },
    actionIcon: { width: 43, height: 43, borderRadius: 13, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' },
    actionCopy: { flex: 1 },
    actionTitle: { color: t.text, fontSize: 15, fontWeight: '800' },
    actionDescription: { color: t.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
    note: { flexDirection: 'row', gap: 9, padding: 13, backgroundColor: t.panel, borderRadius: 12, marginTop: 18, borderWidth: 1, borderColor: t.border },
    noteText: { flex: 1, color: t.muted, fontSize: 12, lineHeight: 18 },
  });
}

export default withThemeBackground(InviteFriendsScreen);
