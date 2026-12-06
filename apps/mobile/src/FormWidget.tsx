import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { FormFieldDef, PublicForm, Theme, validateSubmission } from '@cms/shared';
import { submitForm } from './api';

/** Native form. Same field types and validation rules as the website (shared validateSubmission). */
export default function FormWidget({ form, heading, description, theme }: { form?: PublicForm; heading?: string; description?: string; theme: Theme }) {
  const [values, setValues] = useState<Record<string, any>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [message, setMessage] = useState('');
  if (!form) return null; // disabled or missing form: the server leaves it out of the screen

  const set = (name: string, v: any) => { setValues((x) => ({ ...x, [name]: v })); if (errors[name]) setErrors((e) => ({ ...e, [name]: '' })); };

  async function submit() {
    if (!form || state === 'sending') return;
    const r = validateSubmission(form.fields, values);
    setErrors(r.errors);
    if (!r.ok) return;
    setState('sending'); setMessage('');
    const res = await submitForm(form.key, values);
    if (res.ok) { setState('done'); setMessage(res.message || form.successMessage); setValues({}); return; }
    if (res.errors) setErrors(res.errors);
    setMessage(res.message ?? '');
    setState('idle');
  }

  const card = { backgroundColor: theme.surface, borderRadius: theme.radius, padding: 16 };
  if (state === 'done') return <View style={card}><Text style={{ color: theme.text, fontWeight: '700' }}>{message}</Text></View>;

  const field = (f: FormFieldDef) => {
    const v = values[f.name];
    const input = [s.input, { borderColor: errors[f.name] ? '#dc2626' : '#0003', color: theme.text, borderRadius: theme.radius / 1.5, backgroundColor: theme.background }];
    switch (f.type) {
      case 'checkbox':
        return (
          <View style={s.row}><Switch value={!!v} onValueChange={(x) => set(f.name, x)} trackColor={{ true: theme.primary, false: '#cbd5e1' }} />
            <Text style={{ color: theme.text, flex: 1 }}>{f.label}{f.required ? ' *' : ''}</Text></View>
        );
      case 'select':
      case 'radio':
        return (
          <View style={s.chips}>
            {(f.options ?? []).map((o) => (
              <Pressable key={o} onPress={() => set(f.name, v === o ? '' : o)}
                style={[s.chip, { borderColor: theme.primary, backgroundColor: v === o ? theme.primary : 'transparent' }]}>
                <Text style={{ color: v === o ? '#fff' : theme.primary }}>{o}</Text>
              </Pressable>
            ))}
          </View>
        );
      default:
        return (
          <TextInput
            style={[input, f.type === 'textarea' && { minHeight: 90, textAlignVertical: 'top' }]} value={v == null ? '' : String(v)}
            onChangeText={(x) => set(f.name, x)} multiline={f.type === 'textarea'}
            placeholder={f.type === 'date' ? f.placeholder || 'YYYY-MM-DD' : f.placeholder} placeholderTextColor={theme.mutedText}
            keyboardType={f.type === 'email' ? 'email-address' : f.type === 'number' ? 'numeric' : f.type === 'phone' ? 'phone-pad' : 'default'}
            autoCapitalize={f.type === 'email' ? 'none' : 'sentences'} maxLength={f.type === 'number' || f.type === 'date' ? undefined : f.maxLength}
          />
        );
    }
  };

  return (
    <View style={card}>
      {!!(heading || form.name) && <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>{heading || form.name}</Text>}
      {!!(description || form.description) && <Text style={{ color: theme.mutedText, marginTop: 4 }}>{description || form.description}</Text>}
      <View style={{ marginTop: 12, gap: 12 }}>
        {form.fields.map((f) => (
          <View key={f.name}>
            {f.type !== 'checkbox' && <Text style={{ color: theme.text, fontWeight: '600', marginBottom: 4 }}>{f.label}{f.required ? ' *' : ''}</Text>}
            {field(f)}
            {!!f.helpText && !errors[f.name] && <Text style={{ color: theme.mutedText, fontSize: 12, marginTop: 3 }}>{f.helpText}</Text>}
            {!!errors[f.name] && <Text style={{ color: '#dc2626', fontSize: 12, marginTop: 3 }}>{errors[f.name]}</Text>}
          </View>
        ))}
      </View>
      {!!message && <Text style={{ color: '#dc2626', marginTop: 10 }}>{message}</Text>}
      <Pressable onPress={submit} disabled={state === 'sending'}
        style={{ marginTop: 14, backgroundColor: theme.primary, borderRadius: theme.radius, paddingVertical: 12, alignItems: 'center', opacity: state === 'sending' ? 0.6 : 1 }}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>{state === 'sending' ? 'Sending…' : form.submitLabel}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
});
