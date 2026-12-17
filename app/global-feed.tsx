import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useAppTheme } from '../src/contexts/ThemeContext';
import { withThemeBackground } from '../src/components/ThemeScreen';
import { fetchGlobalExternalContent, globalFeedConnection, type GlobalContentType, type GlobalFeedItem } from '../src/lib/globalFeed';
import { fetchPublicPosts, type FeedPost } from '../src/lib/posts';
import { loadContentPreferences, type ContentPreferences } from '../src/lib/contentPreferences';

type Filter = 'all' | GlobalContentType;
type Row = { kind: 'external'; id: string; item: GlobalFeedItem } | { kind: 'member'; id: string; post: FeedPost };

function DirectVideo({ uri, theme }: { uri: string; theme: any }) {
  const player = useVideoPlayer(uri, p => { p.loop = false; });
  return <VideoView player={player} style={{ width: '100%', height: 230, backgroundColor: '#000', borderRadius: 14 }} nativeControls contentFit="contain" allowsFullscreen />;
}

function GlobalFeedScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [filter, setFilter] = useState<Filter>('all');
  const [external, setExternal] = useState<GlobalFeedItem[]>([]);
  const [members, setMembers] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [preferences, setPreferences] = useState<ContentPreferences | null>(null);

  const load = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError('');
    const savedPreferences = await loadContentPreferences();
    setPreferences(savedPreferences);
    const [externalResult, memberResult] = await Promise.allSettled([
      fetchGlobalExternalContent({ countryCode: savedPreferences.countryCode, categories: savedPreferences.categories }), fetchPublicPosts(),
    ]);
    if (externalResult.status === 'fulfilled') setExternal(externalResult.value);
    else { setExternal([]); setError(externalResult.reason instanceof Error ? externalResult.reason.message : 'External feed could not load.'); }
    if (memberResult.status === 'fulfilled') setMembers(memberResult.value.filter(p => p.post_type !== 'reel'));
    else if (externalResult.status === 'rejected') setError('Connect the feed service and Supabase to load global content.');
    setLoading(false); setRefreshing(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const rows = useMemo<Row[]>(() => {
    const externalRows = external.filter(item => filter === 'all' || item.content_type === filter)
      .map(item => ({ kind: 'external' as const, id: `external-${item.id}`, item }));
    const memberRows = filter === 'all' || filter === 'post'
      ? members.map(post => ({ kind: 'member' as const, id: `member-${post.id}`, post })) : [];
    return [...externalRows, ...memberRows].sort((a, b) => {
      const da = a.kind === 'external' ? a.item.published_at : a.post.created_at;
      const db = b.kind === 'external' ? b.item.published_at : b.post.created_at;
      return new Date(db ?? 0).getTime() - new Date(da ?? 0).getTime();
    });
  }, [external, members, filter]);

  const openSource = async (url: string) => { try { await Linking.openURL(url); } catch { setError('Could not open this source link.'); } };

  const renderItem = ({ item }: { item: Row }) => {
    if (item.kind === 'member') {
      const post = item.post;
      return <View style={styles.card}>
        <View style={styles.sourceLine}><Ionicons name="people-circle-outline" size={20} color={theme.cyan} /><Text style={styles.source}>BRITUME member · {post.author?.display_name ?? post.author?.username ?? 'Member'}</Text><Text style={styles.tag}>BRITUME</Text></View>
        {!!post.content && <Text style={styles.body}>{post.content}</Text>}
        {post.media.map(media => media.media_type === 'video' ? <DirectVideo key={media.id} uri={media.url} theme={theme} /> : <Image key={media.id} source={{ uri: media.url }} style={styles.image} resizeMode="cover" />)}
        <Text style={styles.meta}>{new Date(post.created_at).toLocaleString()}</Text>
      </View>;
    }
    const content = item.item;
    const directVideo = content.content_type === 'video' && !!content.media_url && /\.(mp4|m3u8|mov)(\?|$)/i.test(content.media_url);
    return <View style={styles.card}>
      <View style={styles.sourceLine}><Ionicons name={content.content_type === 'video' ? 'videocam-outline' : content.content_type === 'news' ? 'newspaper-outline' : 'globe-outline'} size={20} color={theme.cyan} /><Text style={styles.source}>{content.source_name}</Text><Text style={styles.tag}>{content.content_type.toUpperCase()}</Text></View>
      <Text style={styles.title}>{content.title}</Text>
      {!!content.description && <Text style={styles.body}>{content.description}</Text>}
      {directVideo ? <DirectVideo uri={content.media_url!} theme={theme} /> : !!content.thumbnail_url && <Image source={{ uri: content.thumbnail_url }} style={styles.image} resizeMode="cover" />}
      <View style={styles.footer}><Text style={styles.meta}>{content.published_at ? new Date(content.published_at).toLocaleDateString() : 'External content'} · Source credited</Text><Pressable onPress={() => void openSource(content.embed_url ?? content.source_url)} style={styles.openButton}><Text style={styles.openText}>{content.content_type === 'video' ? 'Watch source' : 'Open source'}</Text><Ionicons name="open-outline" size={15} color="#fff" /></Pressable></View>
    </View>;
  };

  return <View style={styles.screen}>
    <View style={styles.header}><Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={theme.text} /></Pressable><View style={{ flex: 1 }}><Text style={styles.heading}>BRITUME Global</Text><Text style={styles.subheading}>Videos, public posts and news from connected sources</Text></View><Pressable onPress={() => void load(true)}><Ionicons name="refresh" size={21} color={theme.cyan} /></Pressable></View>
    <View style={styles.preferenceBar}><Text style={styles.preferenceText}>{preferences?.countryName ?? 'Your region'} · {preferences?.categories.length ? preferences.categories.join(', ') : 'All topics'}</Text><Pressable onPress={() => router.push('/content-preferences')}><Text style={styles.preferenceLink}>Edit</Text></Pressable></View>
    <View style={styles.filters}>{(['all','video','post','news'] as Filter[]).map(value => <Pressable key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.filterActive]}><Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{value === 'all' ? 'For you' : value === 'video' ? 'Videos' : value === 'post' ? 'Posts' : 'News'}</Text></Pressable>)}</View>
    {!!error && <View style={styles.notice}><Ionicons name="information-circle-outline" size={18} color={theme.cyan} /><Text style={styles.noticeText}>{error}</Text></View>}
    {loading ? <View style={styles.center}><ActivityIndicator color={theme.cyan} /><Text style={styles.meta}>Loading global feed…</Text></View> : rows.length === 0 ? <View style={styles.empty}><Ionicons name="earth-outline" size={42} color={theme.muted} /><Text style={styles.emptyTitle}>Your global feed is ready to connect</Text><Text style={styles.emptyText}>When you add approved provider APIs or populate the external_feed_items table, videos, public posts and news will appear here. BRITUME member posts will appear when Supabase is connected.</Text><Text style={styles.emptyText}>No external content is invented or copied without permission.</Text></View> : <FlatList data={rows} keyExtractor={item => item.id} renderItem={renderItem} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.cyan} />} />}
    <View style={styles.connection}><View style={[styles.dot, { backgroundColor: globalFeedConnection.endpointConfigured || globalFeedConnection.supabaseConfigured ? '#20A36A' : '#D99A28' }]} /><Text style={styles.connectionText}>{globalFeedConnection.endpointConfigured ? 'Feed API configured' : globalFeedConnection.supabaseConfigured ? 'Supabase connected · waiting for feed data' : 'Waiting for API / Supabase setup'}</Text></View>
  </View>;
}

