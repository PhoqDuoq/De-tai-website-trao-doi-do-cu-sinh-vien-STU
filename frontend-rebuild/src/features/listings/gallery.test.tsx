import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Gallery } from './Pages';
import type { Listing } from '@/shared/api';

const images = [
  { id: 1, storageKey: 'https://example.test/clip.mp4', mimeType: 'video/mp4', sortOrder: 0 },
  { id: 2, storageKey: 'https://example.test/a.jpg', mimeType: 'image/jpeg', sortOrder: 1 },
];

it('ảnh và video nằm chung slide, bấm qua lại và quay vòng được', () => {
  render(<Gallery listing={{ title: 'Laptop', images } as Listing} />);
  const video = () => document.querySelector('video');
  expect(screen.getByAltText('Laptop')).toBeInTheDocument();
  expect(video()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Ảnh sau' }));
  expect(video()).toHaveAttribute('src', images[0].storageKey);
  expect(screen.getByText('2/2')).toBeInTheDocument();
  fireEvent.keyDown(video()!, { key: 'ArrowRight' }); // tua video, không đổi slide
  expect(video()).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Ảnh sau' }));
  expect(screen.getByAltText('Laptop')).toBeInTheDocument();
});

it('đang phóng to, mỗi lần bấm mũi tên chỉ qua một slide', () => {
  render(<Gallery listing={{ title: 'Laptop', images } as Listing} />);
  fireEvent.click(screen.getByRole('button', { name: /kích thước lớn/ }));
  fireEvent.keyDown(screen.getByRole('dialog').querySelector('button')!, { key: 'ArrowRight' });
  expect(screen.getByText('2/2')).toBeInTheDocument();
});
