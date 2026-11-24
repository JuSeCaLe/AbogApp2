export interface Coordinator {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: string; // ISO
}
