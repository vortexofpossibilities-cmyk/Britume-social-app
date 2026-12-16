import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const STORAGE_KEY = 'britume:downloads:v1';

export type DownloadedVideo = {
  id: string;
  postId: string;
  title: string;
  uri: string;
  downloadedAt: string;
};

export async function getDownloads(): Promise<DownloadedVideo[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function downloadVideo(postId: string, url: string, title: string): Promise<DownloadedVideo> {
  if (!FileSystem.documentDirectory) throw new Error('Local storage is unavailable on this device.');
  const existing = (await getDownloads()).find(item => item.postId === postId);
  if (existing) {
    const info = await FileSystem.getInfoAsync(existing.uri);
    if (info.exists) return existing;
  }

  const safeName = postId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || `video-${Date.now()}`;
  const uri = `${FileSystem.documentDirectory}britume-downloads/${safeName}.mp4`;
  await FileSystem.makeDirectoryAsync(`${FileSystem.documentDirectory}britume-downloads/`, { intermediates: true });
  const result = await FileSystem.downloadAsync(url, uri);
  const item: DownloadedVideo = {
    id: `${postId}-${Date.now()}`,
    postId,
    title: title.trim() || 'BRITUME video',
    uri: result.uri,
    downloadedAt: new Date().toISOString(),
  };
  const items = (await getDownloads()).filter(entry => entry.postId !== postId);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([item, ...items]));
  return item;
}

export async function removeDownload(item: DownloadedVideo): Promise<void> {
  try {
    await FileSystem.deleteAsync(item.uri, { idempotent: true });
  } finally {
    const items = (await getDownloads()).filter(entry => entry.id !== item.id);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }
}
