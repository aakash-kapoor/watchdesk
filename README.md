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
  - **Left Panel (320px Course Curriculum)**: Numbered lesson indicators (`1`, `2`, `3`...), completion checkmarks, real batch-fetched video durations, and live progress bars.
  - **Center Panel (Fluid Media Player & Details)**: Contained 16:9 embedded player, integrated playback controls (scrubber bar, 10s skip forward/backward, speed controls `0.75x`–`2x`), bold video title heading, and **Overview** & **Summary** tabs.
  - **Right Panel (380px Learning Tools)**: Dedicated workspace featuring a vertical switcher rail:
    - 📝 **Notes (Default)**: Active timestamp badge (`MM:SS Current video time`), focused note-taking input, one-click `+ Save at MM:SS` button, and seekable note history.
    - 📄 **Interactive Transcript**: Clickable transcript seeking with active line highlight and graceful empty states.
    - 🗹 **Study Tasks / To-Do**: Video/course action items checklist with interactive completion toggles.
  - **Topbar (64px)**: Centered search bar pill (`Search courses...`), live progress indicator (`X/Y learning items [▬▬▬] Z%`), bookmarking, and account profile.
- **📝 Synchronized Timestamped Notes**:
  - Capture notes in real time while watching.
  - Automatically tags each note with the video's current playback timestamp.
  - Click any timestamp tag to seek the player directly to that explanation.
  - Notes persist in Cloud Firestore and sync across your devices (with localStorage fallback for guests).
- **📋 Playlist Course Management**:
  - Converts YouTube playlists into structured courses with lesson indexes.
  - Mark individual lessons as completed.
  - Live course progress percentage calculations.
  - Bookmark courses to your personal library.
  - Batch duration fetching directly through edge API.
- **🎯 Single Video Mode**:
  - Paste any standalone YouTube link (`/player?v=ID`) to enter focused study mode without requiring a playlist.
- **🔍 YouTube Discovery & Search**:
  - Search videos and playlists directly from the app via edge API proxy.
  - Save any YouTube playlist or video directly into your custom course library with live lessons.
- **🔐 Frictionless Authentication**:
  - **Google Sign-In**: Cloud sync for notes, bookmarks, and course progress.
  - **Guest Mode / Anonymous Auth**: Start studying immediately without an account; your progress and notes are stored locally and can transition seamlessly.
- **🛡️ Secure Edge API Proxy**:
  - Powered by Cloudflare Workers to protect your YouTube Data API key from exposure.
  - 1-hour edge caching to preserve daily YouTube API quota limits.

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
│   │   │   └── auth.guard.ts        # Async auth guard with initialization race resolution
│   │   ├── models/
│   │   │   ├── course.ts            # Course interface & lesson relations
│   │   │   ├── lesson.ts            # Lesson structure & completion state
│   │   │   ├── note.ts              # Timestamped note model
│   │   │   ├── transcript.ts        # Subtitle / transcript line format
│   │   │   └── user.ts              # Auth user state
│   │   ├── pages/
│   │   │   ├── dashboard/           # In-progress courses, bookmarks, and quick-start URL input
│   │   │   ├── landing/             # Hero page with URL launcher and Google/Guest access
│   │   │   ├── library/             # Course catalog, filter tabs, and progress tracking
│   │   │   ├── player/              # 3-panel study environment (curriculum, player, tools)
│   │   │   └── search/              # YouTube search & dynamic course creator
│   │   └── services/
│   │       ├── auth.ts              # Authentication service & initials helper
│   │       ├── firestore.ts         # Firestore synchronization & local storage caching
│   │       ├── youtube-api.ts       # YouTube Data API client with batch duration fetching
│   │       └── youtube-player.ts    # YouTube IFrame API wrapper & playback signals
│   └── environments/
│       ├── environment.ts           # Production environment configuration
│       ├── environment.development.ts # Development environment configuration
│       └── environment.example.ts   # Safe template committed to version control
├── firestore.rules                  # Production Cloud Firestore security rules
├── angular.json                     # Angular CLI build & workspace config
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

### 3. Firebase Console Setup

1. **Enable Authentication**:
   - Navigate to **Firebase Console → Build → Authentication → Sign-in method**.
   - Enable **Google**.
   - Enable **Anonymous** (allows guest learners to persist data across page reloads).
2. **Deploy Firestore Rules**:
   - Install the Firebase CLI if needed: `npm install -g firebase-tools`
   - Deploy the project rules:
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
 * WatchDesk - Cloudflare Worker YouTube API Proxy
 */
const ALLOWED_ORIGINS = [
  'http://localhost:4200',
  'https://watchdesk.web.app',
  'https://watchdesk.firebaseapp.com',
];

function getCorsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const isAllowed = ALLOWED_ORIGINS.includes(origin) || origin.endsWith('.web.app');
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

const ALLOWED_ENDPOINTS = new Set(['videos', 'playlistItems', 'playlists', 'search']);

export default {
  async fetch(request, env) {
    const corsHeaders = getCorsHeaders(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const apiKey = env.YOUTUBE_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'YOUTUBE_API_KEY secret is not configured in Cloudflare Worker.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const incomingUrl = new URL(request.url);
    const endpoint = incomingUrl.pathname.replace(/^\/+/, '').split('/')[0];

    if (!ALLOWED_ENDPOINTS.has(endpoint)) {
      return new Response(
        JSON.stringify({ error: `Endpoint '/${endpoint}' is not allowed. Supported: ${Array.from(ALLOWED_ENDPOINTS).join(', ')}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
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
        headers: { 'Accept': 'application/json' },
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
      return new Response(JSON.stringify({ error: 'Failed to fetch from YouTube API', details: err.message }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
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
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    // Community courses: public read, authenticated write
    match /courses/{courseId} {
      allow read: if true;
      allow write: if request.auth != null;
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
