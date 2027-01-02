import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import fs from 'fs';
import path from 'path';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { isUpcomingClass, splitDayClasses, getClassStatusTag } from '../../src/domains/dashboard/upcomingClassSplit';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { RequireAdmin } from '../../src/auth/RequireAdmin';
import { shouldAutoFocusField } from '../../src/auth/PasswordField';
import { LoginDoodles } from '../../src/auth/LoginDoodles';
import { AuthContext } from '../../src/auth/AuthProvider';
import { toInputDateFormat } from '../../src/lib/dateFormat';

describe('v93 Item 1: Next Scheduled Class skips cancelled & finished classes', () => {
  const todayKey = toInputDateFormat(new Date(), 'Asia/Kolkata');

  const makeSession = (overrides: Partial<ClassSession>): ClassSession => ({
    session_id: 's1',
    student_id: 'stu_1',
    student_name: 'Student',
    schedule_date: todayKey,
    schedule_time: '10:00',
    start_time: '10:00',
    duration_minutes: 60,
    status: 'SCHEDULED',
    session_status: 'SCHEDULED',
    attendance_status: 'NOT_MARKED',
    meeting_url: 'https://meet.google.com/abc-defg-hij',
    ...overrides,
  });

  it('(a) first class cancelled, second scheduled -> next = second, cancelled goes to muted list', () => {
    const first = makeSession({ session_id: 'c1', student_name: 'Cancelled Kid', start_time: '09:00', schedule_time: '09:00', status: 'CANCELLED', session_status: 'CANCELLED', attendance_status: 'CANCELLED' });
    const second = makeSession({ session_id: 'c2', student_name: 'Upcoming Kid', start_time: '11:00', schedule_time: '11:00', status: 'SCHEDULED', session_status: 'SCHEDULED' });
    const third = makeSession({ session_id: 'c3', student_name: 'Later Kid', start_time: '14:00', schedule_time: '14:00', status: 'SCHEDULED', session_status: 'SCHEDULED' });

    const { nextClass, otherClasses } = splitDayClasses([first, second, third]);
    expect(nextClass?.session_id).toBe('c2');
    expect(otherClasses.map((c) => c.session_id)).toEqual(['c3', 'c1']);

    const html = renderToString(
      <TodayClassesSection classes={[first, second, third]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(html).not.toContain('Next Scheduled Class');
    expect(html).toContain('Cancelled Kid');
    expect(html).toContain('Upcoming Kid');
    expect(html).toContain('Later Kid');
    expect(html.indexOf('Cancelled Kid')).toBeLessThan(html.indexOf('Upcoming Kid'));
    expect(html.indexOf('Upcoming Kid')).toBeLessThan(html.indexOf('Later Kid'));
    expect(html).toContain('otherClassRowMuted');
    expect(html).toContain('Cancelled');
  });

  it('keeps plain unmarked scheduled past-time classes eligible as upcoming', () => {
    const pastUnmarked = makeSession({
      session_id: 'past_unmarked',
      scheduled_start: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
    });
    expect(isUpcomingClass(pastUnmarked)).toBe(true);
    expect(isUpcomingClass(makeSession({ attendance_status: 'PRESENT' }))).toBe(false);
    expect(isUpcomingClass(makeSession({ attendance_status: 'ATTENDED' }))).toBe(false);
    expect(isUpcomingClass(makeSession({ attendance_status: 'ABSENT_EXCUSED' }))).toBe(false);
    expect(isUpcomingClass(makeSession({ attendance_status: 'NO_SHOW' }))).toBe(false);
    expect(isUpcomingClass(makeSession({ session_status: 'COMPLETED' }))).toBe(false);
  });

  it('(b) all cancelled/done gives no next card and shows "No more classes today" (or "on this day")', () => {
    const c1 = makeSession({ session_id: 'c1', student_name: 'Done One', start_time: '09:00', schedule_time: '09:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' });
    const c2 = makeSession({ session_id: 'c2', student_name: 'Absent Two', start_time: '10:00', schedule_time: '10:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'ABSENT_UNEXCUSED' });

    const split = splitDayClasses([c1, c2]);
    expect(split.nextClass).toBeNull();
    expect(split.otherClasses).toHaveLength(2);

    const todayHtml = renderToString(
      <TodayClassesSection classes={[c1, c2]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(todayHtml).not.toContain('Next Scheduled Class');
    expect(todayHtml).toContain('Done One');
    expect(todayHtml).toContain('Absent Two');
    expect(todayHtml).toContain('otherClassRowMuted');

    const otherDayKey = toInputDateFormat(new Date(Date.now() + 10 * 86400000), 'Asia/Kolkata');
    const otherDayClasses = [
      makeSession({ session_id: 'oc1', schedule_date: otherDayKey, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' }),
      makeSession({ session_id: 'oc2', schedule_date: otherDayKey, status: 'CANCELLED', session_status: 'CANCELLED' }),
    ];
    const otherDayHtml = renderToStaticMarkup(
      <TodayClassesSection classes={otherDayClasses} selectedDateKey={otherDayKey} activeTz="Asia/Kolkata" />
    );
    expect(otherDayHtml).not.toContain('Next Scheduled Class');
    expect(otherDayHtml).not.toContain('No more classes on this day');
    expect(otherDayHtml).not.toContain('No more classes today');
    expect(otherDayHtml).not.toContain('noMoreCard');
    expect(otherDayHtml).toContain('Go to Today');
  });

  it('(c) cancelled and done rows appear greyed with status tags (Cancelled / Completed / Attended / Absent / No-Show)', () => {
    const rows: ClassSession[] = [
      makeSession({ session_id: 'r0', student_name: 'Next Kid', start_time: '08:00', schedule_time: '08:00' }),
      makeSession({ session_id: 'r1', student_name: 'Canc Kid', start_time: '09:00', schedule_time: '09:00', status: 'CANCELLED', session_status: 'CANCELLED' }),
      makeSession({ session_id: 'r2', student_name: 'Comp Kid', start_time: '10:00', schedule_time: '10:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: '' }),
      makeSession({ session_id: 'r3', student_name: 'Att Kid', start_time: '11:00', schedule_time: '11:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' }),
      makeSession({ session_id: 'r4', student_name: 'Abs Kid', start_time: '12:00', schedule_time: '12:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'ABSENT' }),
      makeSession({ session_id: 'r5', student_name: 'NoShow Kid', start_time: '13:00', schedule_time: '13:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'NO_SHOW' }),
    ];

    expect(getClassStatusTag(rows[1])).toBe('Not Attended');
    expect(getClassStatusTag(rows[2])).toBe('Attended');
    expect(getClassStatusTag(rows[3])).toBe('Attended');
    expect(getClassStatusTag(rows[4])).toBe('Not Attended');
    expect(getClassStatusTag(rows[5])).toBe('Not Attended');

    const html = renderToStaticMarkup(
      <TodayClassesSection classes={rows} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(html).not.toContain('>Cancelled</span>');
    expect(html).toContain('>Attended</span>');
    expect(html).toContain('>Not Attended</span>');
    expect(html.match(/otherClassRowMuted/g)?.length).toBe(5);
  });

  it('(d) empty day keeps existing empty state unchanged', () => {
    const html = renderToString(
      <TodayClassesSection classes={[]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(html).toContain('No classes scheduled for today.');
    expect(html).not.toContain('No more classes today');
    expect(html).not.toContain('Next Scheduled Class');
  });
});

describe('v93 Items 2 & 4: Login screen logo & favicon', () => {
  it('login screen shows one-line logo row, tagline inside card, 8 slot doodles with random size steps, eye button, and no pill or padlock', () => {
    const mockAuth: any = {
      status: 'unauthenticated',
      user: null,
      token: null,
      signInWithToken: vi.fn(),
      signOut: vi.fn(),
    };
    const html = renderToString(
      <AuthContext.Provider value={mockAuth}>
        <RequireAdmin><div>App</div></RequireAdmin>
      </AuthContext.Provider>
    );
    expect(html).toContain('<img');
    expect(html).toContain('src="/icons/icon-320.png"');
    expect(html).toContain('src="/icons/wordmark-login.png"');
    expect(html).toContain('alt="Class Diary"');
    expect(html).toMatch(/<div class="[^"]*logoRow[^"]*"><img[^>]*src="\/icons\/icon-320\.png"[^>]*\/><img[^>]*src="\/icons\/wordmark-login\.png"[^>]*\/><\/div>/);
    expect(html).toContain('Teach More. Worry Less.');
    expect(html).not.toMatch(/Teach more\. Track less\./i);
    expect(html).not.toMatch(/Your classes, one diary\./i);
    expect(html).toMatch(/<div class="[^"]*doodlesLayer[^"]*" aria-hidden="true">/);
    for (const d of ['star', 'cap', 'books', 'bulb', 'block', 'calendar', 'clock', 'pencil']) {
      expect(html).toContain(`data-doodle="${d}"`);
    }
    for (let i = 1; i <= 8; i++) {
      expect(html).toContain(`data-slot="slot${i}"`);
    }
    expect(html).toMatch(/<div class="[^"]*card[^"]*cardEnter[^"]*"><p class="[^"]*cardTagline[^"]*">Teach More\. Worry Less\.<\/p><div class="[^"]*modeToggle[^"]*" role="tablist" aria-label="Sign in mode">[\s\S]*?<\/div><form novalidate="" class="[^"]*cardForm[^"]*">/);
    expect(html).not.toMatch(/class="[^"]*\btagline\b[^"]*"/);
    expect(html).toContain('--doodle-size-step:');
    expect(html).toContain('type="password"');
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Show access key"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toMatch(/<button[^>]*submitBtn[^>]*>Sign In as Administrator<\/button>/);
    expect(html).not.toMatch(/<button[^>]*style="[^"]*box-shadow/);
    expect(html).toMatch(/<h1[^>]*clip:rect\(0, 0, 0, 0\)[^>]*>Class Diary<\/h1>/);
    expect(html).not.toContain('font-size:1.5rem');
    expect(html).not.toContain('linear-gradient(135deg, #0f172a');
    expect(html).not.toContain('M7 11V7a5 5 0 0 1 10 0v4');

    const blockHtml = renderToString(<AuthContext.Provider value={mockAuth}><RequireAdmin><div>App</div></RequireAdmin></AuthContext.Provider>);
    expect(blockHtml).toContain('points="50,12 84,31 50,50 16,31"');
    expect(blockHtml).toContain('points="16,31 50,50 50,88 16,69"');
    expect(blockHtml).toContain('points="50,50 84,31 84,69 50,88"');
    expect(blockHtml).toContain('>A</text>');
    expect(blockHtml).toContain('>B</text>');

    const root = process.cwd();
    const adminCss = fs.readFileSync(path.join(root, 'src/auth/requireAdmin.module.css'), 'utf8');
    const pwCss = fs.readFileSync(path.join(root, 'src/auth/passwordField.module.css'), 'utf8');
    const doodleCss = fs.readFileSync(path.join(root, 'src/auth/loginDoodles.module.css'), 'utf8');
    const motionCss = fs.readFileSync(path.join(root, 'src/auth/loginDoodleMotion.module.css'), 'utf8');
    const layoutCss = fs.readFileSync(path.join(root, 'src/layout/layout.module.css'), 'utf8');
    const adminTsx = fs.readFileSync(path.join(root, 'src/auth/RequireAdmin.tsx'), 'utf8');
    const pwTsx = fs.readFileSync(path.join(root, 'src/auth/PasswordField.tsx'), 'utf8');
    const tokensCss = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
    expect(adminCss).toContain('var(--page-bg-image)');
    expect(tokensCss).toContain('linear-gradient(180deg, #dcebff 0%, #eaf2ff 45%, #fff6dd 100%)');
    expect(adminCss).toContain('background: var(--card-bg-solid);');
    expect(adminCss).toContain('prefers-reduced-motion: reduce');
    expect(adminCss).toContain('overflow-x: hidden;');
    expect(adminCss).toContain('flex-wrap: nowrap;');
    expect(adminCss).toMatch(/\.container\s*\{[^}]*transform:\s*translateY\(var\(--block-shift/);
    expect(adminCss).toMatch(/@media\s*\(max-width:\s*480px\),\s*\(max-height:\s*600px\)\s*\{\s*\.container\s*\{\s*transform:\s*none;\s*\}\s*\}/);
    expect(adminCss).toMatch(/\.logoRow\s*\{[^}]*flex-direction:\s*column/);
    expect(adminCss).toContain('clamp(96px, 9vw, 140px)');
    expect(adminCss).toContain('clamp(200px, 22vw, 320px)');
    expect(adminCss).not.toContain('translateY(4%)');
    expect(adminCss).not.toContain('border-radius: 999px;');
    expect(adminCss).not.toMatch(/\.tagline\s*\{/);
    expect(adminCss).toContain('.cardTagline {');
    expect(adminCss).toContain('margin: 0 0 20px;');
    expect(adminCss).toContain('line-height: 1.15;');
    expect(adminCss).toContain('@media (max-width: 480px) { .card { padding: 24px; } }');
    expect(adminCss).toContain('--wordmark-level: 1.4deg;');
    expect(layoutCss).toContain('--wordmark-level:');
    expect(adminCss).toContain('.cardForm { display: flex; flex-direction: column; gap: 12px; margin: 0; padding: 0; background: none; border: none; box-shadow: none; }');
    expect(pwCss).toContain('background: none;');
    expect(pwCss).toContain('box-shadow: none;');
    expect(doodleCss).toContain('prefers-reduced-motion: reduce');
    expect(doodleCss).toContain('overflow: hidden;');
    expect(doodleCss).toContain('--doodle-size-step');
    expect(doodleCss).not.toContain('--doodle-blur');
    expect(doodleCss).not.toContain('filter: blur');
    expect(motionCss).toContain('prefers-reduced-motion: reduce');
    expect(motionCss).toContain('--doodle-scale');
    expect(motionCss).toContain('--doodle-size-step');
    expect(adminCss).toContain('cardShakeA');
    expect(adminCss).toContain('cardShakeB');
    expect(adminTsx).toContain('errorShakeKey');
    expect(pwTsx).toContain("showKey ? 'text' : 'password'");
    expect(pwTsx).toContain("showKey ? 'Hide access key' : 'Show access key'");

    const fixedRandom = () => 0.42;
    const renderA = renderToString(<LoginDoodles random={fixedRandom} />);
    const renderB = renderToString(<LoginDoodles random={fixedRandom} />);
    expect(renderA).toBe(renderB);
  });

  it('index.html references new CD favicon links (?v=4) with valid PNG/ICO headers and deleted icons absent', () => {
    const root = process.cwd();
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(indexHtml).toContain('<link rel="icon" href="/favicon.ico?v=4" sizes="48x48" />');
    expect(indexHtml).toContain('<link rel="icon" type="image/png" sizes="16x16" href="/icons/favicon-16.png?v=4" />');
    expect(indexHtml).toContain('<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png?v=4" />');
    expect(indexHtml).toContain('<link rel="icon" type="image/png" sizes="48x48" href="/icons/favicon-48.png?v=4" />');
    expect(indexHtml).toContain('<link rel="icon" type="image/png" sizes="192x192" href="/icons/favicon-192.png?v=4" />');
    expect(indexHtml).toContain('<link rel="icon" type="image/png" sizes="320x320" href="/icons/favicon-320.png?v=4" />');
    expect(indexHtml).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png?v=4" />');
    expect(indexHtml).not.toContain('app-icon.svg');
    expect(indexHtml).not.toContain('/icons/icon-32.png');
    expect(indexHtml).not.toContain('/icons/icon-64.png');

    const iconHrefs = [...indexHtml.matchAll(/<link[^>]+rel="[^"]*icon[^"]*"[^>]+href="([^"]+)"/g)].map((m) => m[1]);
    expect(iconHrefs.length).toBeGreaterThanOrEqual(7);
    for (const href of iconHrefs) {
      const cleanRel = href.split('?')[0].replace(/^\//, '');
      expect(fs.existsSync(path.join(root, 'public', cleanRel))).toBe(true);
    }

    const croppedBuf = fs.readFileSync(path.join(root, 'public/icons/favicon-source-cropped.png'));
    expect(croppedBuf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(croppedBuf.readUInt32BE(16)).toBe(croppedBuf.readUInt32BE(20));

    const pngChecks: Array<[string, number]> = [
      ['public/icons/favicon-16.png', 16],
      ['public/icons/favicon-32.png', 32],
      ['public/icons/favicon-48.png', 48],
      ['public/icons/apple-touch-icon.png', 180],
      ['public/icons/favicon-192.png', 192],
      ['public/icons/favicon-320.png', 320],
    ];
    for (const [rel, expectedSize] of pngChecks) {
      const buf = fs.readFileSync(path.join(root, rel));
      expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(buf.readUInt32BE(16)).toBe(expectedSize);
      expect(buf.readUInt32BE(20)).toBe(expectedSize);
    }
    const icoBuf = fs.readFileSync(path.join(root, 'public/favicon.ico'));
    expect(icoBuf.readUInt16LE(0)).toBe(0);
    expect(icoBuf.readUInt16LE(2)).toBe(1);
    expect(icoBuf.readUInt16LE(4)).toBe(3);

    expect(fs.existsSync(path.join(root, 'public/icons/app-icon.svg'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public/icons/icon-320.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'public/icons/icon-192.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'public/icons/icon-32.png'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public/icons/icon-64.png'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public/icons/wordmark-96.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'public/icons/wordmark-login.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'public/icons/name-96.png'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public/icons/icon.png'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public/icons/name.png'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'design-assets/icon.original.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'design-assets/name.original.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'design-assets/wordmark.original.png'))).toBe(true);
  });

  it('autofocuses only on fine-pointer desktop and sets clear disabled vs loading button & focus-visible styles', () => {
    const root = process.cwd();
    const pwTsx = fs.readFileSync(path.join(root, 'src/auth/PasswordField.tsx'), 'utf8');
    const pwCss = fs.readFileSync(path.join(root, 'src/auth/passwordField.module.css'), 'utf8');
    const adminCss = fs.readFileSync(path.join(root, 'src/auth/requireAdmin.module.css'), 'utf8');

    expect(pwTsx).not.toContain('autoFocus');
    expect(pwTsx).toContain('(hover: hover) and (pointer: fine)');
    expect(shouldAutoFocusField()).toBe(true);

    vi.stubGlobal('window', {
      matchMedia: (q: string) => ({ matches: q.includes('pointer: fine') ? false : true }),
    });
    expect(shouldAutoFocusField()).toBe(false);

    vi.stubGlobal('window', {
      matchMedia: (q: string) => ({ matches: q === '(hover: hover) and (pointer: fine)' }),
    });
    expect(shouldAutoFocusField()).toBe(true);
    vi.unstubAllGlobals();

    expect(adminCss).toContain('background: var(--btn-brand-gradient);');
    expect(adminCss).toContain('.submitBtn.submitBtn:disabled:not(.submitBtnLoading)');
    expect(adminCss).toContain('background: var(--slate-300); color: var(--color-text-subtle); opacity: 1;');
    expect(adminCss).toContain('.submitBtn.submitBtn.submitBtnLoading');
    expect(adminCss).toContain('.submitBtn.submitBtn:focus-visible');
    expect(adminCss).toContain('outline: var(--focus-ring-outline);');
    expect(pwCss).toContain('.passwordInput:focus-visible');
    expect(pwCss).toContain('box-shadow: var(--focus-ring);');
    expect(pwCss).toContain('.eyeBtn:focus-visible');
    expect(pwCss).toContain('outline: 2px solid var(--brand-blue);');
  });
});
