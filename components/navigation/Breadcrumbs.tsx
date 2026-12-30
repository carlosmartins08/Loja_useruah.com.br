'use client';

import React from 'react';
import Link from 'next/link';
import { Home } from 'lucide-react';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  homeHref?: string;
  className?: string;
}

export function Breadcrumbs({ items, homeHref = '/', className = '' }: BreadcrumbsProps) {
  const HomeLink = homeHref.startsWith('#') ? 'a' : Link;
  return (
    <nav 
      aria-label="Breadcrumb" 
      className={`flex items-center gap-3 overflow-x-auto no-scrollbar py-2 pr-4 ${className}`}
      id="breadcrumb-nav"
    >
      <HomeLink
        href={homeHref}
        aria-label="Home"
        className="flex items-center gap-2 text-ruah-400 hover:text-ruah-950 transition-colors shrink-0"
        id="breadcrumb-home"
      >
        <Home size={12} />
        <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:block">Home</span>
      </HomeLink>

      {items.map((item, index) => (
        <React.Fragment key={index}>
          <span className="text-ruah-200 shrink-0 text-xs">/</span>
          {index === items.length - 1 ? (
            <span 
              className="text-[10px] font-bold uppercase tracking-widest text-ruah-950 whitespace-nowrap truncate max-w-[150px] md:max-w-none"
              id={`breadcrumb-item-active-${index}`}
            >
              {item.label}
            </span>
          ) : item.href ? (
            <Link 
              href={item.href}
              prefetch={item.href.startsWith('#') ? false : undefined}
              className="text-[10px] font-bold uppercase tracking-widest text-ruah-400 hover:text-ruah-950 transition-colors whitespace-nowrap"
              id={`breadcrumb-item-${index}`}
            >
              {item.label}
            </Link>
          ) : (
            <span
              className="text-[10px] font-bold uppercase tracking-widest text-ruah-400 whitespace-nowrap"
              id={`breadcrumb-item-${index}`}
            >
              {item.label}
            </span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

