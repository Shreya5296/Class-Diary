import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
import linkStyles from '../../src/domains/meeting-links/meetingLink.module.css';

describe('Meeting Link Chip Platform Colours', () => {
  it('Zoom URL gets chipZoom class, Meet URL gets chipMeet, other URL gets chipNeutral, all keep compactChip and same width', () => {
    const zoomHtml = renderToString(
      React.createElement(MeetingLinkButton, { url: 'https://zoom.us/j/987654321', compact: true })
    );
    const meetHtml = renderToString(
      React.createElement(MeetingLinkButton, { url: 'https://meet.google.com/abc-xyz-pqr', compact: true })
    );
    const otherHtml = renderToString(
      React.createElement(MeetingLinkButton, { url: 'https://teams.microsoft.com/l/meetup-join/room-1', compact: true })
    );

    // All keep the base compactChip class (width, font, padding)
    expect(zoomHtml).toContain(linkStyles.compactChip);
    expect(meetHtml).toContain(linkStyles.compactChip);
    expect(otherHtml).toContain(linkStyles.compactChip);

    // Each gets its platform variant class
    expect(zoomHtml).toContain(linkStyles.chipZoom);
    expect(meetHtml).toContain(linkStyles.chipMeet);
    expect(otherHtml).toContain(linkStyles.chipNeutral);

    // Cross-check: no wrong variant on each
    expect(zoomHtml).not.toContain(linkStyles.chipMeet);
    expect(zoomHtml).not.toContain(linkStyles.chipNeutral);
    expect(meetHtml).not.toContain(linkStyles.chipZoom);
    expect(meetHtml).not.toContain(linkStyles.chipNeutral);
    expect(otherHtml).not.toContain(linkStyles.chipZoom);
    expect(otherHtml).not.toContain(linkStyles.chipMeet);

    // Copy button still present
    for (const html of [zoomHtml, meetHtml, otherHtml]) {
      expect(html).toContain('Copy');
    }
  });
});
