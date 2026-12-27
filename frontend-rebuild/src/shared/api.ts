import axios from 'axios';
import i18n from '@/i18n/config';
// Public catalog, listing details and seller profiles never attach credentials.
// The separate protected client handles sessions and favorites in this application only.
export const publicApi = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || '', timeout: 15000 });
export interface Envelope<T> { success: boolean; code: number; message: string; data: T; timestamp: string }
export interface Page<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number; last: boolean }
export interface Category { id: number; parentId: number | null; name: string; slug: string; isActive: boolean; createdAt: string }
export type Condition = 'NEW' | 'LIKE_NEW' | 'USED';
export interface Listing {
  id: number; sellerId: number; category: Category | null; title: string; description: string; price: number;
  itemCondition: Condition; conditionPercent: number | null; status: string; publishedAt: string | null; createdAt: string;
  images: { id: number; storageKey: string; mimeType: string; sortOrder: number }[];
  /** Chỉ có ở /my-listings cho tin bị từ chối/gỡ. */
  statusReason?: string | null;
  /** Tin ưu tiên: đang trong thời hạn đẩy tin (listing-service boostedUntil). */
  boosted?: boolean;
}
export const money = (price: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(price);
export function isDisplayableImageUrl(url?: string | null): boolean {
  if (!url) return false;
  if (url.startsWith('private/')) return false;
  // Video tin đăng nằm chung danh sách images nhưng không được dùng làm ảnh.
  if (/\.(mp4|webm|mov)$/i.test(url)) return false;
  return url.startsWith('data:image/') || url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/') || url.startsWith('blob:');
}
export function displayDate(value: string | null): string {
  // Backend LocalDateTime has no offset: preserve the supplied calendar date, don't infer a timezone.
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : i18n.t('common.unknownDate');
}
export async function getData<T>(path: string, signal?: AbortSignal, params?: object): Promise<T> {
  const { data } = await publicApi.get<Envelope<T>>(path, { signal, params });
  if (!data.success) throw new Error(data.message || i18n.t('errors.serverUnprocessed'));
  return data.data;
}
export function errorText(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 401) return i18n.t('errors.unauthorized');
    if (error.response?.status === 403) return i18n.t('errors.forbidden');
    if (error.response?.status === 404) return i18n.t('errors.notFound');
    if (!error.response) return i18n.t('errors.offline');
    const data = error.response.data;
    if (typeof data === 'string' && (data.includes('ECONNREFUSED') || data.includes('proxy error'))) {
      return i18n.t('errors.gatewayDown');
    }
    if (typeof data === 'object' && data !== null) {
      if (typeof (data as any).message === 'string' && (data as any).message.trim()) {
        return (data as any).message;
      }
      // `error` của Spring chỉ là tên mã HTTP ("Internal Server Error"): với lỗi 5xx thì báo câu dễ hiểu hơn.
      if (typeof (data as any).error === 'string' && (data as any).error.trim() && error.response.status < 500) {
        return (data as any).error;
      }
    }
    if (error.response.status >= 500) return i18n.t('errors.serviceDown');
    return i18n.t('errors.noServerData');
  }
  return error instanceof Error ? error.message : i18n.t('errors.loadFailed');
}
