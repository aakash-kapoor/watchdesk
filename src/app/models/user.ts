export interface AppUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  bookmarks: string[]; // course IDs
}

export type User = AppUser;
