import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { EST_COST_PER_IMAGE_USD, FALLBACK_PRICES, FREE_TRIAL_IMAGES, PLUS_MONTHLY_IMAGES, PRODUCTS, TESTING_UNLIMITED, balance, hasPlus, type ProductId } from '@/core/billing';
import { getLang, t } from '@/i18n';
import { buy, loadProducts, restore, type StoreProduct } from '@/services/store';
import { useApp } from '@/state/app';
import { useWallet } from '@/state/billing';
import { Banner, Button, Hairline, Header, Numbered, Screen, Txt } from '@/ui/components';
import { space } from '@/ui/theme';

/** Plans & AI credits: Sara Plus (monthly / yearly) and credit packs, bought through the App Store. */
export default function Plans() {
  const app = useApp();
  const c = app.colors;
  const wallet = useWallet();
  const now = new Date();
  const bal = balance(wallet, now);
  const plus = hasPlus(wallet, now);
  const [products, setProducts] = useState<StoreProduct[] | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadProducts().then((p) => alive && setProducts(p));
    return () => {
      alive = false;
    };
  }, []);

  const storeReady = !!products && products.length > 0;
  const price = (id: ProductId) => products?.find((p) => p.id === id)?.price ?? FALLBACK_PRICES[id];
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(getLang() === 'ar' ? 'ar' : undefined);

  const purchase = async (id: ProductId) => {
    setError(null);
    setBusy(id);
    try {
      await buy(id);
    } catch (e) {
      const msg = (e as Error).message || '';
      if (!/cancel/i.test(msg)) setError(msg || 'error');
    } finally {
      setBusy(null);
    }
  };

  const doRestore = async () => {
    setError(null);
    setBusy('restore');
    try {
      const n = await restore();
      Alert.alert(t('plans.restoreTitle'), n ? t('plans.restored', { n }) : t('plans.nothingToRestore'));
    } catch (e) {
      setError((e as Error).message || 'error');
    } finally {
      setBusy(null);
    }
  };

  const planButton = (id: ProductId, label: string) => (
    <Button
      label={`${label} · ${price(id)}`}
      variant={id === PRODUCTS.plusYearly ? 'primary' : 'outline'}
      onPress={() => purchase(id)}
      busy={busy === id}
      disabled={!storeReady || !!busy}
    />
  );

  return (
    <Screen>
      <Header title={t('plans.title')} onBack={() => router.back()} backIcon="close" />
      <ScrollView contentContainerStyle={{ padding: space.md, gap: space.lg, paddingBottom: space.xxl }}>
        {TESTING_UNLIMITED ? <Banner text={t('plans.testing')} /> : null}

        <View style={{ gap: space.sm }}>
          <Numbered n={1} label={t('plans.usage')} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt variant="body">{t('plans.thisMonth')}</Txt>
            <Txt variant="labelStrong">{t('plans.images', { n: wallet.usedThisMonth })}</Txt>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt variant="body">{t('plans.allTime')}</Txt>
            <Txt variant="labelStrong">{t('plans.images', { n: wallet.lifetimeUsed })}</Txt>
          </View>
          <Txt variant="small" muted>
            {t('plans.costNote', { cost: `$${(wallet.usedThisMonth * EST_COST_PER_IMAGE_USD).toFixed(2)}` })}
          </Txt>
          {bal.unlimited ? (
            <Txt variant="labelStrong">{t('plans.unlimited')}</Txt>
          ) : (
            <Txt variant="labelStrong" color={bal.total ? c.text : c.accent}>
              {t('plans.left', { n: bal.total })}
            </Txt>
          )}
        </View>

        <Hairline />
        <View style={{ gap: space.sm }}>
          <Numbered n={2} label={t('plans.plus')} right={plus && wallet.plusUntil ? <Txt variant="small">{t('plans.activeUntil', { date: fmtDate(wallet.plusUntil) })}</Txt> : null} />
          {[t('plans.plusAi', { n: PLUS_MONTHLY_IMAGES }), t('plans.plusModel'), t('plans.plusTopUp')].map((line) => (
            <Txt key={line} variant="body">
              {`—  ${line}`}
            </Txt>
          ))}
          {planButton(PRODUCTS.plusYearly, t('plans.yearly'))}
          {planButton(PRODUCTS.plusMonthly, t('plans.monthly'))}
        </View>

        <Hairline />
        <View style={{ gap: space.sm }}>
          <Numbered n={3} label={t('plans.packs')} />
          <Txt variant="small" muted>
            {t('plans.packsNote')}
          </Txt>
          {planButton(PRODUCTS.credits20, t('plans.pack', { n: 20 }))}
          {planButton(PRODUCTS.credits60, t('plans.pack', { n: 60 }))}
        </View>

        <Hairline />
        <View style={{ gap: space.sm }}>
          <Numbered n={4} label={t('plans.free')} />
          <Txt variant="body">{t('plans.freeList', { n: FREE_TRIAL_IMAGES })}</Txt>
        </View>

        {error ? <Banner tone="error" text={error} /> : null}
        {products === undefined ? null : !storeReady ? (
          <Txt variant="small" muted>
            {t('plans.storeNotReady')}
          </Txt>
        ) : null}
        <Button label={t('plans.restore')} variant="text" onPress={doRestore} busy={busy === 'restore'} disabled={!storeReady || !!busy} />
        <Txt variant="small" muted>
          {t('plans.legal')}
        </Txt>
      </ScrollView>
    </Screen>
  );
}
