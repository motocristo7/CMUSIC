import { isSafeHttpUrl } from './chords';

export interface DetectedAudioLink {
  platform: string;
  kind: 'youtube' | 'spotify' | 'soundcloud' | 'apple' | 'deezer' | 'other';
  embedUrl?: string;
  embedHeight?: number;
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function extractSpotifyEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'open.spotify.com') return null;
    const parts = parsed.pathname.split('/').filter(Boolean);
    // Optional locale prefix e.g. /intl-es/track/ID
    const cleanParts = parts[0]?.startsWith('intl-') ? parts.slice(1) : parts;
    const type = cleanParts[0];
    const id = cleanParts[1];
    if (
      (type === 'track' || type === 'album' || type === 'playlist' || type === 'episode') &&
      id &&
      /^[a-zA-Z0-9]+$/.test(id)
    ) {
      return `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`;
    }
  } catch {
    return null;
  }
  return null;
}

export function detectAudioPlatform(rawUrl: string): DetectedAudioLink {
  if (!isSafeHttpUrl(rawUrl)) {
    return { platform: 'Plataforma de Audio', kind: 'other' };
  }

  const ytId = extractYouTubeVideoId(rawUrl);
  if (ytId) {
    const isYtMusic = rawUrl.toLowerCase().includes('music.youtube.com');
    return {
      platform: isYtMusic ? 'YouTube Music' : 'YouTube',
      kind: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytId}`,
      embedHeight: 220,
    };
  }

  const spotifyEmbed = extractSpotifyEmbedUrl(rawUrl);
  if (spotifyEmbed) {
    return {
      platform: 'Spotify',
      kind: 'spotify',
      embedUrl: spotifyEmbed,
      embedHeight: 152,
    };
  }

  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      return {
        platform: host.includes('music.') ? 'YouTube Music' : 'YouTube',
        kind: 'youtube',
      };
    }
    if (host.includes('spotify.com')) {
      return { platform: 'Spotify', kind: 'spotify' };
    }
    if (host.includes('soundcloud.com')) {
      return { platform: 'SoundCloud', kind: 'soundcloud' };
    }
    if (host.includes('music.apple.com') || host.includes('itunes.apple.com')) {
      return { platform: 'Apple Music', kind: 'apple' };
    }
    if (host.includes('deezer.com')) {
      return { platform: 'Deezer', kind: 'deezer' };
    }
    if (host.includes('tidal.com')) {
      return { platform: 'TIDAL', kind: 'other' };
    }
    if (host.includes('audiomack.com')) {
      return { platform: 'Audiomack', kind: 'other' };
    }
    if (host.includes('bandcamp.com')) {
      return { platform: 'Bandcamp', kind: 'other' };
    }
    if (host.includes('drive.google.com')) {
      return { platform: 'Google Drive', kind: 'other' };
    }
  } catch {
    // ignore
  }

  return { platform: 'Plataforma de Audio', kind: 'other' };
}
