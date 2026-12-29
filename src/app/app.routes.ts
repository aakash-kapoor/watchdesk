import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { youtubeShortcutGuard } from './guards/youtube-shortcut.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing),
  },
  {
    path: 'auth',
    loadComponent: () => import('./pages/auth/auth').then((m) => m.AuthPage),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/profile/profile').then((m) => m.Profile),
  },
  {
    path: 'player',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/player/player').then((m) => m.Player),
  },
  {
    path: 'library',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/library/library').then((m) => m.Library),
  },
  {
    path: 'search',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/search/search').then((m) => m.Search),
  },
  {
    path: '**',
    canActivate: [youtubeShortcutGuard],
    loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing),
  },
];