import { ANIMATION_PRESETS, AnimationSettings, DEFAULT_ANIMATION_SETTINGS, DEFAULT_FEATURES, formatCount, parseCount, resolveAnimation, sanitizeAnimation, sanitizeAnimationSettings } from '@cms/shared';
import { Ctx, bearer, boot, makeScreen, makeUser } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => ({ Authorization: `Bearer ${c.super}` });
const putAnim = (b: any, tok = c.super) => c.http().put(`${V}/settings/animations`).set(bearer(tok)).send(b);
afterEach(async () => { await putAnim({ ...DEFAULT_ANIMATION_SETTINGS }); await c.http().put(`${V}/features`).set(S()).send({ features: { animations: true } }); });

describe('site-wide animation settings', () => {
  it('ship with sensible defaults and are readable by every signed-in user and by the public site', async () => {
    const u = await makeUser(c, 'admin');
    const r = await c.http().get(`${V}/settings/animations`).set(bearer(u.token)).expect(200);
    expect(r.body).toMatchObject({ entrance: 'slideUp', duration: 600, hover: 'lift', pageTransition: 'fade', carouselTransition: 'slide' });
    const pub = (await c.http().get(`${V}/public/config`)).body;
    expect(pub.animations.entrance).toBe('slideUp');
    expect(pub.features.animations).toBe(true);
  });

  it('can be changed by a super admin only, not even by someone with the Settings or Theme tabs', async () => {
    const powerful = await makeUser(c, 'admin', ['settings', 'theme', 'layout', 'screens']);
    expect((await putAnim({ speed: 2 }, powerful.token)).status).toBe(403);
    const r = await putAnim({ speed: 1.5, entrance: 'zoomIn', hover: 'tilt', parallax: 40, typewriter: true }).expect(200);
    expect(r.body).toMatchObject({ speed: 1.5, entrance: 'zoomIn', hover: 'tilt', parallax: 40, typewriter: true, duration: 600 }); // untouched values stay
    expect((await c.http().get(`${V}/public/config`)).body.animations).toMatchObject({ entrance: 'zoomIn', speed: 1.5 });
  });

  it.each([
    [{ entrance: 'explode' }], [{ duration: 99999 }], [{ speed: 0 }], [{ speed: 'fast' }], [{ staggerMs: -5 }], [{ hover: 'burn' }], [{ parallax: 500 }], [{ pageTransition: 'spin' }],
  ])('rejects %j with a clear message', async (body) => {
    const r = await putAnim(body);
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body.message)).toMatch(/valid choice|must be a number/);
  });

  it('is switched off for visitors by the Animations feature switch, and the settings survive', async () => {
    await putAnim({ entrance: 'bounce' }).expect(200);
    await c.http().put(`${V}/features`).set(S()).send({ features: { animations: false } }).expect(200);
    const pub = (await c.http().get(`${V}/public/config`)).body;
    expect(pub.features.animations).toBe(false);          // clients check this and play nothing
    expect(pub.animations.entrance).toBe('bounce');        // saved choice is kept for when it is turned back on
  });
});

describe('per-section animation', () => {
  it('is saved in the section style, validated, and ignored for content-only users', async () => {
    const s = await makeScreen(c, [{ type: 'banner' }]);
    const wid = s.widgetIds[0];
    const patch = (style: any, tok = c.super) => c.http().patch(`${V}/widgets/${wid}`).set(bearer(tok)).send({ style });

    const ok = await patch({ height: 200, animation: { entrance: 'flip', duration: 900, hover: 'glow', loop: 'pulse', parallax: 30, once: false, bogus: 1 } }).expect(200);
    expect(ok.body.style).toEqual({ height: 200, animation: { entrance: 'flip', duration: 900, hover: 'glow', loop: 'pulse', parallax: 30, once: false } }); // unknown keys dropped

    expect((await patch({ animation: { entrance: 'nope' } })).status).toBe(400);
    expect((await patch({ animation: { duration: 10 } })).status).toBe(400);
    expect((await patch({ animation: { delay: 'soon' } })).status).toBe(400);

    const cleared = await patch({ height: 200, animation: {} }).expect(200);
    expect(cleared.body.style).toEqual({ height: 200 }); // an empty override is removed, so the site default applies

    await patch({ animation: { entrance: 'rotate' } }).expect(200);
    const content = await makeUser(c, 'admin', ['content']);
    await patch({ animation: { entrance: 'bounce' } }, content.token).expect(200); // accepted but ignored (content users cannot change styles)
    const now = (await c.http().get(`${V}/screens/${s.id}`).set(S())).body.widgets[0];
    expect(now.style.animation.entrance).toBe('rotate');
  });

  it('reaches visitors in the published screen', async () => {
    const s = await makeScreen(c, [{ type: 'text', props: { text: 'hi' }, patch: { style: { animation: { entrance: 'zoomIn', delay: 200 } } } }]);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(S()).expect(201);
    expect((await c.http().get(`${V}/public/screens/${s.key}`)).body.widgets[0].style.animation).toEqual({ entrance: 'zoomIn', delay: 200 });
  });

  it('the Lottie widget is content-editable but only its content fields', async () => {
    const u = await makeUser(c, 'admin', ['content']);
    const s = await makeScreen(c, [{ type: 'lottie' }]);
    const r = await c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(bearer(u.token)).send({ props: { url: 'https://assets.example.com/a.json', loop: false, speed: 2, evil: 1 } }).expect(200);
    expect(r.body.props).toMatchObject({ url: 'https://assets.example.com/a.json', loop: false, speed: 2 });
    expect(r.body.props.evil).toBeUndefined();
  });
});

