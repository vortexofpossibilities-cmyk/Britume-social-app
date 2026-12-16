import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, router } from 'expo-router';
import { Share } from 'react-native';
import { getDownloads, removeDownload, type DownloadedVideo } from '../src/lib/downloads';
import { withThemeBackground } from '../src/components/ThemeScreen';

function DownloadsScreen() {
  const [items, setItems] = useState<DownloadedVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    try { setItems(await getDownloads()); }
    catch (error: any) { Alert.alert('Downloads unavailable', error?.message || 'Could not load downloads.'); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const shareFile = async (item: DownloadedVideo) => {
    try { await Share.share({ title: item.title, message: `${item.title}\nSaved in BRITUME on this device: ${item.uri}` }); }
    catch (error: any) { Alert.alert('Could not share', error?.message || 'Please try again.'); }
  };
  const remove = (item: DownloadedVideo) => Alert.alert('Remove download?', 'This removes the saved copy from BRITUME on this device.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => { setBusyId(item.id); try { await removeDownload(item); await load(); } catch (error: any) { Alert.alert('Could not remove', error?.message || 'Please try again.'); } finally { setBusyId(''); } } },
  ]);

  return <View style={styles.screen}>
    <View style={styles.header}>
      <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={23} color="#172033" /></Pressable>
      <Text style={styles.heading}>Downloads</Text>
      <Pressable onPress={() => void load()} style={styles.back}><Ionicons name="refresh" size={21} color="#172033" /></Pressable>
    </View>
    {loading ? <View style={styles.center}><ActivityIndicator size="large" color="#1479D1" /></View> : items.length === 0 ? <View style={styles.center}>
      <Ionicons name="download-outline" size={56} color="#7C8CA3" />
      <Text style={styles.emptyTitle}>No downloads yet</Text>
      <Text style={styles.emptyText}>Videos you are allowed to download will appear here.</Text>
      <Pressable style={styles.primary} onPress={() => router.push('/reels' as never)}><Text style={styles.primaryText}>Explore videos</Text></Pressable>
    </View> : <FlatList data={items} keyExtractor={item => item.id} contentContainerStyle={styles.list} renderItem={({ item }) => <View style={styles.card}>
      <View style={styles.videoIcon}><Ionicons name="videocam" size={24} color="#1479D1" /></View>
      <View style={styles.details}><Text style={styles.itemTitle} numberOfLines={2}>{item.title}</Text><Text style={styles.date}>{new Date(item.downloadedAt).toLocaleDateString()}</Text><Text style={styles.pathNote}>Saved on this device</Text></View>
      <Pressable onPress={() => void shareFile(item)} style={styles.action} accessibilityLabel="Share downloaded video"><Ionicons name="share-social-outline" size={21} color="#1479D1" /></Pressable>
      <Pressable onPress={() => remove(item)} disabled={busyId === item.id} style={styles.action} accessibilityLabel="Remove download">{busyId === item.id ? <ActivityIndicator /> : <Ionicons name="trash-outline" size={21} color="#D04444" />}</Pressable>
    </View>} />}
  </View>;
}
const styles = StyleSheet.create({ screen:{flex:1,backgroundColor:'#F4F7FB'},header:{height:62,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:14,backgroundColor:'#FFFFFF',borderBottomWidth:1,borderBottomColor:'#E4EAF2'},back:{width:40,height:40,alignItems:'center',justifyContent:'center'},heading:{fontSize:19,fontWeight:'800',color:'#172033'},center:{flex:1,alignItems:'center',justifyContent:'center',padding:28},emptyTitle:{fontSize:19,fontWeight:'800',color:'#172033',marginTop:14},emptyText:{fontSize:14,color:'#68778C',textAlign:'center',marginTop:7,lineHeight:21},primary:{marginTop:18,backgroundColor:'#1479D1',paddingHorizontal:20,paddingVertical:12,borderRadius:12},primaryText:{color:'#FFFFFF',fontWeight:'700'},list:{padding:13},card:{flexDirection:'row',alignItems:'center',backgroundColor:'#FFFFFF',borderRadius:14,padding:12,marginBottom:10,borderWidth:1,borderColor:'#E4EAF2'},videoIcon:{width:48,height:48,borderRadius:12,backgroundColor:'#EAF4FF',alignItems:'center',justifyContent:'center'},details:{flex:1,marginLeft:11},itemTitle:{fontSize:14,fontWeight:'700',color:'#172033'},date:{fontSize:12,color:'#718096',marginTop:4},pathNote:{fontSize:11,color:'#718096',marginTop:2},action:{padding:9}});
export default withThemeBackground(DownloadsScreen);