function makeStyles(theme: any) { return StyleSheet.create({ screen:{flex:1,backgroundColor:theme.bg},header:{flexDirection:'row',alignItems:'center',paddingHorizontal:16,paddingTop:12,paddingBottom:12,gap:12},back:{padding:5},heading:{fontSize:21,fontWeight:'900',color:theme.text},subheading:{fontSize:11,color:theme.muted,marginTop:2},preferenceBar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingBottom:10},preferenceText:{fontSize:10,color:theme.muted,flex:1},preferenceLink:{fontSize:11,fontWeight:'900',color:theme.cyan,paddingHorizontal:8,paddingVertical:4},filters:{flexDirection:'row',gap:8,paddingHorizontal:14,paddingBottom:12},filter:{paddingHorizontal:15,paddingVertical:9,borderRadius:22,backgroundColor:theme.panel,borderWidth:1,borderColor:theme.border},filterActive:{backgroundColor:theme.cyan,borderColor:theme.cyan},filterText:{color:theme.text,fontWeight:'700',fontSize:12},filterTextActive:{color:'#fff'},list:{paddingHorizontal:12,paddingBottom:28},card:{backgroundColor:theme.panel,borderRadius:17,borderWidth:1,borderColor:theme.border,padding:13,marginBottom:12,gap:9},sourceLine:{flexDirection:'row',alignItems:'center',gap:7},source:{fontSize:12,fontWeight:'800',color:theme.text,flex:1},tag:{fontSize:9,fontWeight:'900',color:theme.cyan,backgroundColor:theme.bg,paddingHorizontal:8,paddingVertical:5,borderRadius:8},title:{fontSize:16,fontWeight:'900',color:theme.text},body:{fontSize:14,lineHeight:20,color:theme.text},image:{width:'100%',height:210,borderRadius:14,backgroundColor:theme.bg},meta:{fontSize:10,color:theme.muted},footer:{gap:9},openButton:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:6,backgroundColor:theme.cyan,paddingHorizontal:13,paddingVertical:9,borderRadius:10},openText:{color:'#fff',fontSize:12,fontWeight:'800'},notice:{marginHorizontal:14,marginBottom:10,padding:10,borderRadius:12,backgroundColor:theme.panel,flexDirection:'row',gap:8},noticeText:{color:theme.text,fontSize:11,flex:1},center:{flex:1,alignItems:'center',justifyContent:'center',gap:10},empty:{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:30,gap:12},emptyTitle:{fontSize:18,fontWeight:'900',color:theme.text,textAlign:'center'},emptyText:{fontSize:13,lineHeight:19,color:theme.muted,textAlign:'center'},connection:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,paddingVertical:9,borderTopWidth:1,borderTopColor:theme.border},dot:{width:7,height:7,borderRadius:4},connectionText:{fontSize:10,color:theme.muted}}); }

export default withThemeBackground(GlobalFeedScreen);
