import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ownerApi } from './ownerApi';
import { EditListingPage } from './OwnerPages';

vi.mock('@/features/session/Session', () => ({ useSession: () => ({ status: 'authenticated', user: { id: 2 } }), SignInPrompt: () => null }));
vi.mock('@/shared/api', async original => ({ ...(await original<object>()), getData: async () => [{ id: 1, name: 'Sách', parentId: null, isActive: true }] }));

it('sửa tin: giá hiện có dấu chấm nhưng gửi lên máy chủ là số', async () => {
  const listing = { id: 7, sellerId: 2, title: 'Laptop', description: 'Còn tốt', price: 1500000, status: 'PUBLISHED', itemCondition: 'USED', category: { id: 1 }, images: [{ id: 1, storageKey: '/a.jpg', mimeType: 'image/jpeg', sortOrder: 0 }] };
  vi.spyOn(ownerApi, 'detail').mockResolvedValue(listing as never);
  const update = vi.spyOn(ownerApi, 'update').mockResolvedValue({ ...listing, status: 'PENDING_REVIEW' } as never);
  render(<MemoryRouter initialEntries={['/listings/7/edit']}><Routes><Route path="/listings/:id/edit" element={<EditListingPage />} /><Route path="*" element={null} /></Routes></MemoryRouter>);
  const price = await screen.findByLabelText(/Giá bán/);
  expect(price).toHaveValue('1.500.000');
  await screen.findByRole('option', { name: 'Sách' });
  fireEvent.change(price, { target: { value: '' } });
  fireEvent.submit(price.closest('form')!);
  expect(await screen.findAllByText('Nhập giá bán.')).not.toHaveLength(0);
  expect(update).not.toHaveBeenCalled();
  fireEvent.change(price, { target: { value: '2.000.000' } });
  fireEvent.submit(price.closest('form')!);
  await waitFor(() => expect(update).toHaveBeenCalledWith(7, expect.objectContaining({ price: 2000000 }), expect.anything()));
});
