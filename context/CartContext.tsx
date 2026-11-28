'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { composeCampaignPrice, type MovementMarkupSnapshot } from '@/lib/campaign-pricing';
import { useUser } from '@/context/UserContext';
import {
  GUEST_CART_STORAGE_KEY,
  getUserCartStorageKey,
  mergeCartLines,
  mergeGuestCartSnapshot,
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

const CartContext = createContext<CartContextType | undefined>(undefined);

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

function readCartSnapshot(key: string): CartStorageSnapshot<CartItem> | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const snapshot = parseCartStorageSnapshot<CartItem>(JSON.parse(raw));
    if (!snapshot) return null;
    const items = snapshot.items
        .filter((item): item is CartItem => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
        .map((item) => normalizeCartItem(item))
        .filter((item) => item.id.trim().length > 0 && item.variantId.trim().length > 0);
    return {
      ...snapshot,
      items: mergeCartLines(items, []).map((item) => applyPricingToCartItem(item, item.quantity)),
    };
  } catch {
    return null;
  }
}

function writeCartSnapshot(key: string, snapshot: CartStorageSnapshot<CartItem>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isSessionReady, userId } = useUser();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOwnerKey, setCartOwnerKey] = useState<string | null>(null);
  const [isCartHydrated, setIsCartHydrated] = useState(false);
  const [cartRevision, setCartRevision] = useState('');
  const [mergedGuestRevision, setMergedGuestRevision] = useState<string | undefined>();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [gifting, setGifting] = useState({ isGift: false, message: '', premiumPackage: false });
  const activeCartKey = isAuthenticated ? getUserCartStorageKey(userId) : GUEST_CART_STORAGE_KEY;

  useEffect(() => {
    if (!isSessionReady) return;
    if (isCartHydrated && cartOwnerKey === activeCartKey) return;
    if (!activeCartKey) return;
    const accountSnapshot = activeCartKey === GUEST_CART_STORAGE_KEY ? null : readCartSnapshot(activeCartKey);
    let nextSnapshot = activeCartKey === GUEST_CART_STORAGE_KEY ? readCartSnapshot(GUEST_CART_STORAGE_KEY) : accountSnapshot;
    let nextItems = nextSnapshot?.items ?? [];
    let nextMergedGuestRevision = nextSnapshot?.mergedGuestRevision;

    if (activeCartKey !== GUEST_CART_STORAGE_KEY) {
      const storedGuestSnapshot = readCartSnapshot(GUEST_CART_STORAGE_KEY);
      const guestSnapshot = cartOwnerKey === GUEST_CART_STORAGE_KEY && cartRevision
        ? { version: 1 as const, revision: cartRevision, items: cart }
        : storedGuestSnapshot;
      const mergeResult = mergeGuestCartSnapshot(accountSnapshot, guestSnapshot);
      nextItems = mergeCartLines(mergeResult.items, []).map((item) =>
        applyPricingToCartItem(item, item.quantity)
      );
      nextMergedGuestRevision = mergeResult.mergedGuestRevision;

      if (guestSnapshot?.items.length && guestSnapshot.revision) {
        const mergedSnapshot: CartStorageSnapshot<CartItem> = {
          version: 1,
          revision: createCartRevision(),
          mergedGuestRevision: nextMergedGuestRevision,
          items: nextItems,
        };
        if (writeCartSnapshot(activeCartKey, mergedSnapshot)) {
          nextSnapshot = mergedSnapshot;
          try {
            window.localStorage.removeItem(GUEST_CART_STORAGE_KEY);
          } catch {
            // The stored merge receipt prevents duplicate quantities on retry.
          }
        }
      }
    }

    const timeoutId = window.setTimeout(() => {
      setCart(nextItems);
      setCartOwnerKey(activeCartKey);
      setCartRevision(nextSnapshot?.revision ?? createCartRevision());
      setMergedGuestRevision(nextMergedGuestRevision);
      setIsCartOpen(false);
      setGifting({ isGift: false, message: '', premiumPackage: false });
      setIsCartHydrated(true);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [activeCartKey, cart, cartOwnerKey, cartRevision, isCartHydrated, isSessionReady]);

  useEffect(() => {
    if (!isCartHydrated || !isSessionReady || !activeCartKey || cartOwnerKey !== activeCartKey) return;
    writeCartSnapshot(activeCartKey, {
      version: 1,
      revision: cartRevision || createCartRevision(),
      mergedGuestRevision,
      items: cart,
    });
  }, [activeCartKey, cart, cartOwnerKey, cartRevision, isCartHydrated, isSessionReady, mergedGuestRevision]);

  const addToCart = (item: Omit<CartItem, 'lineId'> & { lineId?: string }) => {
    if (!isSessionReady || !activeCartKey || cartOwnerKey !== activeCartKey) return;
    setCart((prev) => {
      const nextItem = applyPricingToCartItem(item, item.quantity);
      const existing = prev.find((row) => row.lineId === nextItem.lineId);
      if (existing) {
        return prev.map((row) =>
          row.lineId === nextItem.lineId ? applyPricingToCartItem({ ...row, ...nextItem }, row.quantity + nextItem.quantity) : row
        );
      }
      return [...prev, nextItem];
    });
    setCartRevision(createCartRevision());
    setIsCartOpen(true);
  };

  const removeFromCart = (lineId: string) => {
    if (!isSessionReady || !activeCartKey || cartOwnerKey !== activeCartKey) return;
    setCart((prev) => prev.filter((item) => item.lineId !== lineId));
    setCartRevision(createCartRevision());
  };

  const updateQuantity = (lineId: string, quantity: number) => {
    if (quantity < 1 || !isSessionReady || !activeCartKey || cartOwnerKey !== activeCartKey) return;
    setCart((prev) =>
      prev.map((item) => (item.lineId === lineId ? applyPricingToCartItem(item, quantity) : item))
    );
    setCartRevision(createCartRevision());
  };

  const clearCart = () => {
    if (!isSessionReady || !activeCartKey || cartOwnerKey !== activeCartKey) return;
    setCart([]);
    setCartRevision(createCartRevision());
  };

  const visibleCart = isSessionReady && activeCartKey && cartOwnerKey === activeCartKey ? cart : [];
  const hasActiveCartOwner = Boolean(isSessionReady && activeCartKey && cartOwnerKey === activeCartKey);
  const visibleGifting = hasActiveCartOwner ? gifting : { isGift: false, message: '', premiumPackage: false };
  const updateGifting = (nextGifting: typeof gifting) => {
    if (!hasActiveCartOwner) return;
    setGifting(nextGifting);
  };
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
        isCartOpen,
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
