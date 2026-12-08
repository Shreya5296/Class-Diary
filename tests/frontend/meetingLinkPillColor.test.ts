import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
import linkStyles from '../../src/domains/meeting-links/meetingLink.module.css';

describe('Meeting Link Chip Shared Compact Style', () => {
  it('renders Google Meet, Zoom, and other compact links with the same shared compactChip class', () => {
    const meetHtml = renderToString(
      React.createElement(MeetingLinkButton, {
        url: 'https://meet.google.com/abc-xyz-pqr',
        compact: true,
      })
    );
    const zoomHtml = renderToString(
      React.createElement(MeetingLinkButton, {
        url: 'https://zoom.us/j/987654321',
        compact: true,
      })
    );
    const otherHtml = renderToString(
      React.createElement(MeetingLinkButton, {
        url: 'https://teams.microsoft.com/l/meetup-join/room-1',
        compact: true,
      })
    );

    for (const html of [meetHtml, zoomHtml, otherHtml]) {
      expect(html).toContain(linkStyles.compactChip);
      expect(html).not.toContain(linkStyles.chipMeet);
      expect(html).not.toContain(linkStyles.chipZoom);
      expect(html).not.toContain(linkStyles.chipNeutral);
      expect(html).toContain('Copy');
    }
  });
});
