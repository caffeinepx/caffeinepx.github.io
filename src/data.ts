import type { MusicTrack } from './audio'
import type { DiscordPresence } from './discord'
import xIcon from './assets/X.png'
import xLightIcon from './assets/X-light.png'
import instagramIcon from './assets/instagram.png'
import telegramIcon from './assets/telegram.png'
import githubIcon from './assets/github.png'
import discordIcon from './assets/discord.png'
import steamIcon from './assets/steam.png'

// Static ES imports for every song + thumbnail in src/music/ (safe for filenames
// containing brackets like "[From GTAVI").
import clarityAudio from './music/CLARITY- HARDSTYLE SPED UP (AGARTHA EDIT).mp3'
import clarityCover from './music/CLARITY- HARDSTYLE SPED UP (AGARTHA EDIT).jpg'
import missYouAudio from './music/did i tell u that i miss u (instrumental best part looped) (slowed+reverb).mp3'
import missYouCover from './music/did i tell u that i miss u (instrumental best part looped) (slowed+reverb).jpg'
import flowerAudio from './music/Flower In A Hurricane (feat. Tame Impala, SZA, King Gizzard & the Lizard Wizard) [From GTAVI.mp3'
import flowerCover from './music/Flower In A Hurricane (feat. Tame Impala, SZA, King Gizzard & the Lizard Wizard) [From GTAVI.jpg'
import meantToBeAudio from './music/MEANT TO BE (HARDSTYLE SLOWED).mp3'
import meantToBeCover from './music/MEANT TO BE (HARDSTYLE SLOWED).jpg'
import impostorAudio from './music/Sidney Gish - Impostor Syndrome (best part only).mp3'
import impostorCover from './music/Sidney Gish - Impostor Syndrome (best part only).jpg'
import goldenBrownAudio from './music/The Stranglers-Golden Brown (Slowed Version).mp3'
import goldenBrownCover from './music/The Stranglers-Golden Brown (Slowed Version).jpg'

export const PROFILE = {
  name: 'Caffeine',
  handle: '@caffeine',
  bio: 'just a lil kitten living life',
  deckModel: 'CAFFEINE · DD-1',
}

// ============================================================================
// Live Discord Status & Rich Presence (powered by Lanyard)
// 1. Join https://discord.gg/lanyard so Lanyard tracks your presence.
// 2. Paste your Discord User ID below (e.g. '123456789012345678').
// ============================================================================
export const DISCORD_CONFIG: {
  userId: string
  fallback: DiscordPresence
} = {
  userId: '1217564834825109604',
  fallback: {
    status: 'offline',
    isLive: false,
  },
}

export type SocialId = 'x' | 'instagram' | 'telegram' | 'github' | 'discord' | 'steam'

export type SocialLink = {
  id: SocialId
  label: string
  href: string
  iconUrl: string
  darkIconUrl?: string
}

export const SOCIALS: SocialLink[] = [
  { id: 'x', label: 'X', href: 'https://x.com/CaffeinePX', iconUrl: xIcon, darkIconUrl: xLightIcon },
  { id: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/caffeineepx/', iconUrl: instagramIcon },
  { id: 'telegram', label: 'Telegram', href: 'https://t.me/caffeinepx', iconUrl: telegramIcon },
  { id: 'github', label: 'GitHub', href: 'https://github.com/caffeinepx', iconUrl: githubIcon },
  { id: 'discord', label: 'Discord', href: 'https://discord.com/users/1217564834825109604', iconUrl: discordIcon },
  { id: 'steam', label: 'Steam', href: 'https://steamcommunity.com/id/caffeinepx/', iconUrl: steamIcon },
]

export const FAVORITE_GAMES: string[] = ['minecraft']

export const HOBBIES: string[] = [
  'talking to my wife',
  'eeping',
  'also eeping',
  'shitposing on x',
]

export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: 'clarity-hardstyle',
    title: 'Clarity (Hardstyle)',
    artist: 'prodByLone, FEARZ, Zedd',
    audioUrl: clarityAudio,
    coverUrl: clarityCover,
    length: 89,
  },
  {
    id: 'did-i-tell-u',
    title: 'did i tell u that i miss u',
    artist: 'Forny',
    audioUrl: missYouAudio,
    coverUrl: missYouCover,
    length: 271,
  },
  {
    id: 'flower-in-a-hurricane',
    title: 'Flower In A Hurricane',
    artist: 'Justice, Tame Impala, SZA',
    audioUrl: flowerAudio,
    coverUrl: flowerCover,
    length: 225,
  },
  {
    id: 'meant-to-be',
    title: 'Meant To Be (Hardstyle)',
    artist: 'prodArvee, svdst',
    audioUrl: meantToBeAudio,
    coverUrl: meantToBeCover,
    length: 161,
  },
  {
    id: 'impostor-syndrome',
    title: 'Impostor Syndrome',
    artist: 'Sidney Gish',
    audioUrl: impostorAudio,
    coverUrl: impostorCover,
    length: 123,
  },
  {
    id: 'golden-brown',
    title: 'Golden Brown (Slowed)',
    artist: 'The Stranglers',
    audioUrl: goldenBrownAudio,
    coverUrl: goldenBrownCover,
    length: 202,
  },
]
