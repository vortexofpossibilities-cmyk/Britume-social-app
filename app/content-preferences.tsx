import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useAppTheme } from '../src/contexts/ThemeContext';
import { withThemeBackground } from '../src/components/ThemeScreen';
import { CONTENT_CATEGORIES, COUNTRY_OPTIONS, getDeviceCountry, loadContentPreferences, saveContentPreferences, type ContentPreferences } from '../src/lib/contentPreferences';

function ContentPreferencesScreen() {
  const { theme } = useAppTheme();
  const params = useLocalSearchParams<{ returnTo?: string }>();
  const [prefs, setPrefs] = useState<ContentPreferences | null>(null);
  const [countrySearch, setCountrySearch] = useState('');
  const [showCountries, setShowCountries] = useState(false);
  const [saving, setSaving] = useState(false);
  const styles = useMemo(() => makeStyles(theme), [theme]);

  useEffect(() => { void loadContentPreferences().then(setPrefs); }, []);

  const countries = useMemo(() => COUNTRY_OPTIONS.filter(item =>
    `${item.name} ${item.code}`.toLowerCase().includes(countrySearch.trim().toLowerCase())
  ), [countrySearch]);

  if (!prefs) return <View style={styles.center}><ActivityIndicator color={theme.cyan} /></View>;

  const chooseAllCountries = () => setPrefs({ ...prefs, countryCode: null, countryName: 'All countries', countrySource: 'all' });
  const chooseDeviceCountry = () => {
    const device = getDeviceCountry();
    setPrefs({ ...prefs, countryCode: device.code, countryName: device.name, countrySource: device.code ? 'device' : 'all' });
  };
  const chooseCountry = (code: string, name: string) => {
    setPrefs({ ...prefs, countryCode: code, countryName: name, countrySource: 'manual' });
    setShowCountries(false);
    setCountrySearch('');
  };
  const toggleCategory = (id: string) => {
    const next = prefs.categories.includes(id) ? prefs.categories.filter(x => x !== id) : [...prefs.categories, id];
    setPrefs({ ...prefs, categories: next });
  };
  const save = async () => {
    setSaving(true);
    try {
      await saveContentPreferences({ ...prefs, completed: true });
      if (params.returnTo === 'global-feed') router.replace('/global-feed');
      else if (params.returnTo === 'tabs') router.replace('/(tabs)' as never);
      else { Alert.alert('Preferences saved', 'Your Global Feed will use these choices.'); router.back(); }
    } catch {
      Alert.alert('Could not save', 'Please try again.');
    } finally { setSaving(false); }
  };

  return <View style={styles.screen}>
    <View style={styles.header}>
      <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={theme.text} /></Pressable>
      <View style={{ flex: 1 }}><Text style={styles.title}>Your content</Text><Text style={styles.subtitle}>Choose what appears in your BRITUME feed.</Text></View>
    </View>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.sectionTitle}>Choose your country</Text>
      <Text style={styles.helper}>We use your device's region setting as a starting point. You can change it anytime. BRITUME does not need your GPS location for this.</Text>
      <View style={styles.countryCard}>
        <View style={styles.countryTop}><Ionicons name="location-outline" size={20} color={theme.cyan} /><View style={{ flex: 1 }}><Text style={styles.countryName}>{prefs.countryName}</Text><Text style={styles.helperSmall}>{prefs.countrySource === 'device' ? 'Suggested from device region' : prefs.countrySource === 'all' ? 'Showing content from every country' : 'Selected by you'}</Text></View></View>
        <View style={styles.countryActions}>
          <Pressable onPress={chooseDeviceCountry} style={styles.secondaryButton}><Text style={styles.secondaryText}>Use device region</Text></Pressable>
          <Pressable onPress={chooseAllCountries} style={styles.secondaryButton}><Text style={styles.secondaryText}>All countries</Text></Pressable>
        </View>
        <Pressable onPress={() => setShowCountries(!showCountries)} style={styles.chooseButton}><Text style={styles.chooseText}>Choose a country manually</Text><Ionicons name={showCountries ? 'chevron-up' : 'chevron-down'} size={18} color={theme.cyan} /></Pressable>
        {showCountries && <View style={styles.countryPicker}><TextInput value={countrySearch} onChangeText={setCountrySearch} placeholder="Search countries" placeholderTextColor={theme.muted} style={styles.search} /><FlatList data={countries} keyExtractor={item => item.code} keyboardShouldPersistTaps="handled" style={{ maxHeight: 220 }} renderItem={({ item }) => <Pressable onPress={() => chooseCountry(item.code, item.name)} style={styles.countryOption}><Text style={styles.countryOptionText}>{item.name}</Text><Text style={styles.countryCode}>{item.code}</Text></Pressable>} ListEmptyComponent={<Text style={styles.helper}>No matching country in this list.</Text>} /></View>}
      </View>

      <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Your interests</Text><Pressable onPress={() => setPrefs({ ...prefs, categories: [] })}><Text style={styles.clearText}>Clear</Text></Pressable></View>
      <Text style={styles.helper}>{prefs.categories.length ? 'Only selected topics will be prioritised.' : 'All topics are included. Pick interests to personalise your feed.'}</Text>
      <View style={styles.categories}>{CONTENT_CATEGORIES.map(category => {
        const selected = prefs.categories.includes(category.id);
        return <Pressable key={category.id} onPress={() => toggleCategory(category.id)} style={[styles.category, selected && styles.categorySelected]}><Ionicons name={category.icon as any} size={18} color={selected ? '#fff' : theme.cyan} /><Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{category.label}</Text>{selected && <Ionicons name="checkmark-circle" size={16} color="#fff" />}</Pressable>;
      })}</View>
      <Pressable onPress={() => setPrefs({ ...prefs, categories: [] })} style={styles.allTopics}><Ionicons name="apps-outline" size={18} color={theme.cyan} /><Text style={styles.allTopicsText}>Show me everything</Text></Pressable>
      <Pressable onPress={() => void save()} disabled={saving} style={[styles.saveButton, saving && { opacity: 0.65 }]}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save my preferences</Text>}</Pressable>
      <Text style={styles.footnote}>These preferences guide content discovery. What is available still depends on connected providers and BRITUME posts.</Text>
    </ScrollView>
  </View>;
}

