# WatchDesk 🖥️📚

> **Distraction-Free Video Learning & Course Studio**  
> Turn YouTube videos and playlists into structured, focused study courses with synchronized timestamped notes, progress tracking, study tasks, and transcripts — without algorithmic distractions.

[![Angular](https://img.shields.io/badge/Angular-21.2-dd0031.svg?style=flat-square&logo=angular)](https://angular.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-38bdf8.svg?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%7C%20Firestore-ffca28.svg?style=flat-square&logo=firebase)](https://firebase.google.com/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20Proxy-f38020.svg?style=flat-square&logo=cloudflare)](https://workers.cloudflare.com/)

---

## 🎯 Motivation

YouTube hosts world-class educational content — from full university computer science lectures (like CS50) to in-depth programming bootcamps. However, the platform is engineered for endless entertainment retention: algorithmic recommendations, clickbait thumbnails, comment arguments, and endless notifications break deep study flow.

**WatchDesk** transforms YouTube into a personal virtual classroom:
- **Zero algorithmic rabbit holes**: No recommended videos, no comment sections, no endless feeds.
- **Deep study companion**: Take notes linked directly to video timestamps. Clicking a note instantly jumps to that exact moment.
- **Course structure**: Automatically organize playlists into manageable lessons with completion checkboxes and persistent progress tracking.
- **Stand-alone learning**: Support for individual videos and curated educational courses.

---

## ✨ Features

- **🎬 Focused 3-Panel Study Studio**:
  - **Left Panel (320px Course Curriculum)**: Numbered lesson indicators (`1`, `2`, `3`...), completion checkmarks, paginated playlist loading (>50 lessons), real batch-fetched video durations, and live progress bars.
  - **Center Panel (Fluid Media Player & Details)**: Contained 16:9 embedded player, integrated playback controls (scrubber bar, 10s skip forward/backward, speed controls `0.75x`–`2x`, Previous/Next lesson buttons, **Auto-Advance** toggle), **Complete & Next** CTA, automatic **Resume Playback Timestamp**, and **Overview** & **Chapters & Summary** tabs (clickable chapters + description key takeaways).
  - **Right Panel (380px Learning Tools, collapsible)**: Dedicated workspace featuring a vertical switcher rail:
    - 📝 **Notes (Default)**: Active timestamp badge (`MM:SS Current video time`), focused note-taking input, one-click `+ Save at MM:SS` button, inline note editing, seekable note history, and **Copy MD / `.md` Markdown export**.
    - 📄 **Interactive Transcript**: Live YouTube captions via the Worker `/transcript` endpoint, spoken-word search, clickable seeking with active line highlight, and graceful empty states.
    - 🗹 **Study Tasks / To-Do**: Video/course action items checklist synced to Firestore with interactive completion toggles.
  - **Topbar (64px)**: Centered search bar pill (`Search courses...`), live progress indicator (`X/Y learning items [▬▬▬] Z%`), bookmarking, account profile, and Sign Out.
- **📝 Synchronized Timestamped Notes & Playback Resume**:
  - Capture, edit, and export notes as Markdown (`&t=...s` links).
  - Click any timestamp tag to seek the player directly to that explanation.
  - Notes, tasks, bookmarks, progress, saved courses, and resume timestamps persist in Cloud Firestore and sync across devices (with `localStorage` fallback for guests).
- **📋 Playlist Course Management**:
  - Converts YouTube playlists into structured courses with lesson indexes.
  - Mark individual lessons as completed, auto-advance on completion, and remove courses or reset progress from Dashboard/Library.
  - Live course progress percentage calculations and bookmarking.
  - Batch duration fetching directly through edge API.
- **🎯 Single Video & Browser Shortcut Mode**:
  - Paste any standalone YouTube link (`/player?v=ID`) or prepend `watchdesk.app/` before a YouTube URL to jump straight into focused study mode.
- **🔍 YouTube Discovery & Search**:
  - Search videos and playlists directly from the app via edge API proxy with URL-preserved query state (`?q=...`).
  - Save any YouTube playlist or video directly into your personal course library with persistent **Saved** status.
- **🔐 Frictionless Authentication & Guest Migration**:
  - **Google Sign-In**: Cloud sync for notes, tasks, bookmarks, saved courses, resume positions, and course progress.
  - **Guest Mode / Anonymous Auth**: Start studying immediately without an account; signing in with Google later automatically migrates local guest progress, notes, tasks, bookmarks, and saved courses to your account.
- **🛡️ Secure Edge API & Transcript Proxy**:
  - Powered by Cloudflare Workers to protect your YouTube Data API key from exposure and serve `/transcript` captions.
  - Edge caching (1h for Data API, 24h for transcripts) to preserve daily YouTube API quota limits.

---

## 🏗️ Architecture & Tech Stack

- **Framework**: [Angular 21](https://angular.dev/) (Standalone components, reactive `signal()` and `computed()` state, modern router guards)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) with custom dark slate/emerald theme tokens
- **Icons**: [Tabler Icons](https://tabler.io/icons)
- **Backend & State**:
  - [Firebase Auth](https://firebase.google.com/docs/auth) (Google OAuth & Anonymous Authentication)
  - [Cloud Firestore](https://firebase.google.com/docs/firestore) (Real-time notes, user bookmarks, course progress)
- **Edge Layer**: [Cloudflare Workers](https://workers.cloudflare.com/) (YouTube Data API v3 proxy with CORS and edge response caching)

---

## 📁 Repository Structure

```text
watchdesk/
├── src/
│   ├── app/
│   │   ├── guards/
│   │   │   ├── auth.guard.ts            # Async auth guard with initialization race resolution
│   │   │   └── youtube-shortcut.guard.ts # Handles watchdesk.app/<youtube-url> shortcuts
│   │   ├── models/
│   │   │   ├── course.ts                # Course interface & lesson relations
│   │   │   ├── lesson.ts                # Lesson structure & completion state
│   │   │   ├── note.ts                  # Timestamped note model
│   │   │   ├── task.ts                  # Study task / to-do model
│   │   │   ├── transcript.ts            # Subtitle / transcript line format
│   │   │   └── user.ts                  # Auth user state
│   │   ├── pages/
│   │   │   ├── dashboard/               # In-progress courses, bookmarks, and quick-start URL input
│   │   │   ├── landing/                 # Hero page with URL launcher and Google/Guest access
│   │   │   ├── library/                 # Course catalog, filter tabs, and progress tracking
│   │   │   ├── player/                  # 3-panel study environment (curriculum, player, tools)
│   │   │   └── search/                  # YouTube search & dynamic course creator
│   │   ├── services/
│   │   │   ├── auth.ts                  # Authentication service, returnUrl & guest migration
│   │   │   ├── firestore.ts             # Firestore synchronization & local storage caching
│   │   │   ├── youtube-api.ts           # YouTube Data API + transcript client
│   │   │   └── youtube-player.ts        # YouTube IFrame API wrapper & playback signals
│   │   └── utils/
│   │       ├── notes-markdown.ts        # Markdown notes exporter with seekable links
│   │       ├── video-chapters.ts        # Video description chapter & summary parser
│   │       └── youtube-url.ts           # Shared YouTube URL / playlist ID extractor
│   └── environments/
│       ├── environment.ts               # Production environment configuration (gitignored)
│       ├── environment.development.ts   # Development environment configuration (gitignored)
│       └── environment.example.ts       # Safe template committed to version control
├── firebase.json                        # Firebase Hosting SPA rewrites & Firestore rules config
├── firestore.rules                      # Production Cloud Firestore security rules
├── angular.json                         # Angular CLI build & workspace config
└── package.json

# Note: Cloudflare Worker is deployed via Cloudflare Dashboard (see Getting Started §4)
```

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v20+ recommended)
- [npm](https://www.npmjs.com/) (v10+ or v11+)
- A [Firebase Project](https://console.firebase.google.com/)
- (Optional, recommended) [Cloudflare](https://dash.cloudflare.com/) account for the YouTube API Proxy

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/aakash-kapoor/watchdesk.git
cd watchdesk
npm install
```

### 2. Configure Environment Variables

Create your environment configuration from the provided template:

```bash
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/environments/environment.example.ts src/environments/environment.development.ts
```

Open `src/environments/environment.ts` and fill in your Firebase project configuration and your Cloudflare Worker proxy URL:

```typescript
export const environment = {
  production: true,
  youtubeProxyUrl: 'https://your-worker-subdomain.workers.dev', // Add your Cloudflare Worker URL here
  firebase: {
    apiKey: "YOUR_FIREBASE_API_KEY",
    authDomain: "your-app.firebaseapp.com",
    projectId: "your-app",
    storageBucket: "your-app.firebasestorage.app",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID",
    measurementId: "YOUR_MEASUREMENT_ID"
  }
};
```

> [!NOTE]
> `src/environments/environment.ts` and `src/environments/environment.development.ts` are listed in `.gitignore` to prevent committing secrets to source control.

### 3. Firebase Console Setup & Hosting

1. **Enable Authentication**:
   - Navigate to **Firebase Console → Build → Authentication → Sign-in method**.
   - Enable **Google**.
   - Enable **Anonymous** (allows guest learners to persist data across page reloads).
   - Under **Authentication → Settings → Authorized domains**, ensure your deployed Firebase Hosting domain(s) are listed.
2. **Deploy Firestore Rules & Hosting**:
   - Install the Firebase CLI if needed: `npm install -g firebase-tools`
   - Build and deploy both Hosting (`dist/watchdesk/browser` via [firebase.json](./firebase.json)) and [firestore.rules](./firestore.rules):
     ```bash
     npm run build
     firebase deploy
     ```
     Or deploy rules only:
     ```bash
     firebase deploy --only firestore:rules
     ```

### 4. Cloudflare Worker Proxy Setup (Dashboard)

To enable live YouTube search and dynamic playlist metadata without leaking your YouTube Data API key:

1. **Create the Worker**:
   - Go to [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Compute (Workers) → Workers & Pages → Create Application → Create Worker**.
   - Name your worker (e.g., `watchdesk-youtube-proxy`).
2. **Add Your YouTube API Key Secret**:
   - In your worker dashboard, go to **Settings → Variables and Secrets**.
   - Add a Secret named `YOUTUBE_API_KEY` and paste your YouTube Data API v3 key.
3. **Paste the Worker Script**:
   - Click **Edit code** and paste the following lightweight proxy script:

```javascript
/**
 * WatchDesk - Cloudflare Worker YouTube API & Transcript Proxy
 */
const ALLOWED_ORIGINS = new Set([
  'http://localhost:4200',
  'https://watchdesk-ng.web.app',
  'https://watchdesk-ng.firebaseapp.com',
  'https://watchdesk.app',
]);

function getCorsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://watchdesk-ng.web.app';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const ALLOWED_YT_ENDPOINTS = new Set(['videos', 'playlistItems', 'playlists', 'search']);

function jsonResponse(payload, status = 200, corsHeaders = {}, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=UTF-8',
      ...extraHeaders,
    },
  });
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(parseInt(code, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function pickPreferredTrack(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) return null;
  const englishManual = tracks.find(
    (t) => t.languageCode?.toLowerCase().startsWith('en') && t.kind !== 'asr'
  );
  if (englishManual) return englishManual;
  const englishAuto = tracks.find((t) => t.languageCode?.toLowerCase().startsWith('en'));
  if (englishAuto) return englishAuto;
  return tracks[0];
}

function parseJson3Transcript(data) {
  const events = Array.isArray(data?.events) ? data.events : [];
  const lines = [];
  for (const ev of events) {
    if (!Array.isArray(ev.segs)) continue;
    const rawText = ev.segs.map((s) => s.utf8 || '').join('');
    const text = decodeHtmlEntities(rawText);
    if (!text) continue;
    const start = Math.max(0, Math.floor((ev.tStartMs || 0) / 1000));
    const dur = Math.max(1, Math.round((ev.dDurationMs || 3000) / 1000));
    lines.push({ start, dur, text });
  }
  return lines;
}

function parseXmlTranscript(xml) {
  const lines = [];
  const regex = /<text\b[^>]*start="([\d.]+)"(?:[^>]*dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    const start = Math.max(0, Math.floor(parseFloat(match[1]) || 0));
    const dur = Math.max(1, Math.round(parseFloat(match[2]) || 3));
    const text = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, ''));
    if (text) {
      lines.push({ start, dur, text });
    }
  }
  return lines;
}

async function fetchCaptionTracks(videoId) {
  try {
    const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            hl: 'en',
          },
        },
      }),
    });
    if (playerRes.ok) {
      const data = await playerRes.json();
      const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      if (Array.isArray(tracks) && tracks.length > 0) {
        return tracks;
      }
    }
  } catch {
    // Fall back to watch page HTML extraction
  }

  const watchRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
    headers: {
      'Accept-Language': 'en-US,en;q=0.9',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
    },
  });
  if (!watchRes.ok) return [];
  const html = await watchRes.text();
  const match = html.match(/"captionTracks":(\[.*?\])/);
  if (!match) return [];
  try {
    return JSON.parse(match[1]);
  } catch {
    return [];
  }
}

