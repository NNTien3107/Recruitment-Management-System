import { api } from '../lib/api';
import type { ApiResponse } from '../lib/types';
import { downloadAuthenticatedFile } from '../utils/file-download';

export interface CvItem {
  id: string;
  candidateId: string;
  name: string;
  fileKey?: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export const cvApi = {
  async getCvs(): Promise<CvItem[]> {
    const res = await api.get<ApiResponse<CvItem[]>>('/cvs');
    return res.data.data;
  },

  async uploadCv(file: File, name?: string, isDefault?: boolean): Promise<CvItem> {
    const formData = new FormData();
    formData.append('file', file);
    if (name && name.trim()) formData.append('name', name.trim());
    if (isDefault !== undefined) formData.append('isDefault', String(isDefault));

    const res = await api.post<ApiResponse<CvItem>>('/cvs/upload', formData);
    return res.data.data;
  },

  async setDefault(id: string): Promise<CvItem> {
    const res = await api.patch<ApiResponse<CvItem>>(`/cvs/${id}/default`);
    return res.data.data;
  },

  async deleteCv(id: string): Promise<void> {
    await api.delete(`/cvs/${id}`);
  },

  async downloadCv(id: string, fallbackFilename?: string): Promise<void> {
    await downloadAuthenticatedFile(`/cvs/${id}/download`, fallbackFilename || 'cv.pdf');
  },

  getDownloadUrl(id: string): string {
    const base = (api.defaults.baseURL ?? '/api').replace(/\/+$/, '');
    return `${base}/cvs/${id}/download`;
  },
};
