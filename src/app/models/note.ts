export interface Note {
  id: string;
  videoId: string;
  courseId: string;
  uid: string;
  text: string;
  timestamp: number; // seconds in video
  createdAt: number;
}
