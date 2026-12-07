import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
import linkStyles from '../../src/domains/meeting-links/meetingLink.module.css';

describe('Meeting Link Chip Platform Colors', () => {
  it('renders Google Meet link with green Meet chip variant', () => {
    const html = renderToString(
      React.createElement(MeetingLinkButton, {
        url: 'https://meet.google.com/abc-xyz-pqr',
        compact: true,
      })
    );

    expect(html).toContain(linkStyles.chipMeet);
    expect(html).toContain('Copy');
  });

  it('renders Zoom link with blue Zoom chip variant', () => {
    const html = renderToString(
      React.createElement(MeetingLinkButton, {
        url: 'https://zoom.us/j/987654321',
        compact: true,
      })
    );

    expect(html).toContain(linkStyles.chipZoom);
    expect(html).toContain('Copy');
  });

  it('renders other meeting link with neutral grey chip variant', () => {
    const html = renderToString(
      React.createElement(MeetingLinkButton, {
        url: 'https://teams.microsoft.com/l/meetup-join/room-1',
        compact: true,
      })
    );

    expect(html).toContain(linkStyles.chipNeutral);
    expect(html).toContain('Copy');
  });
});
