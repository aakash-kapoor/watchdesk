import { Lesson } from './lesson';

export interface Course {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  playlistId?: string;
  lessons: Lesson[];
  createdBy: string; // uid
  isCommunity: boolean;
  createdAt: number;
}
