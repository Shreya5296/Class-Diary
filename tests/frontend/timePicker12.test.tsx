import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TimePicker12 } from '../../src/components/forms/TimePicker12';

describe('TimePicker12 Component', () => {
  it('renders blank "--" placeholders when empty value passed', () => {
    const html = renderToString(
      React.createElement(TimePicker12, {
        onChange: () => {},
        'aria-label': 'Start Time',
      })
    );
    expect(html).toContain('aria-label="Start Time hour"');
    expect(html).toContain('aria-label="Start Time minute"');
    expect(html).toContain('aria-label="Start Time period"');
    expect(html).toContain('<option value="" disabled="" selected="">--</option>');
    expect(html).not.toContain('value="12" selected=""');
  });

  it('correctly maps 18:30 (24h) to 06:30 PM with selected attributes', () => {
    const html = renderToString(
      React.createElement(TimePicker12, {
        value: '18:30',
        onChange: () => {},
        'aria-label': 'Class Time',
      })
    );
    expect(html).toContain('value="06" selected=""');
    expect(html).toContain('value="30" selected=""');
    expect(html).toContain('value="PM" selected=""');
  });

  it('correctly handles midnight 00:00 as 12:00 AM and noon 12:00 as 12:00 PM', () => {
    const midnightHtml = renderToString(
      React.createElement(TimePicker12, {
        value: '00:00',
        onChange: () => {},
        'aria-label': 'Midnight',
      })
    );
    expect(midnightHtml).toContain('value="12" selected=""');
    expect(midnightHtml).toContain('value="AM" selected=""');

    const noonHtml = renderToString(
      React.createElement(TimePicker12, {
        value: '12:00',
        onChange: () => {},
        'aria-label': 'Noon',
      })
    );
    expect(noonHtml).toContain('value="12" selected=""');
    expect(noonHtml).toContain('value="PM" selected=""');
  });
});