function makeStyles(theme: any) { return StyleSheet.create({
  screen:{flex:1,backgroundColor:theme.bg},header:{flexDirection:'row',alignItems:'center',padding:16,gap:12,borderBottomWidth:1,borderBottomColor:theme.border},back:{padding:5},title:{fontSize:21,fontWeight:'900',color:theme.text},subtitle:{fontSize:12,color:theme.muted,marginTop:3},content:{padding:16,paddingBottom:40},sectionTitle:{fontSize:17,fontWeight:'900',color:theme.text,marginBottom:7},helper:{fontSize:12,lineHeight:18,color:theme.muted,marginBottom:12},helperSmall:{fontSize:10,color:theme.muted,marginTop:3},countryCard:{padding:14,backgroundColor:theme.panel,borderRadius:16,borderWidth:1,borderColor:theme.border,marginBottom:24},countryTop:{flexDirection:'row',alignItems:'center',gap:10},countryName:{fontSize:16,fontWeight:'800',color:theme.text},countryActions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:14},secondaryButton:{paddingHorizontal:11,paddingVertical:9,borderRadius:10,backgroundColor:theme.bg,borderWidth:1,borderColor:theme.border},secondaryText:{fontSize:11,fontWeight:'700',color:theme.text},chooseButton:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingTop:14,marginTop:12,borderTopWidth:1,borderTopColor:theme.border},chooseText:{fontSize:12,fontWeight:'800',color:theme.cyan},countryPicker:{marginTop:12},search:{backgroundColor:theme.bg,borderRadius:10,padding:11,color:theme.text,borderWidth:1,borderColor:theme.border,marginBottom:8},countryOption:{paddingVertical:11,borderBottomWidth:1,borderBottomColor:theme.border,flexDirection:'row',justifyContent:'space-between'},countryOptionText:{fontSize:13,color:theme.text},countryCode:{fontSize:11,color:theme.muted},sectionHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},clearText:{color:theme.cyan,fontSize:12,fontWeight:'800'},categories:{flexDirection:'row',flexWrap:'wrap',gap:9,marginTop:8},category:{flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:11,paddingVertical:10,borderRadius:22,borderWidth:1,borderColor:theme.border,backgroundColor:theme.panel},categorySelected:{backgroundColor:theme.cyan,borderColor:theme.cyan},categoryText:{fontSize:12,fontWeight:'700',color:theme.text},categoryTextSelected:{color:'#fff'},allTopics:{flexDirection:'row',alignItems:'center',gap:9,marginTop:17,padding:12,borderRadius:12,backgroundColor:theme.panel},allTopicsText:{fontSize:13,fontWeight:'800',color:theme.text},saveButton:{marginTop:22,backgroundColor:theme.cyan,borderRadius:13,padding:15,alignItems:'center'},saveText:{fontSize:14,fontWeight:'900',color:'#fff'},footnote:{fontSize:10,lineHeight:15,color:theme.muted,textAlign:'center',marginTop:12},center:{flex:1,alignItems:'center',justifyContent:'center'}
}); }

export default withThemeBackground(ContentPreferencesScreen);
