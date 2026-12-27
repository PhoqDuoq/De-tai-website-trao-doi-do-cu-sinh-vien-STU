import { afterEach, expect, it } from 'vitest';
import i18n from './config';
import { listingSchema } from '@/features/listings/ownerApi';
import { fieldMessage } from '@/features/session/registerContract';

afterEach(() => void i18n.changeLanguage('vi'));

it('câu báo lỗi biểu mẫu theo ngôn ngữ đang chọn, không cố định lúc nạp trang', async () => {
  expect(fieldMessage('citizenId', '1')).toBe('CCCD gồm đúng 12 chữ số.');
  i18n.addResourceBundle('en', 'translation', { validation: { citizenId: 'EN id', price: 'EN price' } });
  await i18n.changeLanguage('en');
  expect(fieldMessage('citizenId', '1')).toBe('EN id');
  const { error } = listingSchema.safeParse({ categoryId: '1', title: 'a', description: 'b', price: '', itemCondition: 'USED' });
  expect(error?.issues.map(i => i.message)).toEqual(['EN price']);
});
