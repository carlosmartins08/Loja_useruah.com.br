'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { AppImage } from '@/components/shared/AppImage';
import { Footer } from '@/components/navigation/Footer';
import { Header } from '@/components/navigation/Header';
import { BRAND_EDITORIAL_ASSETS } from '@/lib/brand-assets';

const FAQ_ITEMS = [
  {
    question: "O que significa 'Ruah'?",
    answer:
      'Ruah e uma palavra hebraica ligada a sopro, vento e espirito. Na marca, ela funciona como eixo simbolico para uma moda crista com linguagem visual contemplativa e direcao propria.',
  },
  {
    question: 'Onde encontro as informações de cada produto?',
    answer:
      'A página de cada produto reúne as informações disponíveis para aquele item. Quando não houver um prazo específico de produção informado, ele fica sob consulta.',
  },
  {
    question: 'Qual e o papel da UseRuah hoje?',
    answer:
      'Hoje o papel da UseRuah e mais objetivo do que parte do discurso antigo sugeria: reunir pecas publicadas, organizar leitura editorial de colecao e sustentar compra, pagamento e atendimento com rastreabilidade.',
  },
];

function FaqItem({ id, question, answer }: { id: string; question: string; answer: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-b border-ruah-100 last:border-0 overflow-hidden">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={`${id}-answer`}
        onClick={() => setIsOpen((value) => !value)}
        className="w-full py-8 flex justify-between items-center text-left group"
      >
        <span className="text-sm font-black uppercase tracking-widest text-ruah-950 group-hover:text-accent-gold transition-colors">{question}</span>
        <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} className="text-ruah-300 group-hover:text-accent-gold">
          <ChevronDown size={20} />
        </motion.div>
      </button>
      <motion.div
        id={`${id}-answer`}
        aria-hidden={!isOpen}
        initial={false}
        animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className="overflow-hidden"
      >
        <p className="pb-8 text-xs font-medium text-ruah-500 uppercase tracking-widest leading-loose max-w-3xl">{answer}</p>
      </motion.div>
    </div>
  );
}

export default function AboutPage() {
  return (
    <>
      <Header />
      <main className="bg-white page-header-offset">

      <section className="relative min-h-screen flex flex-col justify-center overflow-hidden bg-ruah-950 text-white">
        <div className="absolute inset-0 z-0 overflow-hidden opacity-40">
          <AppImage context="content-banner" src={BRAND_EDITORIAL_ASSETS.aboutHero} alt="Orações em arte com propósito; uma marca que veste intenção." fill className="object-cover grayscale" />
        </div>

        <div className="section-container relative z-10">
          <div className="max-w-4xl">
            <motion.span initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="tech-label text-accent-gold mb-12 block">
              Manifesto UseRuah
            </motion.span>
            <motion.h1 initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="ur-type-display-xl italic leading-[0.85] tracking-tighter uppercase mb-16">
              Catalogo com <br /> <span className="not-italic">linguagem propria.</span>
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="text-lg lg:text-xl font-medium uppercase tracking-[0.2em] leading-relaxed text-white/60 max-w-2xl">
              A UseRuah existe para traduzir fe em forma visual. Hoje isso significa colecao publicada, direcao editorial e informacoes próprias para cada produto.
            </motion.p>
          </div>
        </div>

        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 animate-bounce opacity-40">
          <div className="w-px h-12 bg-white" />
        </div>
      </section>

      <section className="py-48 overflow-hidden">
        <div className="section-container">
          <div className="layout-grid-media gap-20 lg:gap-24 mb-48">
            <div className="lg:col-span-5 flex flex-col gap-12 self-center">
              <h2 className="text-5xl font-serif uppercase italic leading-none tracking-tighter font-black text-ruah-950">
                O SOPRO <br /> DA MARCA.
              </h2>
              <div className="flex flex-col gap-8 text-ruah-500 font-medium uppercase text-[10px] tracking-widest leading-loose">
                <p>Ruah, em hebraico, carrega a ideia de sopro, vento e espirito. A marca usa esse eixo como linguagem, nao como desculpa para inflar promessa operacional.</p>
                <p>O objetivo pratico e construir uma presenca visual coerente: pecas que ja existem no catalogo, leitura clara de colecao e uma estetica que nao dependa de cliche religioso.</p>
              </div>
            </div>
            <div className="lg:col-span-7 relative aspect-square rounded-[4rem] overflow-hidden shadow-fancy">
              <AppImage context="content-banner" src={BRAND_EDITORIAL_ASSETS.aboutArt} alt="Arte editorial: sopro que vira traço e criação com origem." fill className="object-cover" />
            </div>
          </div>

          <div className="layout-grid-media gap-20 lg:gap-24 items-center">
            <div className="lg:col-span-7 relative aspect-square rounded-[4rem] overflow-hidden shadow-fancy order-2 lg:order-1">
              <AppImage context="content-banner" src={BRAND_EDITORIAL_ASSETS.aboutCommunity} alt="Comunidade Ruah: fé em movimento." fill className="object-cover" />
            </div>
            <div className="lg:col-span-5 flex flex-col gap-12 order-1 lg:order-2 self-center">
              <h2 className="text-5xl font-serif uppercase italic leading-none tracking-tighter font-black text-ruah-950">
                VISTA-SE DE <br /> CONTEXTO.
              </h2>
              <div className="flex flex-col gap-8 text-ruah-500 font-medium uppercase text-[10px] tracking-widest leading-loose">
                <p>A UseRuah nao opera hoje como plataforma aberta para igreja, artista e customizacao em escala. O que existe publicamente e uma loja com catalogo publicado, fluxo de compra e canais de atendimento pela conta.</p>
                <p>Isso nao diminui a marca. Pelo contrario: obriga cada pagina a dizer a verdade sobre o estagio atual do produto.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-ruah-50 py-32 border-y border-ruah-100">
        <div className="section-container text-center">
          <span className="tech-label text-accent-gold mb-8 block">Base operacional</span>
          <h2 className="text-4xl font-serif mb-8 max-w-3xl mx-auto italic font-black text-ruah-950">
            O que a loja apresenta hoje
          </h2>
          <p className="text-sm text-ruah-500 leading-relaxed max-w-2xl mx-auto">
            Um catálogo público com direção editorial, informações específicas por produto e caminhos de atendimento pela conta.
            Consulte os detalhes do item e o fluxo correspondente antes de seguir.
          </p>
        </div>
      </section>

      <section className="py-48 bg-white" id="faq">
        <div className="section-container">
          <div className="layout-grid-product gap-12 lg:gap-16">
            <div className="lg:col-span-4 self-start">
              <span className="tech-label text-accent-gold mb-8 block">Duvidas Frequentes</span>
              <h2 className="text-5xl font-serif uppercase italic leading-none tracking-tighter font-black text-ruah-950 mb-8">
                TRANSPARENCIA <br /> ANTES DO MITO.
              </h2>
              <p className="text-[10px] font-bold uppercase tracking-widest leading-loose text-ruah-400 max-w-xs">
                Entenda o que a marca significa, o que a operacao sustenta hoje e o que ainda nao deve ser vendido como capacidade pronta.
              </p>
            </div>
            <div className="lg:col-span-8 border-t border-ruah-100">
              {FAQ_ITEMS.map((item, index) => (
                <FaqItem key={index} id={`about-faq-${index}`} {...item} />
              ))}
            </div>
          </div>
        </div>
      </section>

      </main>
      <Footer />
    </>
  );
}
