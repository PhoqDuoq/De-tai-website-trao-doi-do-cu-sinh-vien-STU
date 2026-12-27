import { expect, it, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomeHero } from './components';
import { RecentSearches } from './HomeFeed';

vi.mock('@/features/session/Session', () => ({ useSession: () => ({ status: 'anonymous' }) }));
vi.mock('@/features/favorites/Favorites', () => ({ useFavoriteSummary: () => ({ ids: new Set() }), FavoriteButton: () => null }));

function Hero() {
  const [typed, setTyped] = useState('');
  return <MemoryRouter><HomeHero onType={setTyped}><RecentSearches typed={typed} /></HomeHero></MemoryRouter>;
}

it('chỉ hiện từ khóa cũ khớp với chữ đang gõ, không phân biệt dấu', async () => {
  localStorage.setItem('stu:recent-searches', JSON.stringify(['điện thoại', 'laptop'].map(k => ({ id: k, label: k, query: `keyword=${k}` }))));
  render(<Hero />);
  const input = screen.getByRole('searchbox');
  fireEvent.change(input, { target: { value: 'DIEN' } });
  expect(await screen.findByRole('link', { name: 'điện thoại' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'laptop' })).toBeNull();
  fireEvent.change(input, { target: { value: '' } });
  expect(screen.queryByRole('link')).toBeNull();
});
