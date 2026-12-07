import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('renders a readable status label', () => {
    render(<StatusBadge status="out_of_stock" />);
    expect(screen.getByText(/out of stock/i)).toBeInTheDocument();
  });
});
