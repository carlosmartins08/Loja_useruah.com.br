'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Info, LoaderCircle, Menu, Search, ShoppingBag, X } from 'lucide-react';
import { AppImage } from '@/components/shared/AppImage';
import { ActionButton, TextField } from '@/components/shared/FormControls';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { ProductDetails } from '@/components/commerce/KCart';
import { Card, CartSummary, QuantityControls, VariantControls } from '@/components/commerce/DesignCommerce';
import type { ExperimentalGrid } from '@/lib/storefront-view-models';

const sections = [
  ['identidade', 'Identidade visual', 'AppImage · Marca e direção de arte'],
  ['logos', 'Logotipos', 'public/brand/SVG · Assinaturas da marca'],
  ['cores', 'Paleta cromática', 'app/globals.css · Fundos, texto e acento'],
  ['tipografia', 'Tipografia', 'app/typography-vars.css · Instrument Serif e Inter'],
  ['grid', 'Grid e espaçamento', 'app/globals.css · Contêiner e margens'],
  ['icones', 'Iconografia', 'Lucide · Navegação e carrinho'],
  ['botoes', 'Botões e links', 'ActionButton · CheckoutStepOneSection'],
  ['formularios', 'Formulários', 'TextField · CheckoutStepOneSection'],
  ['navegacao', 'Navegação', 'Breadcrumbs · Navegação interna e diálogo de índice'],
  ['produto', 'Produto', 'Card e VariantControls · ProductCard e ProductInteractive'],
  ['carrinho', 'Carrinho', 'QuantityControls e CartSummary · KCart'],
  ['estados', 'Mensagens e estados', 'Amostras de linguagem · Sem emissão de sessão'],
  ['movimento', 'Movimento', 'app/globals.css · Durações e redução de movimento'],
  ['acessibilidade', 'Acessibilidade', 'Foco, contraste, teclado e anúncios'],
  ['prova', 'Prova visual', 'Composição integrada · Dados fictícios e relógio fixo'],
] as const;

const grid: ExperimentalGrid = {
  catalogItemId: 'demo-sol', nowMs: 1000,
  variants: ['Areia', 'Preta'].flatMap((color, i) => ['P', 'M', 'G', 'GG'].map(size => ({
    color, size, colorId: 'cor-' + i, sizeId: size, variantId: 'sol-' + i + '-' + size,
    sku: 'SOL-' + (i ? 'PT' : 'AR') + '-' + size, inStock: size !== 'G',
    image: '/qa/fixture-' + (i ? 'black' : 'sand') + '.svg',
    expiresAtMs: size === 'GG' ? 900 : 2000, unitPriceCents: 8900,
  }))),
};

function Brand({ light = false }) {
  return <AppImage context="icon" src={'/brand/SVG/logo-wordmark-' + (light ? 'light' : 'dark') + '.svg'}
    width={110} height={32} alt="UseRuah" unoptimized />;
}

function Cover({ proof }: { proof: boolean }) {
  return <div className="ds-cover">
    <div>
      <h1>{proof ? <>Luz sobre<br /><em>as águas.</em></> : <>Fé que<br /><em>se veste.</em></>}</h1>
      <p>{proof ? 'Uma estampa de sol e ondas, em duas cores. Explore as combinações e confira o resumo simulado.' :
        'A expressão visual da UseRuah, da assinatura da marca aos detalhes de cada peça.'}</p>
      <a className="ds-action" href={proof ? '#peca' : '#prova'}>{proof ? 'Explorar a peça' : 'Ver prova visual'} <ArrowRight size={18} /></a>
    </div>
    <figure>
      <div className="ds-print">
        <svg viewBox="0 0 400 500" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <circle cx="200" cy="202" r="116" fill="var(--color-accent-gold)" />
          {Array.from({ length: 34 }, (_, i) => <path key={i} transform={'translate(0 ' + i * 9 + ')'}
            d="M-20 236 Q90 169 201 229 T425 214" fill="none" stroke="currentColor" />)}
        </svg>
        <AppImage context="hero" src={proof ? '/qa/fixture-sand.svg' : '/qa/fixture-black.svg'}
          alt="Camiseta ilustrada com sol e ondas" width={600} height={600} unoptimized />
      </div>
      <figcaption>Sol e ondas · Ilustração local</figcaption>
    </figure>
  </div>;
}

