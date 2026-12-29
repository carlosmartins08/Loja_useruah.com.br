'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { composeCampaignPrice, type MovementMarkupSnapshot } from '@/lib/campaign-pricing';
import { useUser } from '@/context/UserContext';
import {
  ACTIVE_GUEST_KEY,
  createCartStorage,
  getUserCartStorageKey,
  mergeCartLines,
  parseCartStorageSnapshot,
  type CartStorageSnapshot,
} from '@/lib/cart-storage';

export interface CartItem {
  lineId: string;
  id: string;
  variantId: string;
  variantLabel?: string;
  name: string;
  price: number;
  basePrice: number;
  image: string;
  quantity: number;
  category?: string;
  spec?: string;
  productionDays?: number;
  productionDaysOrigin?: 'merchandising';
  pricingPolicyMinPrice?: number;
  campaignId?: string;
  campaignName?: string;
  campaignProgressivePriceRule?: string;
  organizationId?: string;
  priceCompositionVersion?: string;
  movementMarkup?: MovementMarkupSnapshot | null;
  customSpecs?: Record<string, string>;
}

interface CartContextType {
  experimental?: import('./KProvider').ExperimentalCart;
  cart: CartItem[];
  addToCart: (item: Omit<CartItem, 'lineId'> & { lineId?: string }) => void;
  removeFromCart: (lineId: string) => void;
  updateQuantity: (lineId: string, quantity: number) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  total: number;
  subtotal: number;
  discount: number;
  totalQuantity: number;
  gifting: {
    isGift: boolean;
    message: string;
    premiumPackage: boolean;
  };
  setGifting: (gifting: { isGift: boolean; message: string; premiumPackage: boolean }) => void;
}

export const CartContext = createContext<CartContextType | undefined>(undefined);

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function buildLineId(item: Pick<CartItem, 'id' | 'variantId' | 'spec' | 'campaignId' | 'campaignProgressivePriceRule'>) {
  // Separate price contexts so adding a campaign unit cannot reprice existing catalog units.
  const pricingContext = `${item.campaignId ?? 'catalog'}:${item.campaignProgressivePriceRule ?? 'baseline'}`;
  return `${item.id}:${item.variantId}:${item.spec ?? ''}:${pricingContext}`;
}

function applyPricingToCartItem(item: Omit<CartItem, 'lineId' | 'price'> & { lineId?: string; price?: number }, quantity: number): CartItem {
  const normalizedQuantity = Math.max(1, Math.floor(quantity));
  const basePrice = round2(item.basePrice ?? item.price ?? 0);
  const priceComposition = composeCampaignPrice({
    baseUnitPrice: basePrice,
    quantity: normalizedQuantity,
    progressivePriceRule: item.campaignProgressivePriceRule,
    minUnitPrice: item.pricingPolicyMinPrice,
  });
  const hasCampaignContext = Boolean(item.campaignId || item.campaignProgressivePriceRule);

  return {
    ...item,
    lineId: item.lineId ?? buildLineId(item),
    price: priceComposition.effectiveUnitPrice,
    basePrice,
    quantity: normalizedQuantity,
    priceCompositionVersion: hasCampaignContext ? priceComposition.priceCompositionVersion : undefined,
    movementMarkup: hasCampaignContext ? priceComposition.movementMarkup : undefined,
  };
}

