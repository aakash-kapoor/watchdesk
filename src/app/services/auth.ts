import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  getAuth,
  signInWithPopup,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';

export const FIREBASE_AUTH_API = new InjectionToken('FIREBASE_AUTH_API', {
  providedIn: 'root',
  factory: () => ({
    getAuth,
    signInWithPopup,
    signInAnonymously,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
    updateProfile,
    GoogleAuthProvider,
    signOut,
    onAuthStateChanged,
  }),
});

export interface GuestUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  isAnonymous: boolean;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private fbAuth = inject(FIREBASE_AUTH_API);
  private auth = this.fbAuth.getAuth();
  private provider = new this.fbAuth.GoogleAuthProvider();

  currentUser = signal<User | GuestUser | null>(null);
  isLoggedIn = signal<boolean>(false);
  isLoading = signal<boolean>(true);
  private pendingGuestMigrationUid: string | null = null;

  constructor(private router: Router) {
    this.fbAuth.onAuthStateChanged(this.auth, (user) => {
      if (user) {
        this.currentUser.set(user);
        this.isLoggedIn.set(true);
      } else {
        // Check if there was an active guest session in localStorage
        const savedGuest = localStorage.getItem('watchdesk_guest_user');
        if (savedGuest) {
          try {
            this.currentUser.set(JSON.parse(savedGuest));
            this.isLoggedIn.set(true);
          } catch {
            this.currentUser.set(null);
            this.isLoggedIn.set(false);
          }
        } else {
          this.currentUser.set(null);
          this.isLoggedIn.set(false);
        }
      }
      this.isLoading.set(false);
    });
  }

  getUserInitials(): string {
    const user = this.currentUser();
    if (!user) return 'G';
    if (user.displayName) {
      return user.displayName
        .split(' ')
        .map((p: string) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
    }
    return user.email ? user.email.slice(0, 2).toUpperCase() : 'WD';
  }

  private navigateAfterLogin(redirectUrl?: string) {
    const queryReturnUrl = this.router.parseUrl(this.router.url).queryParams['returnUrl'];
    const target = redirectUrl || queryReturnUrl || '/dashboard';
    const safeTarget = typeof target === 'string' && target.startsWith('/') ? target : '/dashboard';
    this.router.navigateByUrl(safeTarget);
  }

  consumePendingGuestMigrationUid(targetUid: string): string | null {
    const uid = this.pendingGuestMigrationUid;
    if (!uid || uid === targetUid) return null;
    this.pendingGuestMigrationUid = null;
    return uid;
  }

  private captureGuestUidForMigration() {
    const prevUser = this.currentUser();
    let prevGuestUid = prevUser?.isAnonymous ? prevUser.uid : null;
    if (!prevGuestUid) {
      const savedGuest = localStorage.getItem('watchdesk_guest_user');
      if (savedGuest) {
        try {
          prevGuestUid = JSON.parse(savedGuest)?.uid || null;
        } catch {}
      }
    }
    this.pendingGuestMigrationUid = prevGuestUid;
  }

  async loginWithGoogle(options: { navigate?: boolean; returnUrl?: string } = {}) {
    const { navigate = true, returnUrl } = options;
    this.captureGuestUidForMigration();

    try {
      const result = await this.fbAuth.signInWithPopup(this.auth, this.provider);
      localStorage.removeItem('watchdesk_guest_user');
      this.currentUser.set(result.user);
      this.isLoggedIn.set(true);
      if (navigate) {
        this.navigateAfterLogin(returnUrl);
      }
      return result.user;
    } catch (error) {
      this.pendingGuestMigrationUid = null;
      console.error('Login error:', error);
      throw error;
    }
  }

  async loginWithEmail(
    email: string,
    password: string,
    options: { navigate?: boolean; returnUrl?: string } = {}
  ) {
    const { navigate = true, returnUrl } = options;
    this.captureGuestUidForMigration();

    try {
      const result = await this.fbAuth.signInWithEmailAndPassword(this.auth, email.trim(), password);
      localStorage.removeItem('watchdesk_guest_user');
      this.currentUser.set(result.user);
      this.isLoggedIn.set(true);
      if (navigate) {
        this.navigateAfterLogin(returnUrl);
      }
      return result.user;
    } catch (error) {
      this.pendingGuestMigrationUid = null;
      console.error('Email login error:', error);
      throw error;
    }
  }

  async signUpWithEmail(
    displayName: string,
    email: string,
    password: string,
    options: { navigate?: boolean; returnUrl?: string } = {}
  ) {
    const { navigate = true, returnUrl } = options;
    this.captureGuestUidForMigration();

    try {
      const result = await this.fbAuth.createUserWithEmailAndPassword(
        this.auth,
        email.trim(),
        password
      );
      const cleanName = displayName.trim();
      if (cleanName && this.fbAuth.updateProfile) {
        await this.fbAuth.updateProfile(result.user, { displayName: cleanName });
      }
      localStorage.removeItem('watchdesk_guest_user');
      this.currentUser.set(
        cleanName ? ({ ...result.user, displayName: cleanName } as User) : result.user
      );
      this.isLoggedIn.set(true);
      if (navigate) {
        this.navigateAfterLogin(returnUrl);
      }
      return result.user;
    } catch (error) {
      this.pendingGuestMigrationUid = null;
      console.error('Sign up error:', error);
      throw error;
    }
  }

  async sendPasswordReset(email: string) {
    await this.fbAuth.sendPasswordResetEmail(this.auth, email.trim());
  }

  async updateUserDisplayName(displayName: string) {
    const clean = displayName.trim();
    if (!clean) return;
    const user = this.currentUser();
    if (!user) return;

    if (user.uid.startsWith('guest_')) {
      const updatedGuest: GuestUser = {
        uid: user.uid,
        displayName: clean,
        email: user.email || 'guest@watchdesk.local',
        photoURL: user.photoURL || '',
        isAnonymous: true,
      };
      localStorage.setItem('watchdesk_guest_user', JSON.stringify(updatedGuest));
      this.currentUser.set(updatedGuest);
      return;
    }

    if (this.fbAuth.updateProfile) {
      await this.fbAuth.updateProfile(user as User, { displayName: clean });
      this.currentUser.set({ ...user, displayName: clean } as User);
    }
  }

  getAuthErrorMessage(error: unknown): string {
    const code = (error as { code?: string })?.code || '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email or password. Please check your credentials and try again.';
      case 'auth/email-already-in-use':
        return 'An account with this email already exists. Try signing in instead.';
      case 'auth/weak-password':
        return 'Password should be at least 6 characters long.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a moment and try again.';
      case 'auth/popup-closed-by-user':
        return 'Google sign-in popup was closed before completing.';
      default:
        return (error as { message?: string })?.message || 'Authentication failed. Please try again.';
    }
  }

  async loginAnonymously(options: { navigate?: boolean; returnUrl?: string } = {}) {
    const { navigate = true, returnUrl } = options;
    try {
      const result = await this.fbAuth.signInAnonymously(this.auth);
      localStorage.removeItem('watchdesk_guest_user');
      this.currentUser.set(result.user);
      this.isLoggedIn.set(true);
      if (navigate) {
        this.navigateAfterLogin(returnUrl);
      }
      return result.user;
    } catch (error) {
      console.warn('Firebase anonymous login failed or not enabled. Using local guest mode fallback:', error);
      const guestUser = {
        uid: 'guest_' + Math.random().toString(36).substring(2, 10),
        displayName: 'Guest Learner',
        email: 'guest@watchdesk.local',
        photoURL: '',
        isAnonymous: true
      };
      localStorage.setItem('watchdesk_guest_user', JSON.stringify(guestUser));
      this.currentUser.set(guestUser);
      this.isLoggedIn.set(true);
      this.isLoading.set(false);
      if (navigate) {
        this.navigateAfterLogin(returnUrl);
      }
      return guestUser;
    }
  }

  async logout() {
    try {
      localStorage.removeItem('watchdesk_guest_user');
      localStorage.removeItem('watchdesk_last_session');
      await this.fbAuth.signOut(this.auth);
    } catch (error) {
      console.warn('SignOut warning:', error);
    } finally {
      this.currentUser.set(null);
      this.isLoggedIn.set(false);
      this.router.navigate(['/']);
    }
  }
}

export { AuthService as Auth };