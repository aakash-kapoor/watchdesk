import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';
import { Library } from './library';

describe('Library', () => {
  let component: Library;
  let fixture: ComponentFixture<Library>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Library],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(null),
            getUserInitials: () => 'G',
            loginWithGoogle: vi.fn(),
          },
        },
        {
          provide: FirestoreService,
          useValue: {
            getBookmarks: () => signal([]),
            getCommunityCourses: () => signal([]),
            progressMap: signal({}),
            getProgress: () => ({ completedLessons: [], progressPercent: 0 }),
            bookmarkCourse: vi.fn(),
            canDeleteCourse: () => false,
            deleteCourse: vi.fn(),
            removeCourseProgress: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Library);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
