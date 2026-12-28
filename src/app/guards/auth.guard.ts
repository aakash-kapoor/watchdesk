import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';

export const authGuard: CanActivateFn = async (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // Wait for Firebase to resolve auth state
  if (auth.isLoading()) {
    await new Promise<void>((resolve) => {
      const interval = setInterval(() => {
        if (!auth.isLoading()) {
          clearInterval(interval);
          resolve();
        }
      }, 50);
    });
  }

  // If already logged in, allow access
  if (auth.isLoggedIn()) {
    return true;
  }

  // Check if there is an existing guest user in storage
  const guest = localStorage.getItem('watchdesk_guest_user');
  if (guest) {
    try {
      auth.currentUser.set(JSON.parse(guest));
      auth.isLoggedIn.set(true);
      return true;
    } catch {}
  }

  // Redirect to landing
  return router.createUrlTree(['/'], { queryParams: { returnUrl: state.url } });
};