function Merchandise({ cartOnly = false }: { cartOnly?: boolean }) {
  const [color, setColor] = useState('Areia');
  const [sizeId, setSizeId] = useState('M');
  const [quantity, setQuantity] = useState(1);
  const [locked, setLocked] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (location.hash === '#peca') document.getElementById('peca')?.scrollIntoView();
  }, []);
  const row = grid.variants.find(v => v.color === color && v.sizeId === sizeId)!;
  const valid = row.inStock && row.expiresAtMs > grid.nowMs;
  const subtotal = quantity * row.unitPriceCents;
  const details = <>
    <ProductDetails identities={[{ ...row, name: 'Sol e ondas' }]}
      line={{ sku: row.sku, variantId: row.variantId, quantity }} unitCents={row.unitPriceCents} />
    <p className="ds-note">Disponível</p>
  </>;
  const summary = <>
    <QuantityControls sku={row.sku} quantity={quantity} onChange={setQuantity} readOnly={locked} />
    <CartSummary subtotalCents={subtotal} shippingCents={1500} totalCents={subtotal + 1500} days={5} />
  </>;
  return <div className="ds-pair" id="peca">
    {!cartOnly && <Card name="Sol e ondas" image={row.image} category="Camiseta" />}
    <div className="ds-stack">
      {cartOnly ? <label><input type="checkbox" checked={locked} onChange={e => setLocked(e.target.checked)} /> Somente leitura</label> :
        <VariantControls grid={grid} color={color} sizeId={sizeId} onColorChange={setColor} onSizeChange={setSizeId} />}
      {cartOnly && valid && details}
      {valid && summary}
      <ActionButton className="ds-action" disabled={!valid} onClick={() => drawer.current?.showModal()}>
        Ver carrinho <ShoppingBag size={18} />
      </ActionButton>
      <p className="ds-note">Simulação local · Compra pausada</p>
      <dialog className="ds-drawer" aria-label="Carrinho simulado" ref={drawer}>
        <div className="ds-stack">
          <button aria-label="Fechar carrinho" onClick={() => drawer.current?.close()}><X /></button>
          <h2>Carrinho</h2>
          {valid && details}
          {valid && summary}
          <ActionButton className="ds-action" disabled>Compra pausada</ActionButton>
        </div>
      </dialog>
    </div>
  </div>;
}

const messages = [
  ['Vazio', 'Seu carrinho está vazio.'],
  ['Carregando', 'Consultando disponibilidade…'],
  ['Sucesso', 'Seleção atualizada.'],
  ['Erro', 'Não foi possível conferir a oferta. Tente novamente.'],
  ['Indisponível', 'Neste exemplo, o tamanho P só foi cadastrado na cor Areia.'],
  ['Expirado', 'A oferta expirou. Confira as condições atuais.'],
  ['Alteração', 'O valor mudou. Revise o resumo antes de confirmar.'],
  ['Identificação', 'Você está no ambiente experimental.'],
  ['Recuperação', 'A sessão terminou. Identifique-se novamente para continuar.'],
];