function normalizeCartItem(input: CartItem | Record<string, unknown>) {
  const customSpecs =
    input.customSpecs && typeof input.customSpecs === 'object'
      ? (input.customSpecs as Record<string, string>)
      : undefined;
  const basePrice =
    typeof input.basePrice === 'number' && Number.isFinite(input.basePrice)
      ? input.basePrice
      : typeof input.price === 'number' && Number.isFinite(input.price)
        ? input.price
        : 0;

  return applyPricingToCartItem(
    {
      id: typeof input.id === 'string' ? input.id : '',
      variantId:
        typeof input.variantId === 'string' && input.variantId.trim().length > 0
          ? input.variantId
          : typeof customSpecs?.variantId === 'string' && customSpecs.variantId.trim().length > 0
            ? customSpecs.variantId
            : 'default',
      variantLabel: typeof input.variantLabel === 'string' ? input.variantLabel : undefined,
      name: typeof input.name === 'string' ? input.name : 'Produto',
      image: typeof input.image === 'string' ? input.image : '',
      price: typeof input.price === 'number' ? input.price : basePrice,
      basePrice,
      quantity: typeof input.quantity === 'number' ? input.quantity : 1,
      category: typeof input.category === 'string' ? input.category : undefined,
      spec: typeof input.spec === 'string' ? input.spec : undefined,
       productionDays:
         input.productionDaysOrigin === 'merchandising' &&
         typeof input.productionDays === 'number' &&
         Number.isFinite(input.productionDays)
           ? input.productionDays
           : undefined,
       productionDaysOrigin: input.productionDaysOrigin === 'merchandising' ? 'merchandising' : undefined,
      pricingPolicyMinPrice: typeof input.pricingPolicyMinPrice === 'number' ? input.pricingPolicyMinPrice : undefined,
      campaignId: typeof input.campaignId === 'string' ? input.campaignId : undefined,
      campaignName: typeof input.campaignName === 'string' ? input.campaignName : undefined,
      campaignProgressivePriceRule:
        typeof input.campaignProgressivePriceRule === 'string' ? input.campaignProgressivePriceRule : undefined,
      organizationId: typeof input.organizationId === 'string' ? input.organizationId : undefined,
      customSpecs,
    },
    typeof input.quantity === 'number' ? input.quantity : 1
  );
}

function createCartRevision() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

function reprice(items: CartItem[]) {
  return mergeCartLines(items, []).map(item => applyPricingToCartItem(item, item.quantity));
}

function parseSnapshot(raw: unknown) {
  const snapshot = parseCartStorageSnapshot<CartItem>(raw);
  if (!snapshot) return null;
  for (const item of snapshot.items) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 ||
        !Number.isFinite(item.basePrice ?? item.price) ||
        (item.variantId !== undefined && (typeof item.variantId !== 'string' || !item.variantId.trim()))) return null;
  }
  const items = reprice(snapshot.items.map(normalizeCartItem));
  return items.every(item => Number.isSafeInteger(item.quantity)) ? { ...snapshot, items } : null;
}

const storage = createCartStorage(parseSnapshot, createCartRevision, reprice);
const lockName = 'ruah-cart:storage';
const emptyGift = { isGift: false, message: '', premiumPackage: false };

type CartSession = {
  id: symbol;
  queuedAddsFrom?: symbol;
  key: string;
  expectedRevision: string | undefined;
  unconfirmed: boolean;
  snapshot: CartStorageSnapshot<CartItem> | null;
  open: boolean;
  gift: typeof emptyGift;
};

