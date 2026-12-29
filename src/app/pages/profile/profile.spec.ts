import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';
import { Profile } from './profile';

describe('Profile', () => {
  let component: Profile;
  let fixture: ComponentFixture<Profile>;
  let updateDisplayNameMock: ReturnType<typeof vi.fn>;
  let savePreferencesMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    updateDisplayNameMock = vi.fn().mockResolvedValue(undefined);
    savePreferencesMock = vi.fn().mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [Profile],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({
              uid: 'u1',
              displayName: 'Aakash',
              email: 'aakash@example.com',
              photoURL: '',
              isAnonymous: false,
            }),
            getUserInitials: () => 'A',
            updateUserDisplayName: updateDisplayNameMock,
            loginWithGoogle: vi.fn(),
            logout: vi.fn(),
          },
        },
        {
          provide: FirestoreService,
          useValue: {
            communityCourses: signal([{ id: 'c1' }, { id: 'c2' }]),
            progressMap: signal({ c1: { completedLessons: ['1', '2'], progressPercent: 50 } }),
            getBookmarks: () => signal(['c1']),
            notes: signal([{ id: 'n1' }]),
            preferences: signal({ defaultPlaybackRate: 1.25, defaultAutoAdvance: false }),
            getTotalSavedNotesCount: () => 4,
            savePreferences: savePreferencesMock,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Profile);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should display account stats and preferences from services', () => {
    expect(component).toBeTruthy();
    expect(component.auditedCoursesCount()).toBe(2);
    expect(component.completedLessonsCount()).toBe(2);
    expect(component.bookmarkedCount()).toBe(1);
    expect(component.savedNotesCount()).toBe(4);
    expect(component.defaultPlaybackRate).toBe(1.25);
    expect(component.defaultAutoAdvance).toBe(false);
  });

  it('should update display name and playback preferences', async () => {
    component.displayName = 'Aakash Kapoor';
    await component.saveDisplayName();
    expect(updateDisplayNameMock).toHaveBeenCalledWith('Aakash Kapoor');

    component.defaultPlaybackRate = 1.5;
    component.defaultAutoAdvance = true;
    await component.savePreferences();
    expect(savePreferencesMock).toHaveBeenCalledWith({
      defaultPlaybackRate: 1.5,
      defaultAutoAdvance: true,
    });
  });
});