async function handleTranscriptRequest(incomingUrl, corsHeaders) {
  const videoId = (incomingUrl.searchParams.get('v') || incomingUrl.searchParams.get('videoId') || '').trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return jsonResponse(
      { error: 'Valid 11-character YouTube videoId (?v=...) is required.' },
      400,
      corsHeaders
    );
  }

  try {
    const tracks = await fetchCaptionTracks(videoId);
    const track = pickPreferredTrack(tracks);
    if (!track?.baseUrl) {
      return jsonResponse({ videoId, language: null, lines: [] }, 200, corsHeaders, {
        'Cache-Control': 'public, max-age=3600',
      });
    }

    const jsonUrl = new URL(track.baseUrl);
    jsonUrl.searchParams.set('fmt', 'json3');

    let lines = [];
    const capRes = await fetch(jsonUrl.toString(), {
      cf: { cacheTtl: 86400, cacheEverything: true },
    });

    if (capRes.ok) {
      const text = await capRes.text();
      if (text.trim().startsWith('{')) {
        lines = parseJson3Transcript(JSON.parse(text));
      } else if (text.includes('<text')) {
        lines = parseXmlTranscript(text);
      }
    }

    if (lines.length === 0) {
      const xmlRes = await fetch(track.baseUrl, {
        cf: { cacheTtl: 86400, cacheEverything: true },
      });
      if (xmlRes.ok) {
        lines = parseXmlTranscript(await xmlRes.text());
      }
    }

    return jsonResponse(
      {
        videoId,
        language: track.languageCode || null,
        lines,
      },
      200,
      corsHeaders,
      { 'Cache-Control': 'public, max-age=86400' }
    );
  } catch (err) {
    return jsonResponse(
      { error: 'Failed to fetch transcript', details: err.message, lines: [] },
      502,
      corsHeaders
    );
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const corsHeaders = getCorsHeaders(request);

    if (request.method === 'OPTIONS') {
      if (origin && !ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse({ error: 'Origin not allowed' }, 403, corsHeaders);
    }

    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
    }

    const incomingUrl = new URL(request.url);
    const endpoint = incomingUrl.pathname.replace(/^\/+/, '').split('/')[0];

    if (endpoint === 'transcript') {
      return handleTranscriptRequest(incomingUrl, corsHeaders);
    }

    const apiKey = env.YOUTUBE_API_KEY;
    if (!apiKey) {
      return jsonResponse(
        { error: 'YOUTUBE_API_KEY secret is not configured in Cloudflare Worker.' },
        500,
        corsHeaders
      );
    }

    if (!ALLOWED_YT_ENDPOINTS.has(endpoint)) {
      return jsonResponse(
        {
          error: `Endpoint '/${endpoint}' is not allowed. Supported: ${Array.from(ALLOWED_YT_ENDPOINTS).join(', ')}, transcript`,
        },
        400,
        corsHeaders
      );
    }

    const targetUrl = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
    for (const [key, val] of incomingUrl.searchParams.entries()) {
      if (key !== 'key') {
        targetUrl.searchParams.set(key, val);
      }
    }
    targetUrl.searchParams.set('key', apiKey);

    try {
      const response = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json' },
        cf: {
          cacheTtl: 3600,
          cacheEverything: true,
        },
      });

      const body = await response.text();

      return new Response(body, {
        status: response.status,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=UTF-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    } catch (err) {
      return jsonResponse(
        { error: 'Failed to fetch from YouTube API', details: err.message },
        502,
        corsHeaders
      );
    }
  },
};
```

4. **Deploy & Copy URL**:
   - Click **Deploy**.
   - Copy your deployed worker URL (e.g. `https://watchdesk-youtube-proxy.<subdomain>.workers.dev`) into `youtubeProxyUrl` in your `src/environments/environment.ts`.

---

## 💻 Development Commands

| Command | Description |
| :--- | :--- |
| `npm start` | Launches development server on `http://localhost:4200/` with live reload |
| `npm run build` | Compiles an optimized production bundle to the `dist/watchdesk` folder |
| `npx tsc --noEmit` | Performs strict TypeScript type checks without emitting output |
| `npm test` | Runs unit tests using the Angular test runner |

---

## 🔒 Security & Firestore Rules

WatchDesk enforces strict user data isolation via [firestore.rules](./firestore.rules):

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // User private data: only the authenticated owner has access
    // (bookmarks, notes, tasks, progress, saved courses, resume timestamps)
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    // Community courses: public read, creator-only create/update/delete
    match /courses/{courseId} {
      allow read: if true;
      allow create: if request.auth != null
                    && request.resource.data.createdBy == request.auth.uid;
      allow update: if request.auth != null
                    && resource.data.createdBy == request.auth.uid
                    && request.resource.data.createdBy == resource.data.createdBy;
      allow delete: if request.auth != null
                    && resource.data.createdBy == request.auth.uid;
    }
  }
}
```

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check out the issues tab or submit a pull request.

---

## 📄 License

This project is licensed under the MIT License.
