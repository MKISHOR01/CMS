'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useShop } from '@/components/shop/ShopProvider';
import { AddressDto } from '@cms/shared';
import AddressForm from '@/components/shop/AddressForm';
import { useAccount } from '@/components/account/AccountProvider';
import { accountApi } from '@/lib/account-api';
import { shopApi } from '@/lib/shop-api';
import Gate from '@/components/shop/Gate';

export default function Account() {
  const { theme, customer, ready, signOut, refreshCustomer, shop } = useAccount();
  const router = useRouter();
  const [name, setName] = useState(''); const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { if (customer) { setName(customer.name ?? ''); setEmail(customer.email ?? ''); } }, [customer]);
  if (ready && !customer) return <Gate />;
  if (!customer) return null;
  const box = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 16 } as const;
  const input = { width: '100%', padding: '10px 12px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.background, color: theme.text } as const;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault(); setMsg('');
    try { await accountApi('/me', { method: 'PATCH', body: { name: name || undefined, email: email || undefined } }); await refreshCustomer(); setMsg('Saved'); } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 16 }}>
      <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Your account</h1>
      <form onSubmit={saveProfile} style={{ ...box, display: 'grid', gap: 10 }}>
        <div style={{ color: theme.mutedText }}>Mobile: <b style={{ color: theme.text }}>{customer.phone}</b></div>
        <input style={input} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        <input style={input} placeholder="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><button style={{ padding: '10px 20px', borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Save</button><span style={{ color: msg === 'Saved' ? '#15803d' : '#b91c1c', fontSize: 14 }}>{msg}</span></div>
      </form>
      {shop && <Addresses />}
      <div style={{ display: 'flex', gap: 12 }}>
        <button onClick={() => { signOut(); router.push('/'); }} style={{ padding: '10px 20px', borderRadius: theme.radius, border: '1px solid #0003', background: 'none', color: theme.text, cursor: 'pointer' }}>Sign out</button>
        <button onClick={async () => { if (confirm('Sign out on every device?')) { await accountApi('/logout-all', { body: {} }); signOut(); router.push('/'); } }} style={{ padding: '10px 20px', borderRadius: theme.radius, border: 0, background: 'none', color: theme.mutedText, cursor: 'pointer', textDecoration: 'underline' }}>Sign out everywhere</button>
      </div>
    </div>
  );
}

/** Delivery addresses: only while the shop is on (this component is only rendered then). */
function Addresses() {
  const { theme } = useShop();
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [adding, setAdding] = useState(false);
  const load = useCallback(() => shopApi<AddressDto[]>('/addresses').then(setAddresses).catch(() => undefined), []);
  useEffect(() => { load(); }, [load]);
  const box = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 16 } as const;
  return (
    <div style={box}>
        <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 8px' }}>Saved addresses</h2>
        {addresses.map((a) => (
          <div key={a.id} style={{ display: 'flex', gap: 12, padding: '8px 0', borderTop: '1px solid #0001', alignItems: 'center' }}>
            <div style={{ flex: 1 }}><b>{a.label}</b>{a.isDefault && <span style={{ marginLeft: 8, fontSize: 12, color: theme.primary }}>Default</span>}<div style={{ color: theme.mutedText, fontSize: 14 }}>{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city} {a.pincode}</div></div>
            {!a.isDefault && <button onClick={async () => { await shopApi(`/addresses/${a.id}`, { method: 'PATCH', body: { ...a, line2: a.line2 ?? undefined, landmark: a.landmark ?? undefined, phone: a.phone ?? undefined, lat: a.lat ?? undefined, lng: a.lng ?? undefined, isDefault: true } }); load(); }} style={{ background: 'none', border: 0, color: theme.primary, cursor: 'pointer' }}>Make default</button>}
            <button onClick={async () => { if (confirm('Delete this address?')) { await shopApi(`/addresses/${a.id}`, { method: 'DELETE' }); load(); } }} style={{ background: 'none', border: 0, color: '#b91c1c', cursor: 'pointer' }}>Delete</button>
          </div>
        ))}
        {adding ? <AddressForm onSaved={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} /> : <button onClick={() => setAdding(true)} style={{ background: 'none', border: 0, color: theme.primary, fontWeight: 700, cursor: 'pointer', padding: '10px 0 0' }}>+ Add a new address</button>}
      </div>
  );
}
