import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';

export async function waitForAuthResolution(auth: AuthService): Promise<void> {
  if (!auth.isLoading()) return;

  await new Promise<void>((resolve) => {
    const interval = setInterval(() => {
      if (!auth.isLoading()) {
        clearInterval(interval);
        resolve();
      }
    }, 50);
  });
}

export function restoreGuestFromStorage(auth: AuthService): boolean {
  const guest = localStorage.getItem('watchdesk_guest_user');
  if (!guest) return false;

  try {
    auth.currentUser.set(JSON.parse(guest));
    auth.isLoggedIn.set(true);
    return true;
  } catch {
    return false;
  }
}

export const authGuard: CanActivateFn = async (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await waitForAuthResolution(auth);

  if (auth.isLoggedIn()) {
    return true;
  }

  if (restoreGuestFromStorage(auth)) {
    return true;
  }

  return router.createUrlTree(['/'], { queryParams: { returnUrl: state.url } });
};
