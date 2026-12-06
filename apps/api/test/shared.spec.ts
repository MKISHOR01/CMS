import { applyTranslation, checkFormFields, contentFields, inSchedule, sanitizeContentProps, sanitizeTranslations, validateSubmission, effectivePermissions } from '@cms/shared';

describe('validateSubmission', () => {
  const fields: any[] = [
    { name: 'n', label: 'Name', type: 'text', required: true, minLength: 2 },
    { name: 'e', label: 'Email', type: 'email' },
    { name: 'p', label: 'Phone', type: 'phone' },
    { name: 'a', label: 'Age', type: 'number', min: 1, max: 5 },
    { name: 's', label: 'Size', type: 'select', options: ['S', 'M'] },
    { name: 'd', label: 'Date', type: 'date' },
    { name: 'c', label: 'Agree', type: 'checkbox', required: true },
  ];
  it('accepts valid data and coerces types', () => {
    const r = validateSubmission(fields, { n: ' Bo ', e: 'a@b.co', p: '+1 (555) 123-4567', a: '3', s: 'M', d: '2024-02-29', c: 'on', extra: 1 });
    expect(r.ok).toBe(true);
    expect(r.values).toEqual({ n: 'Bo', e: 'a@b.co', p: '+1 (555) 123-4567', a: 3, s: 'M', d: '2024-02-29', c: true });
  });
  it.each([
    [{ n: 'B', c: true }, 'n'], [{ n: 'Bo', e: 'x', c: true }, 'e'], [{ n: 'Bo', p: 'abc', c: true }, 'p'], [{ n: 'Bo', a: 9, c: true }, 'a'],
    [{ n: 'Bo', a: 'x', c: true }, 'a'], [{ n: 'Bo', s: 'XL', c: true }, 's'], [{ n: 'Bo', d: '2024-13-45', c: true }, 'd'], [{ n: 'Bo' }, 'c'],
    [{ n: 'Bo', c: true, e: { x: 1 } }, 'e'], [{ n: 'x'.repeat(501), c: true }, 'n'],
  ])('rejects %j (field %s)', (data, field) => {
    expect(validateSubmission(fields, data as any).errors[field as string]).toBeTruthy();
  });
  it('does not run a broken pattern or treat empty optional fields as errors', () => {
    expect(validateSubmission([{ name: 'x', label: 'X', type: 'text', pattern: '([' }] as any, { x: 'abc' }).ok).toBe(true);
    expect(validateSubmission([{ name: 'x', label: 'X', type: 'email' }] as any, { x: '' }).ok).toBe(true);
  });
});

describe('checkFormFields', () => {
  it('finds definition mistakes', () => {
    const p = checkFormFields([
      { name: '1bad', label: 'a', type: 'text' }, { name: 'ok', label: 'b', type: 'select' }, { name: 'ok', label: 'dup', type: 'text' },
      { name: 'r', label: 'r', type: 'text', pattern: '([' }, { name: 'm', label: 'm', type: 'number', min: 5, max: 1 },
    ] as any);
    expect(p.length).toBe(5);
    expect(checkFormFields([{ name: 'k', label: 'K', type: 'select', masterKey: 'countries' }] as any)).toEqual([]);
  });
});

describe('content editing rules', () => {
  it('hides technical fields and keeps only catalog content fields', () => {
    expect(contentFields('carousel').map((f) => f.name)).not.toContain('titleKey');
    expect(contentFields('form').map((f) => f.name)).not.toContain('formKey');
    const r = sanitizeContentProps('banner', { title: 'Hi', image: 'https://x.test/a.png', actionType: 'link', bogus: 1, style: {} });
    expect(r.errors).toEqual([]);
    expect(r.props).toEqual({ title: 'Hi', image: 'https://x.test/a.png', actionType: 'link' });
  });
  it.each([
    [{ image: 'javascript:alert(1)' }], [{ image: 'data:text/html,x' }], [{ actionType: 'evil' }], [{ title: 5 }],
  ])('rejects %j', (p) => { expect(sanitizeContentProps('banner', p).errors.length).toBeGreaterThan(0); });
  it('limits list sizes and nested values', () => {
    expect(sanitizeContentProps('carousel', { items: Array.from({ length: 51 }, () => ({})) }).errors.length).toBeGreaterThan(0);
    expect(sanitizeContentProps('carousel', { items: [{ title: 'ok', image: 'ftp://x' }] }).errors.length).toBeGreaterThan(0);
  });
  it('validates translations against the enabled languages', () => {
    expect(sanitizeTranslations('banner', { hi: { title: 'x' } }, ['en', 'hi']).errors).toEqual([]);
    expect(sanitizeTranslations('banner', { fr: { title: 'x' } }, ['en', 'hi']).errors.length).toBe(1);
  });
});

describe('schedule and translation helpers', () => {
  const now = new Date('2025-06-01T12:00:00Z');
  it('inSchedule is start-inclusive and end-exclusive', () => {
    expect(inSchedule(null, null, now)).toBe(true);
    expect(inSchedule('2025-06-01T12:00:00Z', null, now)).toBe(true);
    expect(inSchedule('2025-06-01T12:00:01Z', null, now)).toBe(false);
    expect(inSchedule(null, '2025-06-01T12:00:00Z', now)).toBe(false);
    expect(inSchedule('2025-05-01T00:00:00Z', '2025-07-01T00:00:00Z', now)).toBe(true);
  });
  it('applyTranslation ignores blank overrides', () => {
    expect(applyTranslation({ title: 'A', subtitle: 'B', items: [1] }, { title: 'Z', subtitle: '', items: [] })).toEqual({ title: 'Z', subtitle: 'B', items: [1] });
    expect(applyTranslation({ a: 1 }, undefined)).toEqual({ a: 1 });
  });
});

describe('permissions', () => {
  it('resolves defaults per role and cleans stored lists', () => {
    expect(effectivePermissions('super_admin', '["media"]')).toContain('push');
    expect(effectivePermissions('admin', null)).toEqual(['content', 'media', 'master', 'submissions']);
    expect(effectivePermissions('editor', null)).toEqual(['screens']);
    expect(effectivePermissions('admin', '["push","users","zzz"]')).toEqual(['push']);
    expect(effectivePermissions('admin', 'not json')).toEqual(['content', 'media', 'master', 'submissions']);
  });
});
