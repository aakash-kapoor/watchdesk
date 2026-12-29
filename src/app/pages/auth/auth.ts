import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-auth',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './auth.html',
  styleUrl: './auth.scss',
})
export class AuthPage implements OnInit {
  readonly auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly mode = signal<'signin' | 'signup'>('signin');
  readonly showPassword = signal<boolean>(false);
  readonly resetMode = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly infoMessage = signal<string>('');

  displayName = '';
  email = '';
  password = '';
  private returnUrl?: string;

  ngOnInit() {
    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      if (params['mode'] === 'signup') {
        this.mode.set('signup');
      } else if (params['mode'] === 'signin') {
        this.mode.set('signin');
      }
      this.returnUrl = typeof params['returnUrl'] === 'string' ? params['returnUrl'] : undefined;

      if (this.auth.isLoggedIn() && !this.auth.currentUser()?.isAnonymous) {
        const target =
          this.returnUrl && this.returnUrl.startsWith('/') ? this.returnUrl : '/dashboard';
        this.router.navigateByUrl(target);
      }
    });
  }

  switchMode(next: 'signin' | 'signup') {
    this.mode.set(next);
    this.resetMode.set(false);
    this.errorMessage.set('');
    this.infoMessage.set('');
  }

  openResetMode() {
    this.resetMode.set(true);
    this.errorMessage.set('');
    this.infoMessage.set('');
  }

  async submitEmailAuth() {
    const email = this.email.trim();
    const password = this.password;

    if (!email || !password) {
      this.errorMessage.set('Please enter both your email address and password.');
      return;
    }

    if (this.mode() === 'signup' && password.length < 6) {
      this.errorMessage.set('Password must be at least 6 characters.');
      return;
    }

    this.errorMessage.set('');
    this.infoMessage.set('');
    this.isSubmitting.set(true);

    try {
      if (this.mode() === 'signup') {
        await this.auth.signUpWithEmail(this.displayName, email, password, {
          returnUrl: this.returnUrl,
        });
      } else {
        await this.auth.loginWithEmail(email, password, {
          returnUrl: this.returnUrl,
        });
      }
    } catch (err) {
      this.errorMessage.set(this.auth.getAuthErrorMessage(err));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async sendResetEmail() {
    const email = this.email.trim();
    if (!email) {
      this.errorMessage.set('Enter your email address to receive a password reset link.');
      return;
    }

    this.errorMessage.set('');
    this.infoMessage.set('');
    this.isSubmitting.set(true);

    try {
      await this.auth.sendPasswordReset(email);
      this.infoMessage.set(`Password reset email sent to ${email}. Check your inbox.`);
      this.resetMode.set(false);
    } catch (err) {
      this.errorMessage.set(this.auth.getAuthErrorMessage(err));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async signInWithGoogle() {
    this.errorMessage.set('');
    this.infoMessage.set('');
    this.isSubmitting.set(true);
    try {
      await this.auth.loginWithGoogle({ returnUrl: this.returnUrl });
    } catch (err) {
      this.errorMessage.set(this.auth.getAuthErrorMessage(err));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async continueAsGuest() {
    this.errorMessage.set('');
    this.isSubmitting.set(true);
    try {
      await this.auth.loginAnonymously({ returnUrl: this.returnUrl });
    } catch (err) {
      this.errorMessage.set(this.auth.getAuthErrorMessage(err));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
