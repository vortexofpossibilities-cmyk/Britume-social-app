import React, { useCallback, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView,
  Modal, Platform, Pressable, RefreshControl, ScrollView, Share,
  StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { VideoView, useVideoPlayer } from 'expo-video';

import {
  fetchPublicPosts, fetchPostInteractions, fetchCommentsForPost,
  createComment, toggleLike, toggleSave, type FeedPost, type PostComment,
} from '../../src/lib/posts';

import {
  fetchPostRestrictions, hidePost, reportPost, blockUser,
  proposePost, deleteOwnPost,
} from '../../src/lib/postModeration';

import {
  fetchCommunities, joinCommunity, leaveCommunity, type Community,
} from '../../src/lib/communities';

import { supabase } from '../../src/lib/supabase';
import { ClayLogo } from '../../src/components/ClayUI';
import { useAppTheme } from '../../src/contexts/ThemeContext';
import { useLanguage } from '../../src/contexts/LanguageContext';

import { withThemeBackground } from '../../src/components/ThemeScreen';

type AppTheme = ReturnType<typeof useAppTheme>['theme'];
type ActiveMedia = { uri: string; type: 'image' | 'video' } | null;

type Interaction = {
  liked: boolean;
  saved: boolean;
  likesCount: number;
  commentsCount: number;
};

type FeedRow =
  | { type: 'post'; id: string; post: FeedPost }
  | { type: 'community'; id: string; community: Community };

function withTimeout<T>(promise: Promise<T>, timeoutMs = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Request timed out. Please try again.')),
      timeoutMs,
    );

    promise.then(value => {
      clearTimeout(timer);
      resolve(value);
    }).catch(error => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Please try again.';
}

function shuffleArray<T>(items: T[]): T[] {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function MediaVideo({ uri, style }: { uri: string; style: any }) {
  const player = useVideoPlayer(uri, instance => {
    instance.loop = false;
  });

  return (
    <VideoView
      player={player}
      style={style}
      nativeControls
      contentFit="contain"
      allowsFullscreen
      allowsPictureInPicture
    />
  );
}

function HomeScreen() {
  const { theme, isDark } = useAppTheme();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();

  // IMPORTANT:
  // Do not override theme colours here.
  // The active theme controls the entire Home screen,
  // including when the app is in dark mode.
  const styles = useMemo(
    () => createStyles(theme),
    [theme],
  );

  const mediaWidth = Math.max(240, width - 48);
  const mediaHeight = Math.min(520, Math.max(320, width * 1.05));

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [search, setSearch] = useState('');
  const [expandedPostIds, setExpandedPostIds] = useState<string[]>([]);
  const [blurredPostIds, setBlurredPostIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [interactions, setInteractions] = useState<Record<string, Interaction>>({});
  const [busyPosts, setBusyPosts] = useState<string[]>([]);
  const [busyCommunities, setBusyCommunities] = useState<string[]>([]);
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [sendingComment, setSendingComment] = useState(false);
  const [activeMedia, setActiveMedia] = useState<ActiveMedia>(null);
  const [selectedPost, setSelectedPost] = useState<FeedPost | null>(null);
  const updatesCommunity = communities.find(community =>
    /britume.*updates|updates.*britume/i.test(community.name)
  );

  const loadPosts = useCallback(async (refresh = false) => {
    const FEED_CACHE_KEY = 'britume:home-feed:v2';
    let hadCachedContent = false;
    let cachedCommunities: Community[] = [];

    if (!refresh) {
      // Render the last successful feed immediately; never make the first
      // screen paint wait for a slow or unavailable connection.
      try {
        const cached = await AsyncStorage.getItem(FEED_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as {
            posts?: FeedPost[];
            communities?: Community[];
            savedAt?: number;
          };
          if (Array.isArray(parsed.posts) && Array.isArray(parsed.communities)) {
            setPosts(parsed.posts);
            cachedCommunities = parsed.communities;
            // Membership flags are refreshed from the signed-in account below.
            setCommunities(parsed.communities.map(item => ({
              ...item, is_member: false, is_owner: false,
            })));
            hadCachedContent = true;
            setLoading(false);
            setError('');
          }
        }
      } catch (cacheError) {
        console.warn('BRITUME feed cache could not be read:', cacheError);
      }
    }

    if (refresh) setRefreshing(true);
    else if (!hadCachedContent) setLoading(true);
    setError('');

    try {
      // Run independent requests together to reduce total wait time.
      const authPromise = (async () => {
        try {
          if (!supabase) return null;
          const { data } = await withTimeout(supabase.auth.getUser(), 7000);
          return data.user?.id ?? null;
        } catch (authError) {
          console.warn('BRITUME authentication:', authError);
          return null;
        }
      })();
      const postsPromise = withTimeout(fetchPublicPosts(), 12000);
      const communitiesPromise = withTimeout(fetchCommunities(), 12000)
        .catch(e => {
          console.warn('BRITUME communities:', e);
          return null;
        });

      const [currentUserId, freshPosts, freshCommunities] = await Promise.all([
        authPromise, postsPromise, communitiesPromise,
      ]);
      setUserId(currentUserId);

      const restrictions = currentUserId
        ? await withTimeout(fetchPostRestrictions(currentUserId), 7000).catch(e => {
            console.warn('BRITUME post restrictions:', e);
            return { hiddenPostIds: [], blockedUserIds: [] };
          })
        : { hiddenPostIds: [], blockedUserIds: [] };

      const homePosts = freshPosts.filter(post =>
        post.post_type !== 'reel' &&
        post.post_type !== ('story' as typeof post.post_type) &&
        !restrictions.hiddenPostIds.includes(post.id) &&
        !restrictions.blockedUserIds.includes(post.user_id)
      );

      setPosts(homePosts);
      if (freshCommunities) {
        setCommunities(shuffleArray(freshCommunities));
      }

      // Persist public feed content so the next launch works on weak networks.
      // Do not cache account-specific like/save state or membership flags.
      try {
        const cacheCommunities = (freshCommunities ?? cachedCommunities).map(item => ({
          ...item, is_member: false, is_owner: false,
        }));
        await AsyncStorage.setItem(FEED_CACHE_KEY, JSON.stringify({
          posts: homePosts,
          communities: cacheCommunities,
          savedAt: Date.now(),
        }));
      } catch (cacheError) {
        console.warn('BRITUME feed cache could not be saved:', cacheError);
      }

      // Interactions are non-blocking: show the feed first, hydrate counts after.
      void fetchPostInteractions(
        homePosts.map(post => post.id), currentUserId ?? undefined,
      ).then(setInteractions).catch(e => {
        console.warn('BRITUME interactions:', e);
      });
    } catch (e) {
      console.error('BRITUME feed:', e);
      if (!hadCachedContent) setError(errorMessage(e));
      else setError('Showing saved posts. Reconnecting when your network is available.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void loadPosts();
  }, [loadPosts]));

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (!q) return posts;

    return posts.filter(post =>
      (post.content ?? '').toLowerCase().includes(q) ||
      (post.author?.display_name ?? '').toLowerCase().includes(q) ||
      (post.author?.username ?? '').toLowerCase().includes(q)
    );
  }, [posts, search]);

  const filteredCommunities = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (!q) return communities;

    return communities.filter(community =>
      community.name.toLowerCase().includes(q) ||
      (community.description ?? '').toLowerCase().includes(q)
    );
  }, [communities, search]);

  const feedRows = useMemo<FeedRow[]>(() => {
    const rows: FeedRow[] = [];
    let communityIndex = 0;

    filteredPosts.forEach((post, index) => {
      rows.push({
        type: 'post',
        id: `post-${post.id}`,
        post,
      });

      if (
        (index + 1) % 4 === 0 &&
        communityIndex < filteredCommunities.length
      ) {
        const community = filteredCommunities[communityIndex++];

        rows.push({
          type: 'community',
          id: `community-${community.id}`,
          community,
        });
      }
    });

    if (rows.length === 0) {
      filteredCommunities.slice(0, 3).forEach(community => {
        rows.push({
          type: 'community',
          id: `community-${community.id}`,
          community,
        });
      });
    }

    return rows;
  }, [filteredPosts, filteredCommunities]);

  const refreshInteractions = async () => {
    if (!posts.length) return;

    const result = await withTimeout(fetchPostInteractions(
      posts.map(post => post.id),
      userId ?? undefined,
    ));

    setInteractions(result);
  };

  const requireSignedIn = () => {
    if (userId) return true;

    Alert.alert(
      t('signInRequired'),
      'Please sign in to use this feature.',
    );

    return false;
  };

  const openAuthorProfile = (post: FeedPost) => {
    if (!post.author || post.author.is_public === false) {
      Alert.alert(
        'Profile unavailable',
        'This member does not have a public profile available.',
      );
      return;
    }

    const identifier = post.author.username?.trim() || post.user_id;

    if (!identifier) return;

    router.push({
      pathname: '/profile/[username]',
      params: { username: identifier },
    });
  };

  const openCommentAuthorProfile = (comment: PostComment) => {
    if (!comment.author || comment.author.is_public === false) return;

    const identifier = comment.author.username?.trim() || comment.user_id;

    if (!identifier) return;

    router.push({
      pathname: '/profile/[username]',
      params: { username: identifier },
    });
  };

  const handleLike = async (postId: string) => {
    if (!requireSignedIn() || busyPosts.includes(postId)) return;

    setBusyPosts(items => [...items, postId]);

    try {
      await toggleLike(
        postId,
        userId!,
        interactions[postId]?.liked ?? false,
      );

      await refreshInteractions();
    } catch (e) {
      Alert.alert(t('likeFailed'), errorMessage(e));
    } finally {
      setBusyPosts(items => items.filter(id => id !== postId));
    }
  };

  const handleSave = async (postId: string) => {
    if (!requireSignedIn() || busyPosts.includes(postId)) return;

    setBusyPosts(items => [...items, postId]);

    try {
      await toggleSave(
        postId,
        userId!,
        interactions[postId]?.saved ?? false,
      );

      await refreshInteractions();
    } catch (e) {
      Alert.alert(t('saveFailed'), errorMessage(e));
    } finally {
      setBusyPosts(items => items.filter(id => id !== postId));
    }
  };

  const handleCommunityMembership = async (community: Community) => {
    if (!requireSignedIn() || busyCommunities.includes(community.id)) return;

    setBusyCommunities(items => [...items, community.id]);

    const wasMember = community.is_member === true;

    setCommunities(current => current.map(item =>
      item.id === community.id
        ? {
            ...item,
            is_member: !wasMember,
            member_count: Math.max(
              0,
              (item.member_count ?? 0) + (wasMember ? -1 : 1),
            ),
          }
        : item
    ));

    try {
      if (wasMember) {
        await leaveCommunity(community.id);
      } else {
        await joinCommunity(community.id);
      }
    } catch (e) {
      setCommunities(current => current.map(item =>
        item.id === community.id
          ? {
              ...item,
              is_member: wasMember,
              member_count: Math.max(
                0,
                (item.member_count ?? 0) + (wasMember ? 1 : -1),
              ),
            }
          : item
      ));

      Alert.alert(
        wasMember ? 'Could not leave community' : 'Could not join community',
        errorMessage(e),
      );
    } finally {
      setBusyCommunities(items => items.filter(id => id !== community.id));
    }
  };

  const sharePost = async (post: FeedPost) => {
    const mediaLinks = (post.media ?? [])
      .map(item => item.url)
      .join('\n');

    try {
      await Share.share({
        message: `BRITUME - Vortex of Possibilities\n\n${post.content ?? ''}\n${mediaLinks}`,
      });
    } catch {
      Alert.alert(t('sharingUnavailable'), t('pleaseTryAgain'));
    }
  };

  const handleHidePost = async (post: FeedPost) => {
    if (!requireSignedIn()) return;

    try {
      await hidePost(userId!, post.id);

      setPosts(current =>
        current.filter(item => item.id !== post.id)
      );

      Alert.alert('Post hidden');
    } catch (e) {
      Alert.alert('Could not hide post', errorMessage(e));
    }
  };

  const handleReportPost = (post: FeedPost) => {
    if (!requireSignedIn()) return;

    Alert.alert('Report post', 'Choose a reason for this report.', [
      ...['spam', 'harassment', 'inappropriate', 'misinformation', 'other'].map(reason => ({
        text: reason.charAt(0).toUpperCase() + reason.slice(1),
        onPress: () => {
          void reportPost(userId!, post.id, reason)
            .then(() => Alert.alert(
              'Report submitted',
              'Your report has been sent for review.',
            ))
            .catch(e => Alert.alert('Report failed', errorMessage(e)));
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const handleBlockAccount = async (post: FeedPost) => {
    if (!requireSignedIn()) return;

    if (post.user_id === userId) {
      Alert.alert('You cannot block your own account.');
      return;
    }

    try {
      await blockUser(userId!, post.user_id);
      await loadPosts(true);

      Alert.alert(
        'Account blocked',
        'Posts from this account have been removed from your feed.',
      );
    } catch (e) {
      Alert.alert('Block failed', errorMessage(e));
    }
  };

  const handleProposePost = async (post: FeedPost) => {
    if (!requireSignedIn()) return;

    try {
      await proposePost(userId!, post.id);

      Alert.alert(
        'Proposal submitted',
        'Your suggestion has been sent to BRITUME administrators.',
      );
    } catch (e) {
      Alert.alert('Proposal failed', errorMessage(e));
    }
  };

  const handleDeletePost = (post: FeedPost) => {
    if (!userId || post.user_id !== userId) {
      Alert.alert('Only the post owner can delete this post.');
      return;
    }

    Alert.alert(
      'Delete your post?',
      'This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void deleteOwnPost(userId, post.id)
              .then(() => {
                setPosts(current =>
                  current.filter(item => item.id !== post.id)
                );

                Alert.alert('Post deleted');
              })
              .catch(e => Alert.alert('Delete failed', errorMessage(e)));
          },
        },
      ],
    );
  };

  const togglePostBlur = (postId: string) => {
    setBlurredPostIds(current =>
      current.includes(postId)
        ? current.filter(id => id !== postId)
        : [...current, postId]
    );
  };

  const openComments = async (postId: string) => {
    setActivePostId(postId);
    setCommentText('');
    setComments([]);
    setCommentsLoading(true);

    try {
      setComments(await withTimeout(fetchCommentsForPost(postId)));
    } catch (e) {
      Alert.alert(t('comments'), errorMessage(e));
    } finally {
      setCommentsLoading(false);
    }
  };

  const submitComment = async () => {
    if (!activePostId || !requireSignedIn()) {
      Alert.alert(t('signInRequired'), t('signInToComment'));
      return;
    }

    const content = commentText.trim();

    if (!content) return;

    setSendingComment(true);

    try {
      await withTimeout(
        createComment(activePostId, userId!, content)
      );

      setCommentText('');

      setComments(
        await withTimeout(fetchCommentsForPost(activePostId))
      );

      await refreshInteractions();
    } catch (e) {
      Alert.alert(t('commentFailed'), errorMessage(e));
    } finally {
      setSendingComment(false);
    }
  };

  const renderCommunity = (community: Community) => {
    const isBusy = busyCommunities.includes(community.id);
    const isMember = community.is_member === true;

    return (
      <View style={styles.communityCard}>
        <View style={styles.communityTop}>
          <View style={styles.communityIcon}>
            {community.image_url ? (
              <Image
                source={{ uri: community.image_url }}
                style={styles.communityImage}
              />
            ) : (
              <Ionicons
                name="people"
                size={27}
                color={theme.cyan}
              />
            )}
          </View>

          <View style={styles.communityInfo}>
            <Text style={styles.communityName} numberOfLines={1}>
              {community.name}
            </Text>

            <Text style={styles.communityMembers}>
              {community.member_count ?? 0} members
            </Text>
          </View>

          <Text style={styles.communityLabelText}>
            Community
          </Text>
        </View>

        <Text style={styles.communityDescription} numberOfLines={3}>
          {community.description ||
            'A place to connect with people who share your interests.'}
        </Text>

        <View style={styles.communityBottom}>
          <Text style={styles.communityInvite}>
            Discover this community
          </Text>

          <Pressable
            style={[
              styles.communityJoinButton,
              isMember && styles.communityJoinedButton,
            ]}
            onPress={() => void handleCommunityMembership(community)}
            disabled={isBusy}
          >
            {isBusy ? (
              <ActivityIndicator color={theme.textLight} />
            ) : (
              <>
                <Ionicons
                  name={isMember ? 'checkmark' : 'add'}
                  size={18}
                  color={isMember ? theme.text : theme.textLight}
                />

                <Text
                  style={[
                    styles.communityJoinText,
                    isMember && styles.communityJoinedText,
                  ]}
                >
                  {isMember ? 'Joined' : 'Join'}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    );
  };

  const Header = (
    <View>
      {/* Search is now the first and most prominent element, inspired by the
          clarity of Google Search while retaining BRITUME's own identity. */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={22} color={theme.cyan} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('searchPlaceholder')}
          placeholderTextColor={theme.muted}
          style={styles.searchInput}
          returnKeyType="search"
          accessibilityLabel="Search BRITUME"
        />
        {search.length > 0 ? (
          <Pressable
            onPress={() => setSearch('')}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={10}
          >
            <Ionicons name="close-circle" size={20} color={theme.muted} />
          </Pressable>
        ) : null}
      </View>

      {/* Brand and utility actions move below search into a lighter toolbar. */}
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open your BRITUME profile"
          style={styles.brandIdentity}
          onPress={() => router.push('/(tabs)/profile')}
        >
          <View style={styles.logoHolder}>
            <ClayLogo size={38} />
          </View>
          <View style={styles.brandText}>
            <Text style={styles.brandName}>BRITUME</Text>
            <Text style={styles.tagline}>{t('tagline')}</Text>
          </View>
        </Pressable>

        <Pressable
          style={styles.topButton}
          accessibilityRole="button"
          accessibilityLabel="Open Communities"
          onPress={() => router.push('/communities')}
        >
          <Ionicons name="people-outline" size={21} color={theme.cyan} />
        </Pressable>
        <Pressable
          style={styles.topButton}
          accessibilityRole="button"
          accessibilityLabel="Message BRITUME"
          onPress={() => router.push('/messages')}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={20} color={theme.cyan} />
        </Pressable>
        <Pressable
          style={styles.topButton}
          onPress={() => router.push('/notifications')}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
        >
          <Ionicons name="notifications-outline" size={21} color={theme.cyan} />
        </Pressable>
        <Pressable
          style={styles.topButton}
          onPress={() => router.push('/(tabs)/more')}
          accessibilityRole="button"
          accessibilityLabel="More options"
        >
          <Ionicons name="menu" size={24} color={theme.cyan} />
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open the official BRITUME Updates community"
        onPress={() => {
          if (updatesCommunity) {
            router.push({ pathname: '/community/[id]', params: { id: updatesCommunity.id, name: updatesCommunity.name } });
          } else {
            router.push('/communities');
          }
        }}
        style={styles.updatesCard}
      >
        <View style={styles.updatesIcon}>
          <Ionicons name="megaphone" size={19} color="#FFFFFF" />
        </View>
        <View style={styles.updatesCopy}>
          <Text style={styles.updatesEyebrow}>{updatesCommunity ? 'OFFICIAL COMMUNITY' : 'COMMUNITY SHORTCUT'}</Text>
          <Text style={styles.updatesTitle}>BRITUME Updates</Text>
          <Text style={styles.updatesSubtitle}>{updatesCommunity ? 'News, announcements and what’s new' : 'Open Communities to find the updates group'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={19} color={theme.cyan} />
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 16 }}>
        <Pressable onPress={() => router.push('/rooms')} style={{ flex: 1, minHeight: 68, backgroundColor: theme.panel, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#E7F3FF', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="people" size={20} color="#1877F2" /></View>
          <View style={{ flex: 1 }}><Text style={{ color: theme.text, fontWeight: '800', fontSize: 13 }}>Rooms</Text><Text style={{ color: theme.muted, fontSize: 11 }}>Talk together</Text></View>
        </Pressable>
        <Pressable onPress={() => router.push('/global-search')} style={{ flex: 1, minHeight: 68, backgroundColor: theme.panel, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#E7F3FF', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="globe-outline" size={20} color="#1877F2" /></View>
          <View style={{ flex: 1 }}><Text style={{ color: theme.text, fontWeight: '800', fontSize: 13 }}>Global Search</Text><Text style={{ color: theme.muted, fontSize: 11 }}>Explore the web</Text></View>
        </Pressable>
      </View>

      <View style={styles.feedHeading}>
        <View>
          <Text style={styles.sectionTitle}>{t('posts')}</Text>
          <Text style={styles.feedSubtitle}>Discover what's happening</Text>
        </View>
        <Pressable
          style={styles.feedRefreshButton}
          onPress={() => void loadPosts(true)}
          accessibilityRole="button"
          accessibilityLabel="Refresh feed"
        >
          <Ionicons name="refresh-outline" size={19} color={theme.cyan} />
        </Pressable>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => void loadPosts()}>
            <Text style={styles.retryText}>{t('tryAgain')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const renderPost = (item: FeedPost) => {
    const interaction = interactions[item.id];
    const liked = interaction?.liked ?? false;
    const saved = interaction?.saved ?? false;
    const expanded = expandedPostIds.includes(item.id);
    const isBlurred = blurredPostIds.includes(item.id);

    const author =
      item.author?.display_name ||
      (item.author?.username
        ? `@${item.author.username}`
        : t('britumeMember'));

    const images = (item.media ?? []).filter(
      media => media.media_type === 'image'
    );

    const video = (item.media ?? []).find(
      media => media.media_type === 'video'
    );

    const isVideoPost = item.post_type === 'video';

    const canOpenProfile =
      !!item.author &&
      item.author.is_public !== false &&
      !!(item.author.username?.trim() || item.user_id);

    return (
      <View style={styles.postCard}>
        <View style={styles.postHeader}>
          <Pressable
            style={styles.avatar}
            onPress={() => openAuthorProfile(item)}
            disabled={!canOpenProfile}
          >
            <Ionicons
              name="person"
              size={20}
              color={theme.cyan}
            />
          </Pressable>

          <Pressable
            style={styles.postAuthor}
            onPress={() => openAuthorProfile(item)}
            disabled={!canOpenProfile}
          >
            <Text style={styles.authorName} numberOfLines={1}>
              {author}
            </Text>

            <Text style={styles.postDate}>
              {new Date(item.created_at).toLocaleDateString()}
              {isVideoPost ? '  •  Video' : ''}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setSelectedPost(item)}
            style={styles.moreButton}
          >
            <Ionicons
              name="ellipsis-vertical"
              size={22}
              color={theme.muted}
            />
          </Pressable>
        </View>

        {item.content ? (
          <View style={styles.postCaptionWrap}>
            <Text
              style={[
                styles.postContent,
                isBlurred && styles.blurredContent,
              ]}
              numberOfLines={expanded ? undefined : 5}
            >
              {item.content}
            </Text>

            {item.content.length > 180 ? (
              <Pressable
                onPress={() => setExpandedPostIds(current =>
                  current.includes(item.id)
                    ? current.filter(id => id !== item.id)
                    : [...current, item.id]
                )}
              >
                <Text style={styles.seeMoreText}>
                  {expanded ? 'See less' : 'See more'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {video ? (
          <View style={styles.videoMediaWrap}>
            <MediaVideo
              uri={video.url}
              style={styles.videoPlayer}
            />

            {isBlurred ? (
              <View
                pointerEvents="none"
                style={styles.blurOverlay}
              >
                <Ionicons
                  name="eye-off"
                  size={32}
                  color="#FFFFFF"
                />
                <Text style={styles.blurOverlayText}>
                  Media hidden
                </Text>
              </View>
            ) : null}

            <Pressable
              style={styles.videoExpandButton}
              onPress={() => setActiveMedia({
                uri: video.url,
                type: 'video',
              })}
            >
              <Ionicons
                name="expand-outline"
                size={22}
                color="#FFFFFF"
              />
            </Pressable>
          </View>
        ) : null}

        {images.length > 0 ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            style={styles.imageScroller}
          >
            {images.map(media => (
              <Pressable
                key={media.id}
                onPress={() => !isBlurred && setActiveMedia({
                  uri: media.url,
                  type: 'image',
                })}
                style={[
                  styles.imageCard,
                  { width: mediaWidth },
                ]}
              >
                <Image
                  source={{ uri: media.url }}
                  style={{
                    width: mediaWidth,
                    height: mediaHeight,
                  }}
                  resizeMode="contain"
                />

                {isBlurred ? (
                  <View
                    pointerEvents="none"
                    style={styles.blurOverlay}
                  >
                    <Ionicons
                      name="eye-off"
                      size={32}
                      color="#FFFFFF"
                    />
                    <Text style={styles.blurOverlayText}>
                      Media hidden
                    </Text>
                  </View>
                ) : (
                  <View style={styles.imageExpandHint}>
                    <Ionicons
                      name="expand-outline"
                      size={17}
                      color="#FFFFFF"
                    />
                  </View>
                )}
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.postActions}>
          <Pressable
            style={styles.actionButton}
            onPress={() => void handleLike(item.id)}
            disabled={busyPosts.includes(item.id)}
          >
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={23}
              color={liked ? '#FF5478' : theme.cyan}
            />

            <Text style={styles.actionCount}>
              {interaction?.likesCount ?? 0}
            </Text>
          </Pressable>

          <Pressable
            style={styles.actionButton}
            onPress={() => void openComments(item.id)}
          >
            <Ionicons
              name="chatbubble-outline"
              size={22}
              color={theme.cyan}
            />

            <Text style={styles.actionCount}>
              {interaction?.commentsCount ?? 0}
            </Text>
          </Pressable>

          <Pressable
            style={styles.actionButton}
            onPress={() => void sharePost(item)}
          >
            <Ionicons
              name="share-social-outline"
              size={22}
              color={theme.cyan}
            />
          </Pressable>

          <Pressable
            style={styles.actionButton}
            onPress={() => void handleSave(item.id)}
            disabled={busyPosts.includes(item.id)}
          >
            <Ionicons
              name={saved ? 'bookmark' : 'bookmark-outline'}
              size={22}
              color={saved ? theme.gold : theme.cyan}
            />
          </Pressable>
        </View>
      </View>
    );
  };

  const renderFeedRow = ({ item }: { item: FeedRow }) =>
    item.type === 'community'
      ? renderCommunity(item.community)
      : renderPost(item.post);

  const runPostAction = (action: () => void) => {
    setSelectedPost(null);
    setTimeout(action, 200);
  };

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.bg}
      />

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator
            size="large"
            color={theme.cyan}
          />

          <Text style={styles.loadingText}>
            {t('homeLoading')}
          </Text>
        </View>
      ) : (
        <FlatList
          style={styles.screen}
          contentContainerStyle={[styles.content, { paddingBottom: 112 }]}
          data={feedRows}
          keyExtractor={item => item.id}
          ListHeaderComponent={Header}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadPosts(true)}
              tintColor={theme.cyan}
              colors={[theme.cyan]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons
                name="images-outline"
                size={48}
                color={theme.cyan}
              />

              <Text style={styles.emptyTitle}>
                {search.trim()
                  ? 'No matching posts or communities'
                  : t('welcomeToBritume')}
              </Text>

              <Text style={styles.emptyText}>
                {search.trim()
                  ? 'Try searching for another name or topic.'
                  : t('communityStarts')}
              </Text>
            </View>
          }
          renderItem={renderFeedRow}
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          updateCellsBatchingPeriod={40}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
        />
      )}

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 66, backgroundColor: theme.panel, borderTopWidth: 1, borderTopColor: theme.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingBottom: Platform.OS === 'ios' ? 10 : 2, elevation: 12 }}>
        <Pressable onPress={() => router.replace('/(tabs)')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Ionicons name="home" size={22} color="#1877F2"/><Text style={{ fontSize: 10, color: '#1877F2', fontWeight: '800' }}>Home</Text></Pressable>
        <Pressable onPress={() => router.push('/messages')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Ionicons name="people-outline" size={22} color={theme.muted}/><Text style={{ fontSize: 10, color: theme.muted }}>Friends</Text></Pressable>
        <Pressable onPress={() => router.push('/rooms')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Ionicons name="grid-outline" size={22} color={theme.muted}/><Text style={{ fontSize: 10, color: theme.muted }}>Rooms</Text></Pressable>
        <Pressable onPress={() => router.push('/messages')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Ionicons name="chatbubble-ellipses-outline" size={22} color={theme.muted}/><Text style={{ fontSize: 10, color: theme.muted }}>Chats</Text></Pressable>
        <Pressable onPress={() => router.push('/(tabs)/profile')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Ionicons name="person-circle-outline" size={22} color={theme.muted}/><Text style={{ fontSize: 10, color: theme.muted }}>Profile</Text></Pressable>
      </View>

      <Modal
        visible={selectedPost !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedPost(null)}
      >
        <Pressable
          style={styles.postMenuBackground}
          onPress={() => setSelectedPost(null)}
        >
          <Pressable
            style={styles.postMenuPanel}
            onPress={event => event.stopPropagation()}
          >
            <View style={styles.postMenuHandle} />

            <View style={styles.postMenuHeader}>
              <Text style={styles.postMenuTitle}>
                Post options
              </Text>

              <Pressable onPress={() => setSelectedPost(null)}>
                <Ionicons
                  name="close-circle"
                  size={29}
                  color={theme.muted}
                />
              </Pressable>
            </View>

            {selectedPost ? (
              <ScrollView style={styles.postMenuScroll}>
                <Pressable
                  style={styles.postMenuItem}
                  onPress={() => runPostAction(
                    () => void sharePost(selectedPost)
                  )}
                >
                  <Ionicons
                    name="share-social-outline"
                    size={22}
                    color={theme.cyan}
                  />
                  <Text style={styles.postMenuText}>
                    Share post
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.postMenuItem}
                  onPress={() => runPostAction(
                    () => void handleHidePost(selectedPost)
                  )}
                >
                  <Ionicons
                    name="eye-off-outline"
                    size={22}
                    color={theme.cyan}
                  />
                  <Text style={styles.postMenuText}>
                    Hide post
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.postMenuItem}
                  onPress={() => runPostAction(
                    () => togglePostBlur(selectedPost.id)
                  )}
                >
                  <Ionicons
                    name="eye-outline"
                    size={22}
                    color={theme.cyan}
                  />
                  <Text style={styles.postMenuText}>
                    {blurredPostIds.includes(selectedPost.id)
                      ? 'Remove blur'
                      : 'Blur it'}
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.postMenuItem}
                  onPress={() => runPostAction(
                    () => handleReportPost(selectedPost)
                  )}
                >
                  <Ionicons
                    name="flag-outline"
                    size={22}
                    color="#E6A23C"
                  />
                  <Text style={styles.postMenuText}>
                    Report post
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.postMenuItem}
                  onPress={() => runPostAction(
                    () => void handleProposePost(selectedPost)
                  )}
                >
                  <Ionicons
                    name="star-outline"
                    size={22}
                    color={theme.gold}
                  />
                  <Text style={styles.postMenuText}>
                    Propose for featuring
                  </Text>
                </Pressable>

                {selectedPost.user_id === userId ? (
                  <Pressable
                    style={styles.postMenuItem}
                    onPress={() => runPostAction(
                      () => handleDeletePost(selectedPost)
                    )}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={22}
                      color="#FF5252"
                    />
                    <Text style={styles.postMenuDangerText}>
                      Delete my post
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    style={styles.postMenuItem}
                    onPress={() => runPostAction(() => Alert.alert(
                      'Block this account?',
                      'Posts from this account will disappear from your feed.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Block',
                          style: 'destructive',
                          onPress: () => void handleBlockAccount(selectedPost),
                        },
                      ],
                    ))}
                  >
                    <Ionicons
                      name="ban-outline"
                      size={22}
                      color="#FF5252"
                    />
                    <Text style={styles.postMenuDangerText}>
                      Block account
                    </Text>
                  </Pressable>
                )}
              </ScrollView>
            ) : null}

            <Pressable
              style={styles.postMenuCancel}
              onPress={() => setSelectedPost(null)}
            >
              <Text style={styles.postMenuCancelText}>
                Cancel
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={activeMedia !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveMedia(null)}
        statusBarTranslucent
      >
        <View style={styles.fullMediaBackground}>
          <StatusBar hidden />

          <Pressable
            style={styles.closeMediaButton}
            onPress={() => setActiveMedia(null)}
          >
            <Ionicons
              name="close"
              size={29}
              color="#FFFFFF"
            />
          </Pressable>

          {activeMedia?.type === 'image' ? (
            <Image
              source={{ uri: activeMedia.uri }}
              style={styles.fullMediaImage}
              resizeMode="contain"
            />
          ) : null}

          {activeMedia?.type === 'video' ? (
            <MediaVideo
              uri={activeMedia.uri}
              style={styles.fullMediaVideo}
            />
          ) : null}
        </View>
      </Modal>

      <Modal
        visible={activePostId !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setActivePostId(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackground}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.commentsPanel}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {t('comments')}
              </Text>

              <Pressable onPress={() => setActivePostId(null)}>
                <Ionicons
                  name="close-circle"
                  size={30}
                  color={theme.muted}
                />
              </Pressable>
            </View>

            {commentsLoading ? (
              <ActivityIndicator color={theme.cyan} />
            ) : (
              <ScrollView
                style={styles.commentsList}
                keyboardShouldPersistTaps="handled"
              >
                {comments.length === 0 ? (
                  <Text style={styles.noComments}>
                    Be the first to comment.
                  </Text>
                ) : (
                  comments.map(comment => {
                    const commentAuthor =
                      comment.author?.display_name ||
                      (comment.author?.username
                        ? `@${comment.author.username}`
                        : t('britumeMember'));

                    const canOpenCommentProfile =
                      !!comment.author &&
                      comment.author.is_public !== false &&
                      !!(comment.author.username?.trim() || comment.user_id);

                    return (
                      <View
                        key={comment.id}
                        style={styles.commentCard}
                      >
                        <Pressable
                          style={styles.avatar}
                          disabled={!canOpenCommentProfile}
                          onPress={() => openCommentAuthorProfile(comment)}
                        >
                          <Ionicons
                            name="person"
                            size={18}
                            color={theme.cyan}
                          />
                        </Pressable>

                        <View style={{ flex: 1 }}>
                          <Pressable
                            disabled={!canOpenCommentProfile}
                            onPress={() => openCommentAuthorProfile(comment)}
                          >
                            <Text style={styles.commentAuthor}>
                              {commentAuthor}
                            </Text>
                          </Pressable>

                          <Text style={styles.commentContent}>
                            {comment.content}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>
            )}

            <View style={styles.commentInputRow}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Write a comment..."
                placeholderTextColor={theme.muted}
                style={styles.commentInput}
                multiline
                maxLength={500}
              />

              <Pressable
                style={styles.sendButton}
                onPress={() => void submitComment()}
                disabled={sendingComment || !commentText.trim()}
              >
                {sendingComment ? (
                  <ActivityIndicator color={theme.textLight} />
                ) : (
                  <Ionicons
                    name="send"
                    size={20}
                    color={theme.textLight}
                  />
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function createStyles(theme: AppTheme) {
  const surface = theme.panel ?? '#FFFFFF';
  const raised = theme.panel2 ?? '#E4F1FF';
  const border = theme.border ?? '#D3E6F8';
  const softText = theme.muted ?? '#66829B';

  // Use the selected theme's 3D properties when available.
  const cardRadius = theme.cardRadius ?? 23;
  const cardBorderWidth = theme.cardBorderWidth ?? 1.5;
  const raisedShadow = theme.clayShadow ?? {};
  const buttonShadow = theme.clayRaised ?? {};

  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.bg,
    },

    content: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 45,
    },

    loading: {
      flex: 1,
      backgroundColor: theme.bg,
      justifyContent: 'center',
      alignItems: 'center',
    },

    loadingText: {
      color: theme.text,
      marginTop: 13,
      fontWeight: '800',
      fontSize: 15,
    },

    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 22,
      paddingHorizontal: 2,
    },

    brandIdentity: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
    },

    logoHolder: {
      marginRight: 9,
    },

    brandText: {
      flex: 1,
    },

    brandName: {
      color: theme.blueDark ?? theme.text,
      fontSize: 18,
      fontWeight: '900',
      letterSpacing: 1.05,
    },

    tagline: {
      color: theme.cyan,
      fontSize: 11,
      fontWeight: '900',
    },

    byline: {
      color: softText,
      fontSize: 10,
      fontWeight: '700',
    },

    topButton: {
      ...buttonShadow,
      width: 41,
      height: 41,
      borderRadius: 15,
      backgroundColor: surface,
      borderWidth: cardBorderWidth,
      borderColor: border,
      justifyContent: 'center',
      alignItems: 'center',
      marginLeft: 5,
    },

    updatesCard: {
      alignSelf: 'center',
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 13,
      marginTop: 1,
      marginBottom: 17,
      borderRadius: 20,
      backgroundColor: surface,
      ...raisedShadow,
      borderWidth: cardBorderWidth,
      borderColor: border,
    },
    updatesIcon: {
      width: 39,
      height: 39,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.accent,
      marginRight: 11,
    },
    updatesCopy: { flex: 1, alignItems: 'center' },
    updatesEyebrow: {
      color: theme.cyan,
      fontSize: 8,
      fontWeight: '900',
      letterSpacing: 1.2,
    },
    updatesTitle: {
      color: theme.text,
      fontSize: 15,
      fontWeight: '900',
      textAlign: 'center',
      marginTop: 2,
    },
    updatesSubtitle: {
      color: softText,
      fontSize: 10,
      fontWeight: '600',
      textAlign: 'center',
      marginTop: 2,
    },

    searchBox: {
      ...raisedShadow,
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 58,
      backgroundColor: surface,
      borderRadius: 30,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 18,
      marginBottom: 18,
    },

    searchInput: {
      flex: 1,
      color: theme.text,
      paddingHorizontal: 12,
      paddingVertical: 14,
      fontSize: 15,
      fontWeight: '500',
    },

    sectionHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
      marginTop: 3,
    },

    feedHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 12,
      marginBottom: 14,
      paddingHorizontal: 2,
    },

    feedSubtitle: {
      color: softText,
      fontSize: 12,
      fontWeight: '500',
      marginTop: 3,
    },

    feedRefreshButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
    },

    sectionTitle: {
      color: theme.text,
      fontSize: 18,
      fontWeight: '800',
    },

    postCard: {
      ...raisedShadow,
      width: '100%',
      backgroundColor: surface,
      borderWidth: cardBorderWidth,
      borderColor: border,
      borderRadius: cardRadius,
      padding: 12,
      marginBottom: 18,
    },

    postHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },

    avatar: {
      width: 41,
      height: 41,
      borderRadius: 21,
      backgroundColor: raised,
      borderWidth: cardBorderWidth,
      borderColor: border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    postAuthor: {
      flex: 1,
      marginLeft: 10,
    },

    authorName: {
      color: theme.text,
      fontWeight: '900',
      fontSize: 14,
    },

    postDate: {
      color: softText,
      fontSize: 11,
      marginTop: 4,
      fontWeight: '600',
    },

    moreButton: {
      width: 42,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
    },

    postCaptionWrap: {
      marginBottom: 11,
    },

    postContent: {
      color: theme.text,
      fontSize: 16,
      fontWeight: '500',
      lineHeight: 24,
    },

    blurredContent: {
      opacity: 0.12,
    },

    seeMoreText: {
      color: theme.cyan,
      fontSize: 14,
      fontWeight: '900',
      marginTop: 6,
    },

    imageScroller: {
      marginHorizontal: -12,
      marginBottom: 9,
    },

    imageCard: {
      height: 420,
      backgroundColor: '#000000',
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden',
    },

    imageExpandHint: {
      position: 'absolute',
      right: 12,
      bottom: 12,
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: 'rgba(0,0,0,0.7)',
      alignItems: 'center',
      justifyContent: 'center',
    },

    blurOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(0,0,0,0.88)',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 4,
    },

    blurOverlayText: {
      color: '#FFFFFF',
      fontWeight: '800',
      fontSize: 13,
      marginTop: 8,
    },

    videoMediaWrap: {
      width: '100%',
      marginBottom: 9,
      borderRadius: 15,
      overflow: 'hidden',
      backgroundColor: '#000000',
      position: 'relative',
    },

    videoPlayer: {
      width: '100%',
      height: 420,
      backgroundColor: '#000000',
    },

    videoExpandButton: {
      position: 'absolute',
      right: 12,
      bottom: 12,
      width: 39,
      height: 39,
      borderRadius: 20,
      backgroundColor: 'rgba(0,0,0,0.75)',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 5,
    },

    postActions: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 12,
      marginTop: 7,
    },

    actionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minWidth: 48,
      minHeight: 42,
      borderRadius: 15,
      backgroundColor: raised,
      paddingHorizontal: 9,
      ...buttonShadow,
    },

    actionCount: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.text,
    },

    communityCard: {
      ...raisedShadow,
      width: '100%',
      backgroundColor: surface,
      borderWidth: cardBorderWidth,
      borderColor: border,
      borderRadius: cardRadius,
      padding: 15,
      marginBottom: 18,
    },

    communityTop: {
      flexDirection: 'row',
      alignItems: 'center',
    },

    communityIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: raised,
      borderWidth: 1,
      borderColor: border,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },

    communityImage: {
      width: '100%',
      height: '100%',
    },

    communityInfo: {
      flex: 1,
      marginLeft: 11,
    },

    communityName: {
      color: theme.text,
      fontSize: 15,
      fontWeight: '900',
    },

    communityMembers: {
      color: softText,
      fontSize: 12,
      fontWeight: '700',
      marginTop: 4,
    },

    communityLabelText: {
      color: theme.cyan,
      fontSize: 11,
      fontWeight: '900',
    },

    communityDescription: {
      color: theme.text,
      fontSize: 13,
      lineHeight: 20,
      marginTop: 13,
    },

    communityBottom: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: border,
    },

    communityInvite: {
      color: softText,
      fontSize: 11,
      fontWeight: '700',
    },

    communityJoinButton: {
      minWidth: 95,
      minHeight: 38,
      borderRadius: 13,
      paddingHorizontal: 13,
      backgroundColor: theme.cyan,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      ...buttonShadow,
    },

    communityJoinedButton: {
      backgroundColor: raised,
      borderWidth: 1,
      borderColor: border,
    },

    communityJoinText: {
      color: theme.textLight,
      fontSize: 13,
      fontWeight: '900',
    },

    communityJoinedText: {
      color: theme.text,
    },

    emptyBox: {
      ...raisedShadow,
      backgroundColor: surface,
      borderWidth: cardBorderWidth,
      borderColor: border,
      borderRadius: cardRadius,
      padding: 27,
      alignItems: 'center',
      marginBottom: 17,
    },

    emptyTitle: {
      color: theme.text,
      fontSize: 19,
      fontWeight: '900',
      marginTop: 13,
      textAlign: 'center',
    },

    emptyText: {
      color: softText,
      textAlign: 'center',
      lineHeight: 22,
      marginTop: 8,
      fontSize: 14,
    },

    errorBox: {
      backgroundColor: surface,
      borderWidth: cardBorderWidth,
      borderColor: border,
      padding: 15,
      borderRadius: cardRadius,
      marginBottom: 14,
    },

    errorText: {
      color: theme.text,
      marginBottom: 7,
      fontWeight: '700',
      fontSize: 14,
    },

    retryText: {
      color: theme.cyan,
      fontWeight: '900',
      fontSize: 14,
    },

    postMenuBackground: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0,0,0,0.72)',
    },

    postMenuPanel: {
      ...raisedShadow,
      backgroundColor: surface,
      borderTopLeftRadius: cardRadius + 4,
      borderTopRightRadius: cardRadius + 4,
      borderWidth: cardBorderWidth,
      borderColor: border,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 30,
      maxHeight: '85%',
    },

    postMenuHandle: {
      width: 44,
      height: 5,
      borderRadius: 3,
      backgroundColor: softText,
      alignSelf: 'center',
      marginBottom: 15,
    },

    postMenuHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
      paddingBottom: 13,
      borderBottomWidth: 1,
      borderBottomColor: border,
    },

    postMenuTitle: {
      color: theme.text,
      fontSize: 20,
      fontWeight: '900',
    },

    postMenuScroll: {
      flexGrow: 0,
    },

    postMenuItem: {
      minHeight: 54,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 15,
      paddingHorizontal: 10,
      borderBottomWidth: 1,
      borderBottomColor: border,
    },

    postMenuText: {
      color: theme.text,
      fontSize: 15,
      fontWeight: '700',
    },

    postMenuDangerText: {
      color: '#FF5252',
      fontSize: 15,
      fontWeight: '800',
    },

    postMenuCancel: {
      marginTop: 15,
      padding: 14,
      borderRadius: 15,
      backgroundColor: raised,
      alignItems: 'center',
      ...buttonShadow,
    },

    postMenuCancelText: {
      color: theme.cyan,
      fontSize: 15,
      fontWeight: '900',
    },

    fullMediaBackground: {
      flex: 1,
      backgroundColor: '#000000',
      justifyContent: 'center',
      alignItems: 'center',
    },

    fullMediaImage: {
      width: '100%',
      height: '100%',
    },

    fullMediaVideo: {
      width: '100%',
      height: '100%',
      backgroundColor: '#000000',
    },

    closeMediaButton: {
      position: 'absolute',
      top: Platform.OS === 'ios' ? 55 : 38,
      right: 18,
      zIndex: 20,
      width: 45,
      height: 45,
      borderRadius: 23,
      backgroundColor: 'rgba(40,40,40,0.85)',
      justifyContent: 'center',
      alignItems: 'center',
    },

    modalBackground: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0,0,0,0.78)',
    },

    commentsPanel: {
      ...raisedShadow,
      height: '72%',
      backgroundColor: theme.bg,
      borderTopLeftRadius: cardRadius + 6,
      borderTopRightRadius: cardRadius + 6,
      borderTopWidth: 2,
      borderColor: border,
      padding: 17,
    },

    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: 15,
      borderBottomWidth: 1,
      borderBottomColor: border,
    },

    modalTitle: {
      color: theme.text,
      fontSize: 21,
      fontWeight: '900',
    },

    commentsList: {
      flex: 1,
      paddingVertical: 14,
    },

    noComments: {
      color: softText,
      textAlign: 'center',
      marginTop: 30,
      fontWeight: '700',
      fontSize: 14,
    },

    commentCard: {
      ...buttonShadow,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 11,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      padding: 13,
      borderRadius: cardRadius > 18 ? 17 : cardRadius,
      marginBottom: 11,
    },

    commentAuthor: {
      color: theme.text,
      fontSize: 14,
      fontWeight: '900',
    },

    commentContent: {
      color: softText,
      fontSize: 14,
      marginTop: 5,
      lineHeight: 21,
    },

    commentInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 13,
    },

    commentInput: {
      flex: 1,
      minHeight: 47,
      maxHeight: 95,
      backgroundColor: surface,
      borderWidth: cardBorderWidth,
      borderColor: border,
      borderRadius: cardRadius,
      paddingHorizontal: 15,
      paddingVertical: 11,
      color: theme.text,
      fontWeight: '600',
      fontSize: 14,
    },

    sendButton: {
      ...buttonShadow,
      width: 49,
      height: 49,
      borderRadius: 18,
      backgroundColor: theme.cyan,
      borderWidth: 1.5,
      borderColor: border,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}

export default withThemeBackground(HomeScreen);
