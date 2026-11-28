'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Search, ShoppingBag, User, Menu, ChevronDown, ArrowRight, Compass, Camera } from 'lucide-react';
import Link from 'next/link';
import { AppImage } from '@/components/shared/AppImage';
import { useCart } from '@/context/CartContext';
import { useUser } from '@/context/UserContext';
import { SearchOverlay } from './SearchOverlay';
import { ProfilePhotoModal } from './ProfilePhotoModal';
import { resolveHomeByRole } from '@/lib/role-routing/access-routing';
import { MobileMenu } from '@/components/navigation/header/MobileMenu';
import { RoleSwitcher } from '@/components/navigation/RoleSwitcher';
import { BRAND_EDITORIAL_ASSETS } from '@/lib/brand-assets';
import { useStyleGuide } from '@/context/StyleGuideContext';

function ProfilePhotoControl({
  profilePhoto,
  onSave,
}: {
  profilePhoto: string | null;
  onSave: (file: File | null) => void;
}) {
  const [isOpen, setIsOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        aria-label="Alterar foto de perfil nesta sessão"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
        className="absolute -bottom-2 -right-2 z-10 flex min-h-9 min-w-9 items-center justify-center rounded-full border border-ruah-200 bg-white p-2 text-ruah-700 shadow-sm transition-colors hover:bg-ruah-50 focus-visible:outline-offset-2"
      >
        <Camera size={14} aria-hidden="true" />
      </button>
      <ProfilePhotoModal
        isOpen={isOpen}
        currentPhotoUrl={profilePhoto}
        onClose={() => setIsOpen(false)}
        onSave={onSave}
      />
    </>
  );
}

