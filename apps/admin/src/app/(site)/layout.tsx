import { RTL_LANGUAGES } from '@cms/shared';
import SiteFooter from '@/components/site/SiteFooter';
import SiteHeader from '@/components/site/SiteHeader';
import ShopProvider from '@/components/shop/ShopProvider';
import AccountProvider from '@/components/account/AccountProvider';
import StoreProvider from '@/components/store/StoreProvider';
import { chosenLang, getConfig } from '@/lib/site';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const requested = chosenLang();
  const { theme, site, screens, layout, features, animations } = await getConfig(requested);
  const pageFx = features.animations && animations.pageTransition !== 'none' ? `cms-page-${animations.pageTransition}` : '';
  const lang = requested && site.languages.includes(requested) ? requested : site.defaultLanguage;
  const wrap = { maxWidth: site.contentWidth === 'contained' ? site.maxWidth : undefined, paddingInline: site.pagePadding };
  const page = (
    <div lang={lang} dir={RTL_LANGUAGES.includes(lang) ? 'rtl' : 'ltr'} style={{ background: theme.background, color: theme.text, fontFamily: theme.fontFamily === 'System' ? 'system-ui, sans-serif' : theme.fontFamily, minHeight: '100vh', display: 'flex', flexDirection: 'column', overflowX: 'clip' }}>
      {layout.header.enabled && <SiteHeader header={layout.header} site={site} theme={theme} screens={screens} wrap={wrap} lang={lang} shop={features.shop} accounts={features.accounts} bookings={features.bookings} store={features.store} />}
      <main className={`mx-auto w-full flex-1 py-4 ${pageFx}`} style={wrap}>{children}</main>
      {layout.footer.enabled && <SiteFooter footer={layout.footer} site={site} theme={theme} wrap={wrap} />}
    </div>
  );
  // the cart, the signed-in customer and the header's cart badge all share one provider that covers the whole page
  const withStore = features.store ? <StoreProvider>{page}</StoreProvider> : page;
  const withShop = features.shop ? <ShopProvider theme={theme}>{withStore}</ShopProvider> : withStore;
  // one signed-in visitor shared by the shop, bookings and any other module
  return features.accounts ? <AccountProvider theme={theme} shop={features.shop}>{withShop}</AccountProvider> : withShop;
}