function Samples({ id, technical, setTechnical }: { id: string; technical: boolean; setTechnical: (value: boolean) => void }) {
  const [selected, setSelected] = useState(false);
  const [available, setAvailable] = useState(false);
  const [query, setQuery] = useState('');
  const [state, setState] = useState(0);
  const [sampleColor, setSampleColor] = useState('Preta');
  const [sampleSize, setSampleSize] = useState('M');
  const menu = useRef<HTMLDialogElement>(null);
  switch (id) {
    case 'identidade': return <Cover proof={false} />;
    case 'prova': return <><Cover proof /><Merchandise /></>;
    case 'logos': return <div className="ds-pair"><div className="ds-block"><Brand /></div><div className="ds-block ds-dark"><Brand light /></div></div>;
    case 'cores': return <div className="ds-pair">{[
      ['Branco', '#FFFFFF', 'white'], ['Névoa', '#FAFAFA', 'ruah-50'],
      ['Carvão', '#1A1A1A', 'ruah-950'], ['Ouro', '#C5A059', 'accent-gold'],
    ].map(([name, hex, key]) => <div key={key} className={'ds-block ' + (key === 'ruah-950' ? 'ds-dark' : '')}
      style={{ backgroundColor: 'var(--color-' + key + ')' }}>{name} · {hex}</div>)}</div>;
    case 'tipografia': return <>
      <ActionButton className="ds-action" aria-pressed={technical} onClick={() => setTechnical(!technical)}>Ficha técnica</ActionButton>
      {technical ? <div className="ds-block"><code>JetBrains Mono 500 · SOL-AR-M · 0123456789</code></div> :
        <><h2>Instrument Serif <em>em itálico</em></h2><p>Inter 400 · Corpo, ações e navegação. <strong>Inter 700 · Ênfase.</strong></p></>}
    </>;
    case 'grid': return <><figure>
      <AppImage context="content-banner" className="ds-landscape" width={600} height={600} unoptimized
        alt="Camiseta areia em composição horizontal" src="/qa/fixture-sand.svg" />
      <figcaption>Paisagem 16:9 · Arte de composição</figcaption>
    </figure><div className="ds-grid">{Array.from({length: 12}, (_, i) => <span key={i}>{i + 1}</span>)}</div>
      <p>12 colunas · Margens de 16, 24 e 32 px · Limite de 1.280 px.</p>
      <div className="ds-pair"><div className="ds-block">Superfície plana</div><div className="ds-block shadow-subtle">Elevação suave</div></div></>;
    case 'icones': return <div className="ds-row">{[Menu, Search, ShoppingBag, Check, Info, ArrowRight, X].map((Icon, i) =>
      <span key={i}><Icon size={24} strokeWidth={1.5} aria-hidden />{['Menu','Busca','Carrinho','Sucesso','Ajuda','Avançar','Fechar'][i]}</span>)}</div>;
    case 'botoes': return <div className="ds-row">
      <ActionButton className="ds-action" aria-pressed={selected} onClick={() => setSelected(!selected)}>{selected ? 'Selecionado' : 'Selecionar'}</ActionButton>
      <ActionButton className="ds-action" disabled>Indisponível</ActionButton>
      <ActionButton className="ds-action" aria-busy disabled><LoaderCircle className="ds-spin" /> Salvando</ActionButton>
      <a href="#formularios">Ver campos →</a></div>;
    case 'formularios': return <>
      <TextField className="ds-input" label="Buscar tamanho" type="search" value={query} onChange={e => setQuery(e.target.value)} />
      <p role="status">{['P','M','G','GG'].filter(v => v.includes(query.toUpperCase()) && (!available || ['P','M'].includes(v))).join(' · ') || 'Nenhum tamanho encontrado.'}</p>
      <label><input type="checkbox" checked={available} onChange={e => setAvailable(e.target.checked)} /> Mostrar apenas disponíveis</label>
      <fieldset className="ds-row"><legend>Cor</legend>{['Preta','Areia'].map(s => <label key={s}><input type="radio" name="color" /> {s}</label>)}</fieldset>
      <TextField className="ds-input" label="CEP" aria-invalid aria-describedby="cep-error" defaultValue="000" />
      <p id="cep-error">Informe os oito dígitos do CEP.</p>
      <TextField className="ds-input" label="País" readOnly value="Brasil" /></>;
    case 'navegacao': return <><Breadcrumbs homeHref="#identidade" items={[{label:'Navegação'}]} />
      <ActionButton className="ds-action" onClick={() => menu.current?.showModal()}>Abrir menu</ActionButton>
      <dialog aria-label="Menu de exemplo" ref={menu}><div className="ds-stack">
        <button onClick={() => menu.current?.close()}>Fechar</button><a href="#produto">Produto</a><a href="#carrinho">Carrinho</a>
      </div></dialog><p>Use Esc para fechar e retornar ao controle de origem.</p>
      <p>Header, Footer e BottomNav continuam nas telas da loja. O índice local apresenta somente destinos desta biblioteca.</p></>;
    case 'produto': case 'carrinho': return <Merchandise cartOnly={id === 'carrinho'} />;
    case 'estados': return <><label>Estado <select className="ds-input" value={state} onChange={e => setState(Number(e.target.value))}>
      {messages.map(([label], i) => <option key={label} value={i}>{label}</option>)}</select></label>
      {messages[state][0] === 'Indisponível' ? <>
        <p>{messages[state][1]}</p>
        <VariantControls grid={{ ...grid, variants: grid.variants.filter(row =>
          row.sizeId === 'M' || (row.sizeId === 'P' && row.color === 'Areia')) }}
          color={sampleColor} sizeId={sampleSize} onSizeChange={setSampleSize}
          onColorChange={color => { setSampleColor(color); setSampleSize('M'); }} />
      </> : <div className="ds-block" role="status">{messages[state][1]}</div>}</>;
    case 'movimento': return <><button className="ds-action" aria-pressed={selected} onClick={() => setSelected(!selected)}>Alternar posição</button>
      {['fast','base','overlay','slow','glacial'].map((speed,i) => <div key={speed} className="ds-track"><span
        style={{transitionDuration:'var(--motion-' + speed + ')', marginLeft: selected ? 'calc(100% - 6rem)' : 0}}>{[160,240,320,400,700][i]} ms</span></div>)}</>;
    default: return <><p>Use Tab para mover o foco e Enter para ativar. A seleção inclui texto e símbolo. O ouro sobre branco fica reservado a ornamentos.</p>
      <button className="ds-action" aria-pressed={selected} onClick={() => setSelected(!selected)}>{selected && <Check />} {selected ? 'Selecionado' : 'Selecionar'}</button>
      <span className="ds-help"><button aria-describedby="tip"><Info aria-hidden /> Contraste</button>
        <span id="tip" role="tooltip">Carvão sobre branco supera 17:1.</span></span>
      <details><summary>Como testar com menos movimento?</summary>Ative a redução de movimento no dispositivo e repita o exemplo de movimento.</details></>;
  }
}

