import { useState } from 'react';
import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MoneyInput } from './ui';

let raw = '';
function Box({ initial = '' }) {
  const [value, setValue] = useState(initial);
  raw = value;
  return <MoneyInput value={value} onValue={setValue} />;
}
const input = () => screen.getByRole<HTMLInputElement>('textbox');

it('hiện dấu chấm phần nghìn nhưng giữ giá trị là số thô', () => {
  render(<Box initial="1500000" />);
  expect(input()).toHaveValue('1.500.000');
  fireEvent.change(input(), { target: { value: '0500000 đ' } });
  expect(input()).toHaveValue('500.000');
  expect(raw).toBe('500000');
  fireEvent.change(input(), { target: { value: '' } });
  expect(input()).toHaveValue('');
  expect(raw).toBe('');
});

it('sửa ở giữa số thì con trỏ không nhảy về cuối', () => {
  render(<Box initial="500000" />);
  input().focus();
  fireEvent.change(input(), { target: { value: '5900.000', selectionStart: 2, selectionEnd: 2 } });
  expect(input()).toHaveValue('5.900.000');
  expect(input().selectionStart).toBe(3);
});
