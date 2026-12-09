import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Product from '../components/Product';
import Rating from '../components/Rating';
import { calcCart } from '../utils/cartUtils';
import { errorMessage, formatPrice } from '../utils/format';
import { passwordProblems, safeRedirect } from '../utils/redirect';

describe('Product card', () => {
  it('renders name, price and a low-stock badge', () => {
    render(
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Product
          product={{
            _id: '1',
            name: 'K65',
            image: '/x.svg',
            price: 159,
            rating: 4.5,
            numReviews: 2,
            countInStock: 3,
            category: 'Keyboards',
          }}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: 'K65' })).toHaveAttribute(
      'href',
      '/product/1'
    );
    expect(screen.getByText('$159.00')).toBeInTheDocument();
    expect(screen.getByText('3 left')).toBeInTheDocument();
  });
});

describe('Rating', () => {
  it('has an accessible label', () => {
    render(<Rating value={3.5} />);
    expect(
      screen.getByRole('img', { name: 'Rated 3.5 out of 5' })
    ).toBeInTheDocument();
  });
});

describe('utils', () => {
  it('mirrors the server price math', () => {
    expect(
      calcCart([
        { price: 0.1, qty: 3 },
        { price: 0.2, qty: 1 },
      ])
    ).toEqual({
      itemsPrice: '0.50',
      shippingPrice: '10.00',
      taxPrice: '0.08',
      totalPrice: '10.58',
    });
  });
  it('blocks open redirects', () => {
    expect(safeRedirect('/shipping')).toBe('/shipping');
    expect(safeRedirect('//evil.com')).toBe('/');
    expect(safeRedirect('https://evil.com')).toBe('/');
  });
  it('explains password problems', () => {
    expect(passwordProblems('abc')).toEqual([
      'at least 8 characters',
      'a number',
    ]);
    expect(passwordProblems('abcdefg1')).toEqual([]);
  });
  it('formats API errors', () => {
    expect(errorMessage({ data: { message: 'Nope' } })).toBe('Nope');
    expect(errorMessage({ status: 'FETCH_ERROR' })).toMatch(/Network/);
    expect(formatPrice(5)).toBe('$5.00');
  });
});
