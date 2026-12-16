import React, { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAppTheme } from '../src/contexts/ThemeContext';
import { withThemeBackground } from '../src/components/ThemeScreen';

function GlobalSearchScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'web'|'images'|'videos'|'news'>('web');
  const search = async () => {
    const q = query.trim();
    if (!q) { Alert.alert('Enter a search', 'Type what you want to find anywhere on the internet.'); return; }
    const urls = {
      web: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
      images: `https://duckduckgo.com/?q=${encodeURIComponent(q)}&iax=images&ia=images`,
      videos: `https://duckduckgo.com/?q=${encodeURIComponent(q)}&iax=videos&ia=videos`,
      news: `https://duckduckgo.com/?q=${encodeURIComponent(q)}&iar=news&ia=news`,
    };
    try { await Linking.openURL(urls[kind]); } catch { Alert.alert('Could not open search', 'Please try again or check your internet connection.'); }
  };
  const categories: {id: typeof kind; label: string; icon: keyof typeof Ionicons.glyphMap}[] = [
    {id:'web',label:'All',icon:'globe-outline'},{id:'images',label:'Photos',icon:'image-outline'},{id:'videos',label:'Videos',icon:'play-circle-outline'},{id:'news',label:'News',icon:'newspaper-outline'}
  ];
  return <View style={styles.screen}>
    <View style={styles.header}><Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={23} color={theme.text}/></Pressable><Text style={styles.title}>Global Search</Text></View>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Search beyond BRITUME</Text><Text style={styles.subheading}>Find websites, photos, videos and news from across the public internet.</Text>
      <View style={styles.searchBox}><Ionicons name="search" size={21} color={theme.muted}/><TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => void search()} returnKeyType="search" placeholder="Search anything in the world..." placeholderTextColor={theme.muted} style={styles.input}/><Pressable onPress={() => setQuery('')}><Ionicons name="close-circle" size={19} color={theme.muted}/></Pressable></View>
      <View style={styles.tabs}>{categories.map(item => <Pressable key={item.id} onPress={() => setKind(item.id)} style={[styles.tab,kind===item.id&&styles.activeTab]}><Ionicons name={item.icon} size={17} color={kind===item.id?'#1877F2':theme.muted}/><Text style={[styles.tabText,kind===item.id&&styles.activeTabText]}>{item.label}</Text></Pressable>)}</View>
      <Pressable onPress={() => void search()} style={styles.searchButton}><Ionicons name="search" size={19} color="#FFFFFF"/><Text style={styles.searchButtonText}>Search the internet</Text></Pressable>
      <View style={styles.info}><Ionicons name="information-circle-outline" size={20} color="#1877F2"/><Text style={styles.infoText}>Internet results open through a public search provider. BRITUME does not copy or host those external photos, videos or articles. BRITUME member search is available separately in Discover.</Text></View>
    </ScrollView>
  </View>;
}
function makeStyles(t: ReturnType<typeof useAppTheme>['theme']) {return StyleSheet.create({screen:{flex:1,backgroundColor:t.bg},header:{height:58,flexDirection:'row',alignItems:'center',paddingHorizontal:14,backgroundColor:t.panel,borderBottomWidth:1,borderBottomColor:t.border,gap:12},back:{width:34,height:40,alignItems:'center',justifyContent:'center'},title:{fontSize:19,fontWeight:'800',color:t.text},content:{padding:17},heading:{fontSize:24,fontWeight:'900',color:t.text,marginTop:12},subheading:{fontSize:14,lineHeight:21,color:t.muted,marginTop:7,marginBottom:22},searchBox:{height:52,backgroundColor:t.panel,borderWidth:1,borderColor:t.border,borderRadius:28,paddingHorizontal:15,flexDirection:'row',alignItems:'center',gap:10},input:{flex:1,color:t.text,fontSize:15},tabs:{flexDirection:'row',gap:8,marginTop:17,marginBottom:18},tab:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:12,paddingVertical:10,borderRadius:22,backgroundColor:t.panel,borderWidth:1,borderColor:t.border},activeTab:{backgroundColor:'#E7F3FF',borderColor:'#C7E0FF'},tabText:{fontSize:13,fontWeight:'700',color:t.muted},activeTabText:{color:'#1877F2'},searchButton:{backgroundColor:'#1877F2',borderRadius:10,padding:15,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:9},searchButtonText:{fontSize:15,fontWeight:'800',color:'#FFFFFF'},info:{flexDirection:'row',gap:9,backgroundColor:t.panel,padding:13,borderRadius:12,marginTop:20,borderWidth:1,borderColor:t.border},infoText:{flex:1,color:t.muted,fontSize:12,lineHeight:18}})}
export default withThemeBackground(GlobalSearchScreen);