describe('resolveAnimation', () => {
  const site: AnimationSettings = { ...DEFAULT_ANIMATION_SETTINGS };
  it('inherits the site defaults and lets a section override single values', () => {
    expect(resolveAnimation(undefined, site, 'banner')).toMatchObject({ entrance: 'slideUp', durationMs: 600, easing: 'easeOut', hover: 'lift', loop: 'none', once: true });
    expect(resolveAnimation({ entrance: 'fade', duration: 200 }, site, 'banner')).toMatchObject({ entrance: 'fade', durationMs: 200, distance: 24 });
    expect(resolveAnimation({ entrance: 'none' }, site, 'banner').entrance).toBe('none'); // an explicit "none" beats the default
  });
  it('keeps spacers and dividers still unless told otherwise', () => {
    expect(resolveAnimation(undefined, site, 'spacer').entrance).toBe('none');
    expect(resolveAnimation(undefined, site, 'divider').entrance).toBe('none');
    expect(resolveAnimation({ entrance: 'fade' }, site, 'divider').entrance).toBe('fade');
  });
  it('speed scales every time value and is clamped', () => {
    const fast = resolveAnimation({ delay: 400 }, { ...site, speed: 2 }, 'text');
    expect(fast).toMatchObject({ durationMs: 300, delayMs: 200, staggerMs: 40 });
    expect(resolveAnimation(undefined, { ...site, speed: 999 }, 'text').durationMs).toBe(200); // 600 / 3
    expect(resolveAnimation(undefined, { ...site, speed: 0 as any }, 'text').durationMs).toBe(600); // 0 falls back to normal
  });
  it('staggers lists, counts up stats and only parallaxes image sections by default', () => {
    expect(resolveAnimation(undefined, site, 'grid').stagger).toBe(true);
    expect(resolveAnimation(undefined, site, 'text').stagger).toBe(false);
    expect(resolveAnimation({ stagger: false }, site, 'grid').stagger).toBe(false);
    expect(resolveAnimation(undefined, site, 'stats').textEffect).toBe('countUp');
    expect(resolveAnimation(undefined, { ...site, countUp: false }, 'stats').textEffect).toBe('none');
    expect(resolveAnimation(undefined, { ...site, typewriter: true }, 'hero').textEffect).toBe('typewriter');
    expect(resolveAnimation(undefined, { ...site, parallax: 30 }, 'hero').parallax).toBe(30);
    expect(resolveAnimation(undefined, { ...site, parallax: 30 }, 'text').parallax).toBe(0);
    expect(resolveAnimation({ parallax: 50 }, site, 'text').parallax).toBe(50);
  });
  it('presets are complete, valid settings', () => {
    for (const [name, p] of Object.entries(ANIMATION_PRESETS)) expect({ name, errors: sanitizeAnimationSettings(p.settings).errors }).toEqual({ name, errors: [] });
    expect(resolveAnimation(undefined, ANIMATION_PRESETS.off.settings, 'banner').entrance).toBe('none');
  });
});

describe('sanitizers', () => {
  it('accept an empty or missing override and report every problem at once', () => {
    expect(sanitizeAnimation(undefined)).toEqual({ value: {}, errors: [] });
    expect(sanitizeAnimation({})).toEqual({ value: {}, errors: [] });
    expect(sanitizeAnimation('x').errors).toHaveLength(1);
    expect(sanitizeAnimation({ entrance: 'x', hover: 'y', duration: 1 }).errors).toHaveLength(3);
    expect(sanitizeAnimationSettings({ speed: 9, entrance: 'z' }).errors).toHaveLength(2);
    expect(DEFAULT_FEATURES.animations).toBe(true);
  });
});

describe('count-up numbers', () => {
  it.each([
    ['10k+', { prefix: '', value: 10, suffix: 'k+', decimals: 0, comma: false }],
    ['99%', { prefix: '', value: 99, suffix: '%', decimals: 0, comma: false }],
    ['$1,250.50', { prefix: '$', value: 1250.5, suffix: '', decimals: 2, comma: true }],
    ['24/7', { prefix: '', value: 24, suffix: '/7', decimals: 0, comma: false }],
    ['4.9★', { prefix: '', value: 4.9, suffix: '★', decimals: 1, comma: false }],
  ])('parses %s', (text, expected) => { expect(parseCount(text)).toEqual(expected); });
  it('returns null for text without a number and formats back exactly', () => {
    expect(parseCount('Fast')).toBeNull();
    for (const t of ['10k+', '99%', '$1,250.50', '4.9★', '2,000,000']) expect(formatCount(parseCount(t)!.value, parseCount(t)!)).toBe(t);
    expect(formatCount(0, parseCount('$1,250.50')!)).toBe('$0.00');
    expect(formatCount(625.25, parseCount('$1,250.50')!)).toBe('$625.25');
  });
});
