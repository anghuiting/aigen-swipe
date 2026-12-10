// App-wide constants. Nothing here may identify the user (this repo is public).

export const CLIENT_ID = 'a0eb9e4e7b4d4edb93730ed7ce61098f';

export const SCOPES = [
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
  'playlist-modify-private',
].join(' ');

// Display name for the user's Liked Songs when treated as a source.
export const LIKED_NAME = '已点赞的歌曲';

export const LANGS = ['华语', '粤语', '英文', '韩文', '日文', '泰语', '其他'];
export const STYLES = ['流行', 'R&B', '嘻哈', '摇滚·独立', '民谣·唱作', '电子·舞曲', '古风', '原声带', '爵士·灵魂', '纯音乐'];

// Playlists this app may write to.
export const AIGEN_RE = /^AIGEN\[.+\]$/;

// Must exactly match a Redirect URI registered in the Spotify dashboard.
export function redirectUri(loc = location) {
  return loc.origin + loc.pathname.replace(/index\.html$/, '');
}
