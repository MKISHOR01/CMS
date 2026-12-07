import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useShop } from './store';
import { MyBookingsScreen, PlainAccountScreen, ServiceScreen, ServicesScreen } from '../booking/screens';
import { AccountScreen, CartScreen, LoginScreen, Nav, OrderScreen, OrdersScreen, RestaurantScreen, RestaurantsScreen, Route, SearchScreen } from './screens';

export const routeTitle = (r: Route) => ({ restaurants: r.name === 'restaurants' && r.cuisine ? `${r.cuisine}` : 'Restaurants', restaurant: 'Menu', search: 'Search', cart: 'Your cart', orders: 'Your orders', order: 'Order', account: 'Account', login: 'Log in', services: 'Book a service', service: 'Book', 'my-bookings': 'My bookings' }[r.name]);

/** Turns a link such as "book:haircut" or "bookings" into a booking route. Returns null for anything else. */
export function parseBookingLink(link: string): Route | null {
  const m = link.match(/^book:([\w-]+)$/);
  if (m) return { name: 'service', slug: m[1] };
  return link === 'book:' || link === 'book' ? { name: 'services' } : link === 'my-bookings' ? { name: 'my-bookings' } : null;
}
/** Turns a link such as "shop:restaurant/biryani-house" or "shop:restaurants?cuisine=Pizza" into a route. */
export function parseShopLink(link: string): Route | null {
  const m = link.match(/^shop:([a-z]+)(?:\/([^?]*))?(?:\?(.*))?$/);
  if (!m) return null;
  const [, name, arg = '', query = ''] = m;
  const params = new URLSearchParams(query);
  if (name === 'restaurants') return { name, cuisine: params.get('cuisine') ?? undefined, q: params.get('q') ?? undefined };
  if (name === 'restaurant' && arg) return { name, slug: decodeURIComponent(arg) };
  if (name === 'order' && arg) return { name, id: decodeURIComponent(arg) };
  if (name === 'search' || name === 'cart' || name === 'orders' || name === 'account') return { name };
  if (name === 'login') return { name };
  return null;
}

export function ShopRoute({ route, nav, shopOn, bookingsOn }: { route: Route; nav: Nav; shopOn: boolean; bookingsOn: boolean }) {
  switch (route.name) {
    case 'restaurants': return <RestaurantsScreen route={route} nav={nav} />;
    case 'restaurant': return <RestaurantScreen slug={route.slug} nav={nav} />;
    case 'search': return <SearchScreen nav={nav} />;
    case 'cart': return <CartScreen nav={nav} />;
    case 'orders': return <OrdersScreen nav={nav} />;
    case 'order': return <OrderScreen id={route.id} nav={nav} />;
    case 'account': return shopOn ? <AccountScreen nav={nav} /> : <PlainAccountScreen nav={nav} bookingsOn={bookingsOn} />;
    case 'services': return <ServicesScreen nav={nav} />;
    case 'service': return <ServiceScreen slug={route.slug} nav={nav} />;
    case 'my-bookings': return <MyBookingsScreen nav={nav} />;
    case 'login': return <LoginScreen route={route} nav={nav} />;
  }
}

/** Bottom tabs for the shop. "Home" is the CMS home screen. */
export function ShopTabs({ active, nav }: { active: Route['name'] | 'home'; nav: Nav }) {
  const { theme, count } = useShop();
  const tabs: { id: Route['name'] | 'home'; label: string; icon: string; go: () => void }[] = [
    { id: 'home', label: 'Home', icon: '🏠', go: nav.home },
    { id: 'search', label: 'Search', icon: '🔍', go: () => nav.replace({ name: 'search' }) },
    { id: 'cart', label: count ? `Cart (${count})` : 'Cart', icon: '🛒', go: () => nav.replace({ name: 'cart' }) },
    { id: 'orders', label: 'Orders', icon: '🧾', go: () => nav.replace({ name: 'orders' }) },
    { id: 'account', label: 'Account', icon: '👤', go: () => nav.replace({ name: 'account' }) },
  ];
  return (
    <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: '#0002', backgroundColor: theme.surface }}>
      {tabs.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={t.label} onPress={t.go} style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
          <Text style={{ fontSize: 18 }}>{t.icon}</Text>
          <Text style={{ fontSize: 11, color: t.id === active ? theme.primary : theme.mutedText, fontWeight: t.id === active ? '700' : '400' }}>{t.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
