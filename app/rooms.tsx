import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAppTheme } from '../src/contexts/ThemeContext';
import { supabase } from '../src/lib/supabase';
import { withThemeBackground } from '../src/components/ThemeScreen';

type Room = { id: string; name: string; description: string; created_by: string; visibility: 'public' | 'private'; member_count?: number };
type RoomMessage = { id: string; room_id: string; user_id: string; content: string; created_at: string; sender_name?: string };

function RoomsScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [message, setMessage] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomDescription, setRoomDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [myId, setMyId] = useState('');

  const loadRooms = useCallback(async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setRooms([]); return; }
      setMyId(auth.user.id);
      const { data, error } = await supabase.from('social_rooms')
        .select('id,name,description,created_by,visibility')
        .eq('visibility', 'public').order('created_at', { ascending: false }).limit(60);
      if (error) throw error;
      setRooms((data || []) as Room[]);
    } catch (e: any) {
      Alert.alert('Rooms unavailable', e?.message || 'Check your connection and database setup.');
    } finally { setLoading(false); }
  }, []);

  const loadMessages = useCallback(async (room: Room) => {
    if (!supabase) return;
    const { data, error } = await supabase.from('social_room_messages')
      .select('id,room_id,user_id,content,created_at').eq('room_id', room.id)
      .order('created_at', { ascending: true }).limit(100);
    if (error) { Alert.alert('Could not load room chat', error.message); return; }
    setMessages((data || []) as RoomMessage[]);
  }, []);

  useEffect(() => { void loadRooms(); }, [loadRooms]);
  useEffect(() => {
    if (!activeRoom || !supabase) return;
    void loadMessages(activeRoom);
    const channel = supabase.channel(`britume-room-${activeRoom.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'social_room_messages', filter: `room_id=eq.${activeRoom.id}` }, payload => {
        const next = payload.new as RoomMessage;
        setMessages(old => old.some(item => item.id === next.id) ? old : [...old, next]);
      }).subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [activeRoom, loadMessages]);

  const createRoom = async () => {
    const name = roomName.trim();
    if (!name) { Alert.alert('Add a room name', 'Give your room a name first.'); return; }
    if (!supabase || !myId) { Alert.alert('Sign in required', 'Sign in to create a BRITUME Room.'); return; }
    setCreating(true);
    try {
      const { data, error } = await supabase.from('social_rooms').insert({ name, description: roomDescription.trim(), created_by: myId, visibility: 'public' }).select('id,name,description,created_by,visibility').single();
      if (error) throw error;
      const room = data as Room;
      // The database trigger automatically adds the creator as room host.
      setRoomName(''); setRoomDescription('');
      setRooms(old => [room, ...old]); setActiveRoom(room);
    } catch (e: any) { Alert.alert('Could not create room', e?.message || 'Please try again.'); }
    finally { setCreating(false); }
  };

  const joinRoom = async (room: Room) => {
    if (!supabase || !myId) { Alert.alert('Sign in required', 'Sign in to join a room.'); return; }
    try {
      const { data: existing, error: lookupError } = await supabase.from('social_room_members').select('room_id').eq('room_id', room.id).eq('user_id', myId).maybeSingle();
      if (lookupError) throw lookupError;
      if (!existing) {
        const { error } = await supabase.from('social_room_members').insert({ room_id: room.id, user_id: myId, role: 'member' });
        if (error) throw error;
      }
      setActiveRoom(room);
    } catch (e: any) { Alert.alert('Could not join room', e?.message || 'Please try again.'); }
  };

  const sendMessage = async () => {
    const content = message.trim();
    if (!content || !activeRoom || !supabase || sending) return;
    setSending(true);
    try {
      const { data, error } = await supabase.from('social_room_messages').insert({ room_id: activeRoom.id, user_id: myId, content }).select('id,room_id,user_id,content,created_at').single();
      if (error) throw error;
      setMessages(old => old.some(item => item.id === data.id) ? old : [...old, data as RoomMessage]);
      setMessage('');
    } catch (e: any) { Alert.alert('Message not sent', e?.message || 'Please try again.'); }
    finally { setSending(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <Pressable onPress={() => activeRoom ? setActiveRoom(null) : router.back()} style={styles.back}><Ionicons name="arrow-back" size={23} color={theme.text} /></Pressable>
        <View style={{ flex: 1 }}><Text style={styles.title}>{activeRoom?.name || 'BRITUME Rooms'}</Text><Text style={styles.subtitle}>{activeRoom ? 'Room conversation' : 'Find people and talk together'}</Text></View>
        {activeRoom ? <View style={styles.liveTag}><View style={styles.liveDot}/><Text style={styles.liveText}>ROOM</Text></View> : null}
      </View>
      {activeRoom ? (
        <>
          <View style={styles.roomNotice}><Ionicons name="people" size={20} color={theme.blue}/><Text style={styles.noticeText}>Everyone can join the conversation. Voice and video calling need the BRITUME calling service to be connected before they can go live.</Text></View>
          <FlatList data={messages} keyExtractor={item => item.id} contentContainerStyle={styles.messageList} ListEmptyComponent={<Text style={styles.empty}>Say hello and start the conversation.</Text>} renderItem={({ item }) => <View style={[styles.bubble, item.user_id === myId ? styles.ownBubble : styles.otherBubble]}><Text style={[styles.messageText, item.user_id === myId ? styles.ownMessageText : styles.otherMessageText]}>{item.content}</Text><Text style={[styles.time, item.user_id === myId ? styles.ownTime : styles.otherTime]}>{new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text></View>} />
          <View style={styles.composer}><TextInput value={message} onChangeText={setMessage} placeholder="Write a message..." placeholderTextColor={theme.muted} style={styles.input} multiline/><Pressable onPress={() => void sendMessage()} disabled={!message.trim() || sending} style={styles.send}><Ionicons name="send" size={19} color="#FFFFFF"/></Pressable></View>
        </>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.createCard}>
            <Text style={styles.cardTitle}>Create a room</Text>
            <TextInput value={roomName} onChangeText={setRoomName} placeholder="Room name" placeholderTextColor={theme.muted} style={styles.field}/>
            <TextInput value={roomDescription} onChangeText={setRoomDescription} placeholder="What will people talk about? (optional)" placeholderTextColor={theme.muted} style={styles.field}/>
            <Pressable onPress={() => void createRoom()} disabled={creating} style={styles.primary}>{creating ? <ActivityIndicator color="#FFFFFF"/> : <><Ionicons name="add-circle-outline" size={19} color="#FFFFFF"/><Text style={styles.primaryText}>Create public room</Text></>}</Pressable>
          </View>
          <View style={styles.sectionRow}><Text style={styles.sectionTitle}>Discover rooms</Text><Pressable onPress={() => void loadRooms()}><Ionicons name="refresh" size={20} color={theme.blue}/></Pressable></View>
          {loading ? <ActivityIndicator color={theme.blue} style={{ marginTop: 25 }}/> : rooms.length === 0 ? <Text style={styles.empty}>No public rooms yet. Create the first one.</Text> : rooms.map(room => <View key={room.id} style={styles.roomCard}><View style={styles.roomIcon}><Ionicons name="people" size={24} color={theme.blue}/></View><View style={{ flex: 1 }}><Text style={styles.roomName}>{room.name}</Text><Text style={styles.roomDescription}>{room.description || 'A place to connect and talk.'}</Text></View><Pressable onPress={() => void joinRoom(room)} style={styles.join}><Text style={styles.joinText}>Join</Text></Pressable></View>)}
          <Text style={styles.disclaimer}>Text chat is connected to your BRITUME database. Live voice/video calling is not yet activated in this build; it requires WebRTC signalling and a TURN service.</Text>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

function makeStyles(t: ReturnType<typeof useAppTheme>['theme']) { return StyleSheet.create({
  screen:{flex:1,backgroundColor:t.bg}, header:{flexDirection:'row',alignItems:'center',padding:15,backgroundColor:t.panel,borderBottomWidth:1,borderBottomColor:t.border,gap:12}, back:{width:36,height:36,alignItems:'center',justifyContent:'center'},title:{fontSize:20,fontWeight:'800',color:t.text},subtitle:{fontSize:12,color:t.muted,marginTop:2},liveTag:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'#E7F3FF',paddingHorizontal:10,paddingVertical:6,borderRadius:20},liveDot:{width:7,height:7,borderRadius:5,backgroundColor:'#20B878'},liveText:{fontSize:10,fontWeight:'800',color:'#1877F2'},content:{padding:14,paddingBottom:40},createCard:{backgroundColor:t.panel,padding:15,borderRadius:14,borderWidth:1,borderColor:t.border,marginBottom:22},cardTitle:{fontSize:17,fontWeight:'800',color:t.text,marginBottom:12},field:{backgroundColor:t.bg,borderWidth:1,borderColor:t.border,borderRadius:10,paddingHorizontal:12,paddingVertical:11,color:t.text,marginBottom:10},primary:{backgroundColor:'#1877F2',padding:13,borderRadius:10,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8},primaryText:{color:'#FFFFFF',fontWeight:'800'},sectionRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12},sectionTitle:{fontSize:18,fontWeight:'800',color:t.text},roomCard:{flexDirection:'row',alignItems:'center',backgroundColor:t.panel,padding:13,borderRadius:13,borderWidth:1,borderColor:t.border,marginBottom:10,gap:11},roomIcon:{width:46,height:46,borderRadius:23,backgroundColor:'#E7F3FF',alignItems:'center',justifyContent:'center'},roomName:{fontWeight:'800',fontSize:15,color:t.text},roomDescription:{fontSize:12,color:t.muted,marginTop:3},join:{backgroundColor:'#E7F3FF',paddingHorizontal:14,paddingVertical:8,borderRadius:18},joinText:{color:'#1877F2',fontWeight:'800'},empty:{color:t.muted,textAlign:'center',padding:24},disclaimer:{fontSize:12,color:t.muted,lineHeight:18,marginTop:15},roomNotice:{flexDirection:'row',gap:9,alignItems:'center',padding:12,backgroundColor:t.panel,borderBottomWidth:1,borderBottomColor:t.border},noticeText:{flex:1,fontSize:12,color:t.muted,lineHeight:17},messageList:{padding:14,gap:9},bubble:{maxWidth:'82%',padding:11,borderRadius:14},ownBubble:{alignSelf:'flex-end',backgroundColor:'#1877F2'},otherBubble:{alignSelf:'flex-start',backgroundColor:t.panel,borderWidth:1,borderColor:t.border},messageText:{fontSize:15},ownMessageText:{color:'#FFFFFF'},otherMessageText:{color:t.text},time:{fontSize:10,marginTop:4,textAlign:'right'},ownTime:{color:'rgba(255,255,255,0.72)'},otherTime:{color:t.muted},composer:{flexDirection:'row',alignItems:'flex-end',padding:12,backgroundColor:t.panel,borderTopWidth:1,borderTopColor:t.border,gap:8},input:{flex:1,maxHeight:110,backgroundColor:t.bg,borderRadius:20,paddingHorizontal:15,paddingVertical:10,color:t.text,borderWidth:1,borderColor:t.border},send:{width:42,height:42,borderRadius:21,backgroundColor:'#1877F2',alignItems:'center',justifyContent:'center'}
}); }
export default withThemeBackground(RoomsScreen);