function freshSession(key: string, snapshot: CartSession['snapshot'], queuedAddsFrom?: symbol): CartSession {
  return { id: Symbol(), queuedAddsFrom, key, snapshot, expectedRevision: snapshot?.revision,
    unconfirmed: false, open: false, gift: emptyGift };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isSessionReady, userId } = useUser();
  const key = !isSessionReady ? null : isAuthenticated ? getUserCartStorageKey(userId) : ACTIVE_GUEST_KEY;
  const owner = useRef<CartSession | null>(null);
  const [view, setView] = useState<CartSession | null>(null);
  if (view && view.key !== key) setView(null);

  function publish(next: CartSession | null) {
    owner.current = next;
    setView(next);
  }

  useEffect(() => {
    let cancelled = false;
    owner.current = null;
    function hydrate(locked: boolean, refreshOnly = false) {
      if (cancelled) return;
      if (!key) return;
      let snapshot = storage.current(key);
      if (snapshot === undefined) return publish(null);
      const previous = owner.current;
      if (refreshOnly && previous && previous.expectedRevision === snapshot?.revision) {
        if (previous.unconfirmed) publish({ ...previous, unconfirmed: false });
        return;
      }
      if (locked && key !== ACTIVE_GUEST_KEY) snapshot = storage.recover(key, snapshot);
      // An addition already queued in this tab may outlive the consumed guest
      // revision. Never carry over an edit, a new callback or a different login.
      const queuedAddsFrom = refreshOnly && key === ACTIVE_GUEST_KEY &&
        previous?.unconfirmed && snapshot === null ? previous.id : undefined;
      publish(freshSession(key, snapshot, queuedAddsFrom));
    }
    const locks = window.navigator?.locks;
    if (key && locks) {
      void locks.request(lockName, () => hydrate(true)).catch(() => hydrate(false));
    } else {
      void Promise.resolve().then(() => hydrate(false));
    }
    function refresh(event: StorageEvent) {
      if (!key || (event.key !== null && event.key !== key)) return;
      hydrate(false, true);
    }
    window.addEventListener?.('storage', refresh);
    return () => {
      cancelled = true;
      owner.current = null;
      window.removeEventListener?.('storage', refresh);
    };
  }, [key]);

  const session = view?.key === key ? view : null;
  const visibleCart = session?.snapshot?.items ?? [];
  const visibleGifting = session?.gift ?? emptyGift;

  function change(transform: (items: CartItem[]) => CartItem[], operation: 'add' | 'edit' = 'edit') {
    if (!session || owner.current?.id !== session.id || !window.navigator?.locks) return;
    void window.navigator.locks.request(lockName, () => {
      const current = owner.current;
      if (!current || (current.id !== session.id &&
          !(operation === 'add' && current.queuedAddsFrom === session.id))) return;
      const saved = storage.current(session.key);
      if (saved === undefined) return publish(null);
      // Observing consumption under the lock must have the same effect as
      // receiving the storage event, even when a stale edit is first in line.
      let base = current;
      if (saved?.revision !== current.expectedRevision) {
        if (!current.unconfirmed || session.key !== ACTIVE_GUEST_KEY || saved !== null) return publish(null);
        base = freshSession(session.key, null, current.id);
        publish(base);
        if (operation !== 'add') return;
      }
      const items = transform(base.snapshot?.items ?? []);
      const next = { version: 1 as const, revision: createCartRevision(), items,
        mergedGuestRevision: saved?.mergedGuestRevision };
      if (!parseSnapshot(next)) return;
      const result = storage.save(session.key, next);
      // A completed setItem changes the revision to compare even if read-back fails.
      publish({ ...base, snapshot: next,
        expectedRevision: result === 'failed' ? saved?.revision : next.revision,
        unconfirmed: result === 'unconfirmed',
        open: base.open || operation === 'add' });
    }).catch(() => {
      if (owner.current?.id === session.id) publish(null);
    });
  }

  const addToCart: CartContextType['addToCart'] = item => change(prev => {
    const next = applyPricingToCartItem(item, item.quantity);
    if (!prev.some(row => row.lineId === next.lineId)) return [...prev, next];
    return prev.map(row => row.lineId === next.lineId
      ? applyPricingToCartItem({ ...row, ...next }, row.quantity + next.quantity) : row);
  }, 'add');
  const removeFromCart = (lineId: string) => change(prev => prev.filter(item => item.lineId !== lineId));
  const updateQuantity = (lineId: string, quantity: number) => {
    if (quantity >= 1) change(prev => prev.map(item => item.lineId === lineId
      ? applyPricingToCartItem(item, quantity) : item));
  };
  const clearCart = () => change(() => []);
  function setIsCartOpen(open: boolean) {
    if (!session || owner.current?.id !== session.id) return;
    publish({ ...owner.current, open });
  }
  function updateGifting(gift: typeof emptyGift) {
    if (!session || owner.current?.id !== session.id) return;
    publish({ ...owner.current, gift });
  }
  const totalQuantity = visibleCart.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = round2(visibleCart.reduce((acc, item) => acc + item.basePrice * item.quantity, 0));
  const total = round2(visibleCart.reduce((acc, item) => acc + item.price * item.quantity, 0));
  const discount = round2(subtotal - total);

  return (
    <CartContext.Provider
      value={{
        cart: visibleCart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        isCartOpen: session?.open ?? false,
        setIsCartOpen,
        total,
        subtotal,
        discount,
        totalQuantity,
        gifting: visibleGifting,
        setGifting: updateGifting,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