export function Gallery({ status }: { status: string }) {
  const [index, setIndex] = useState(0);
  const [technical, setTechnical] = useState(false);
  const [id, title, source] = sections[index];
  const drawer = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    function navigate() {
      if (location.hash === '#peca') {
        setIndex(sections.findIndex(([key]) => key === 'prova'));
        setTechnical(false);
        document.getElementById('peca')?.scrollIntoView();
        return;
      }
      const next = sections.findIndex(([key]) => '#' + key === location.hash);
      drawer.current?.close();
      setTechnical(false);
      setIndex(Math.max(0, next));
      window.scrollTo(0, 0);
      if (location.hash) content.current?.focus({preventScroll: true});
    }
    navigate();
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  const links = <nav aria-label="Seções">{sections.map(([key, label], i) =>
    <a key={key} href={'#' + key} aria-current={i === index ? 'page' : undefined} onClick={() => drawer.current?.close()}>
      <span>{String(i + 1).padStart(2, '0')}</span>{label}
    </a>)}</nav>;
  return <div className={technical ? 'ds-technical' : ''}>
    <header className="ds-bar">
      <a href="#identidade"><Brand /></a><span>Design System</span><small>{status}</small>
      <button aria-label="Abrir índice" onClick={() => drawer.current?.showModal()}><Menu /></button>
    </header>
    <div className="ds-body">
      <aside>{links}</aside>
      <dialog ref={drawer} aria-label="Índice" className="ds-drawer">
        <button aria-label="Fechar índice" onClick={() => drawer.current?.close()}><X /></button>{links}
      </dialog>
      <main tabIndex={-1} ref={content} aria-label={title}>
        <div className="ds-kicker">{String(index + 1).padStart(2, '0')} / 15 <span /> {title}</div>
        {id !== 'identidade' && id !== 'prova' && <h1>{title}</h1>}
        <Samples key={id} id={id} technical={technical} setTechnical={setTechnical} />
        <footer><p>{source}</p>
          <a href={'#' + sections[(index + 14) % 15][0]} aria-label="Anterior"><ArrowLeft /></a>
          <a href={'#' + sections[(index + 1) % 15][0]} aria-label="Próxima"><ArrowRight /></a>
        </footer>
      </main>
    </div>
  </div>;
}