export function Header() {
  const [isScrolled, setIsScrolled] = React.useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const [isCatalogMenuOpen, setIsCatalogMenuOpen] = React.useState(false);
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const searchTriggerRef = React.useRef<HTMLButtonElement>(null);
  const { setIsCartOpen, cart } = useCart();
  const { profilePhoto, setProfilePhotoFile, userRole, isAuthenticated } = useUser();
  const { openStyleGuide } = useStyleGuide();
  const accountHref = isAuthenticated ? resolveHomeByRole(userRole) : '/login';
  
  const cartItemCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  React.useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const skipToMainContent = () => {
    const main = document.querySelector<HTMLElement>('main');
    if (!main) return;

    const hadTabIndex = main.hasAttribute('tabindex');
    if (!hadTabIndex) main.tabIndex = -1;
    main.focus({ preventScroll: true });
    const headerHeight = document.getElementById('main-header')?.getBoundingClientRect().height ?? 0;
    window.scrollTo({
      top: Math.max(0, window.scrollY + main.getBoundingClientRect().top - headerHeight - 8),
      behavior: 'instant',
    });
    if (!hadTabIndex) main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
  };

  return (
    <header 
      id="main-header"
      className="fixed top-0 left-0 right-0 z-header transition-all duration-500"
    >
      <button
        type="button"
        onClick={skipToMainContent}
        className="absolute left-4 top-2 z-50 -translate-y-24 rounded-xl bg-ruah-950 px-4 py-3 text-sm font-bold text-white shadow-lg focus:translate-y-0"
      >
        Pular para o conteudo principal
      </button>
      <div inert={isScrolled} aria-hidden={isScrolled} className={`hidden md:block bg-ruah-950 text-white py-2 transition-all duration-500 overflow-hidden ${isScrolled ? 'h-0 py-0 opacity-0' : 'h-9 opacity-100'}`}>
         <div className="section-container flex justify-between items-center h-full">
            <div className="flex items-center gap-6">
               <span className="text-xs font-semibold uppercase tracking-[0.08em] opacity-60">UseRuah / Brasil</span>
               <span className="text-xs font-semibold uppercase tracking-[0.08em] text-accent-gold">Prazo e frete sob confirmação</span>
            </div>
            <div className="flex items-center gap-6">
               <Link href="/quem-somos" className="text-xs font-semibold uppercase tracking-[0.08em] opacity-70 hover:opacity-100 transition-opacity">Quem Somos</Link>
               <Link href="/help-center" className="text-xs font-semibold uppercase tracking-[0.08em] opacity-70 hover:opacity-100 transition-opacity">Ajuda</Link>
               <Link href="/policies" className="text-xs font-semibold uppercase tracking-[0.08em] opacity-70 hover:opacity-100 transition-opacity">Logística</Link>
            </div>
         </div>
      </div>

      <div className={`transition-all duration-700 ${
        isScrolled ? 'bg-white/95 backdrop-blur-xl border-b border-ruah-100 py-2 md:py-3 shadow-glass' : 'bg-white/85 backdrop-blur-lg py-4 md:py-8'
      }`}>
        <SearchOverlay isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} triggerRef={searchTriggerRef} />
        <div className="section-container">
          <div className="flex items-center justify-between gap-8 relative">
            {/* Mobile Menu Icon */}
            <button 
              className="p-2 hover:bg-ruah-950 hover:text-white rounded-full transition-all md:hidden" 
              onClick={() => setIsMobileMenuOpen(true)}
              id="btn-mobile-menu"
              aria-label="Abrir menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-main-menu"
            >
              <Menu size={20} />
            </button>

            {/* Left Nav (Desktop) */}
            <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-10 flex-1">
                <div
                  className="relative group"
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') setIsCatalogMenuOpen(true);
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) setIsCatalogMenuOpen(false);
                  }}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsCatalogMenuOpen(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== 'Escape' || !isCatalogMenuOpen) return;
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.querySelector('button')?.focus();
                    setIsCatalogMenuOpen(false);
                  }}
                >
                   <motion.button
                     type="button"
                     whileHover={{ y: -2 }}
                     aria-expanded={isCatalogMenuOpen}
                     aria-label="Sopro Ruah, navegar pelo catálogo"
                     onFocus={(event) => {
                       if (event.currentTarget.matches(':focus-visible')) setIsCatalogMenuOpen(true);
                     }}
                     onClick={(event) => {
                       if (event.detail === 0 || (event.nativeEvent instanceof PointerEvent && event.nativeEvent.pointerType === 'mouse')) {
                         setIsCatalogMenuOpen(true);
                       } else {
                         setIsCatalogMenuOpen((open) => !open);
                       }
                     }}
                     aria-controls="sopro-ruah-catalog-menu"
                     className="flex items-center gap-2 cursor-pointer py-2 px-4 rounded-full hover:bg-ruah-50 group-hover:text-accent-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-gold transition-all duration-300"
                   >
                      <span className="text-xs font-semibold uppercase tracking-[0.1em]">Sopro Ruah</span>
                      <ChevronDown size={10} className="group-hover:rotate-180 transition-transform duration-500" />
                   </motion.button>
                  
                  {/* Mega Menu */}
                  <div
                    id="sopro-ruah-catalog-menu"
                    aria-hidden={!isCatalogMenuOpen}
                    inert={!isCatalogMenuOpen}
                    className={`absolute top-full left-0 pt-6 transition-all duration-700 z-dropdown ${isCatalogMenuOpen ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-8 pointer-events-none'}`}
                  >
                     <div className="bg-white border border-ruah-100 shadow-fancy rounded-[3rem] p-12 w-[800px] grid grid-cols-12 gap-12">
                        <div className="col-span-4 pr-8 border-r border-ruah-50">
                           <h4 className="text-[10px] font-bold text-accent-gold uppercase tracking-[0.2em] mb-8 bg-accent-gold/5 py-1 px-4 rounded-full inline-block">Conectar</h4>
                           <ul className="space-y-5">
                              {[
                                { label: 'Catálogo completo', href: '/shop' },
                                { label: 'Linha autoral', href: '/shop?segment=Customizada' },
                                { label: 'Campanhas', href: '/shop?category=Campanhas' }
                              ].map(item => (
                                <li key={item.label} className="group/item">
                                   <Link href={item.href} className="flex items-center justify-between group-hover/item:text-accent-gold transition-colors">
                                      <span className="text-sm font-serif italic text-ruah-950">{item.label}</span>
                                      <ArrowRight size={14} className="opacity-0 -translate-x-4 group-hover/item:opacity-100 group-hover/item:translate-x-0 transition-all text-accent-gold" />
                                   </Link>
                                </li>
                              ))}
                           </ul>
                        </div>
                        <div className="col-span-4 pr-8 border-r border-ruah-50">
                           <h4 className="text-[10px] font-bold text-ruah-300 uppercase tracking-[0.2em] mb-8">Vestir</h4>
                           <ul className="space-y-4">
                              {['Autoral', 'Campanhas', 'Fardamento', 'Acessórios'].map(cat => (
                                <li key={cat}>
                                   <Link href={`/shop?category=${encodeURIComponent(cat)}`} className="text-sm font-serif italic text-ruah-950 hover:text-accent-gold transition-colors">{cat}</Link>
                                </li>
                              ))}
                           </ul>
                        </div>
                        <div className="col-span-4">
                           <div className="relative aspect-[4/5] rounded-[2rem] overflow-hidden group/img">
                              <AppImage context="content-banner" src={BRAND_EDITORIAL_ASSETS.megaMenuCard} alt="Respiro" fill className="object-cover group-hover/img:scale-110 transition-all duration-1000" />
                              <div className="absolute inset-0 bg-gradient-to-t from-ruah-950/80 to-transparent flex flex-col justify-end p-6">
                                 <span className="text-white text-[11px] font-serif italic font-black uppercase mb-1">Inspirar.</span>
                                 <p className="text-white/60 text-[8px] font-bold uppercase tracking-widest leading-relaxed">Conheça nosso Manifesto e as histórias por trás das peças.</p>
                              </div>
                           </div>
                        </div>
                     </div>
                  </div>
               </div>
               
               <motion.div whileHover={{ y: -2 }}>
                  <Link href="/shop" className="group flex items-center gap-2 py-2 px-4 rounded-full hover:bg-ruah-50 transition-all duration-300">
                     <span className="text-xs font-semibold uppercase tracking-[0.1em] text-ruah-950 group-hover:text-accent-gold transition-colors">Coleções</span>
                     <div className="w-1 h-1 rounded-full bg-accent-gold animate-pulse" />
                  </Link>
               </motion.div>
               <motion.div whileHover={{ y: -2 }}>
                  <Link href="/help-center" className="py-2 px-4 rounded-full hover:bg-ruah-50 text-xs font-semibold uppercase tracking-[0.1em] text-ruah-950 hover:text-accent-gold transition-all duration-300">Ajuda</Link>
               </motion.div>
            </nav>

            {/* Logo (Centered on Desktop) */}
            <Link href="/" className="md:absolute md:left-1/2 md:-translate-x-1/2 group" id="logo-link">
               <AppImage context="content-banner"
                 src="/brand/SVG/logo-wordmark-dark.svg"
                 alt="UseRuah"
                 width={220}
                 height={58}
                 priority
                 className="h-7 md:h-9 w-auto"
               />
            </Link>

            {/* Right Actions */}
            <div className="flex items-center gap-1 md:gap-4 flex-1 justify-end" id="header-actions">
               <div className="hidden md:flex mr-2">
                 <RoleSwitcher variant="desktop" />
               </div>
               <button 
                 onClick={openStyleGuide}
                 aria-label="Abrir guia de estilo"
                 className="hidden lg:flex items-center gap-2 px-4 py-2 border border-ruah-100 rounded-full group hover:bg-ruah-950 hover:text-white transition-all mr-2"
               >
                  <Compass size={10} className="text-accent-gold" />
                  <span className="text-[9px] font-bold uppercase tracking-widest text-ruah-950 group-hover:text-white">Guia de estilo</span>
               </button>
               <button 
                 ref={searchTriggerRef}
                 onClick={() => setIsSearchOpen(true)}
                 aria-label="Abrir busca"
                 className="p-2 hover:bg-ruah-50 rounded-full transition-colors" 
                 id="btn-search"
               >
                 <Search size={18} className="text-ruah-800" />
               </button>
               <div className="relative">
                 <Link
                   href={accountHref}
                   aria-label={isAuthenticated ? 'Abrir minha conta' : 'Entrar na conta'}
                   className="p-1 hover:bg-ruah-50 rounded-full transition-colors relative group/user"
                   id="btn-account"
                 >
                   <div className="w-8 h-8 rounded-full overflow-hidden relative border border-ruah-100 group-hover/user:border-accent-gold transition-colors">
                      {isAuthenticated && profilePhoto ? (
                        <AppImage context="avatar" src={profilePhoto} alt="Foto de perfil" fill className="object-cover" />
                      ) : (
                        <div className="w-full h-full bg-ruah-50 flex items-center justify-center">
                          <User size={16} className="text-ruah-800" />
                        </div>
                      )}
                   </div>
                   {isAuthenticated ? <span className="absolute top-1 right-1 w-2 h-2 bg-green-500 rounded-full ring-2 ring-white" /> : null}
                 </Link>
                 {isAuthenticated ? (
                   <ProfilePhotoControl profilePhoto={profilePhoto} onSave={setProfilePhotoFile} />
                 ) : null}
               </div>
               <Link href="/register" className="hidden lg:flex items-center gap-2 px-6 py-2.5 bg-ruah-950 text-white rounded-full group hover:bg-accent-gold transition-all ml-2 shadow-fancy border border-transparent">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-gold animate-pulse group-hover:bg-white" />
                  <span className="text-[9px] font-bold uppercase tracking-[0.2em]">MANIFESTO RUAH</span>
               </Link>

               <button 
                 onClick={() => setIsCartOpen(true)}
                 aria-label={`Abrir carrinho${cartItemCount > 0 ? `, ${cartItemCount} itens` : ''}`}
                 className="p-2 hover:bg-ruah-50 rounded-full transition-colors relative" 
                 id="btn-cart"
               >
                 <ShoppingBag size={18} className="text-ruah-800" />
                 {cartItemCount > 0 && (
                   <span className="absolute -top-1 -right-1 w-4 h-4 bg-accent-gold text-white text-[8px] font-bold rounded-full flex items-center justify-center border-2 border-white">
                     {cartItemCount}
                   </span>
                 )}
               </button>
            </div>
          </div>
        </div>
      </div>

      <MobileMenu isOpen={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
    </header>
  );
}




