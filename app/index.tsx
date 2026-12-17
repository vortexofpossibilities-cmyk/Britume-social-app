import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/auth/AuthProvider';
import { supabaseConfigured } from '../src/lib/supabase';
import { theme } from '../src/lib/theme';
import { loadContentPreferences } from '../src/lib/contentPreferences';

import { withThemeBackground } from '../src/components/ThemeScreen';

function Index() {
  const { session, loading } = useAuth();
  const [checkingPreferences, setCheckingPreferences] = useState(true);
  const [preferencesChecked, setPreferencesChecked] = useState(false);
  const [needsPreferences, setNeedsPreferences] = useState(false);
  useEffect(() => {
    let active = true;
    if (session && !loading) {
      setCheckingPreferences(true);
      void loadContentPreferences().then(value => {
        if (active) setNeedsPreferences(!value.completed);
      }).finally(() => { if (active) { setCheckingPreferences(false); setPreferencesChecked(true); } });
    } else if (!session && !loading) {
      setCheckingPreferences(false);
      setPreferencesChecked(true);
    }
    return () => { active = false; };
  }, [session, loading]);
  if (!supabaseConfigured) return <Redirect href="/setup" />;
  if (loading || (session && (!preferencesChecked || checkingPreferences))) return <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={theme.cyan} size="large" /></View>;
  if (session && needsPreferences) return <Redirect href={{ pathname: '/content-preferences', params: { returnTo: 'tabs' } }} />;
  return <Redirect href={session ? '/(tabs)' : '/(auth)/sign-in'} />;
}

export default withThemeBackground(Index);
