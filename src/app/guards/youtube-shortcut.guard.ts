import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';
import { extractYouTubeIds } from '../utils/youtube-url';
import { restoreGuestFromStorage, waitForAuthResolution } from './auth.guard';

/**
 * Intercepts unknown paths like `/https://www.youtube.com/watch?v=...`
 * (the watchdesk-ng.web.app/ browser shortcut) and opens them directly in `/player`.
 */
export const youtubeShortcutGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const ids = extractYouTubeIds(state.url, { allowBareId: false });

  if (!ids) {
    return router.createUrlTree(['/']);
  }

  const auth = inject(AuthService);
  await waitForAuthResolution(auth);

  if (!auth.isLoggedIn() && !restoreGuestFromStorage(auth)) {
    try {
      await auth.loginAnonymously({ navigate: false });
    } catch {
      return router.createUrlTree(['/']);
    }
  }

  return router.createUrlTree(['/player'], {
    queryParams: {
      list: ids.playlistId || undefined,
      v: ids.videoId || undefined,
    },
  });
};
