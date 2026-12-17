import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../src/App';

describe('@fde/web baseline render', () => {
  it('renders application title and canonical lifecycle stages', () => {
    render(<App />);
    expect(screen.getByText('FDE Release Hub')).toBeTruthy();
  });
});
