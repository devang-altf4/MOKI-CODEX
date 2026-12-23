import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, BrainCircuit, BriefcaseBusiness, Building2, CalendarDays, Check, CheckCircle2, ChevronRight, Factory, Layers3, Mail, MapPin, Menu, MessageSquare, Search, ShieldCheck, Sparkles, UsersRound, Workflow, Wrench, X, ChartNoAxesCombined, PanelTop, Megaphone, Rocket } from 'lucide-react';
import gsap from 'gsap';
import { CALENDLY_URL, challenges, EMAIL, faqs, framework, industries, INSTAGRAM_URL, LINKEDIN_URL, PHONE_DISPLAY, PHONE_TEL, services } from './content';
import Logo from './components/Logo';
import ContactPage from './components/ContactPage';
import { ThemeToggle } from './components/Theme';
import { useMokiArtwork } from './components/useMokiArtwork';
import { Accordion, ArrowLink, Button, Eyebrow, Reveal } from './components/Primitives';
import Framework from './components/Framework';
import { AssistantProvider, AssistantWidget, ConversationSection } from './components/Assistant';
import SolutionExplorer from './components/SolutionExplorer';
import TypeStudy from './components/TypeStudy';
import { KineticStatement, MotionPage, useHeroScroll } from './components/ScrollMotion';
import { CinematicIntro, MotionBlock, type PageScene } from './components/CinematicPages';

const serviceIcons = [BrainCircuit, Workflow, MessageSquare, ChartNoAxesCombined, UsersRound, Megaphone, Layers3, PanelTop, Search];
const industryIcons = [Building2, BriefcaseBusiness, Factory, Megaphone, Wrench, Rocket];
const links = [['/solutions', 'Solutions'], ['/how-it-works', 'Our method'], ['/industries', 'Industries'], ['/about', 'About']] as const;

const ROUTE_SEO: Record<string, { title: string; description: string; robots?: string }> = {
  '/': {
    title: 'MOKI Systems — AI, Automation & Connected Business',
    description: 'MOKI Systems builds practical AI, workflow automation, custom websites, and connected business systems. Based in Brickell, Miami and working worldwide.',
  },
  '/solutions': {
    title: 'AI, Automation & Digital Solutions | MOKI Systems',
    description: 'Explore nine practical AI consulting, workflow automation, AI agent, data BI, CRM, web development, and SEO solutions built by MOKI Systems in Brickell, Miami.',
  },
  '/how-it-works': {
    title: 'The MOKI Method — Map, Optimize, Kit, Integrate | MOKI Systems',
    description: 'Discover how MOKI Systems turns scattered workflows into one connected business system through Map, Optimize, Kit, and Integrate.',
  },
  '/industries': {
    title: 'Industry AI & Automation Solutions | MOKI Systems',
    description: 'Tailored AI, automation, and analytics systems for commercial real estate, professional services, manufacturing, agencies, home services, and growing businesses.',
  },
  '/about': {
    title: 'About MOKI Systems — Brickell, Miami AI & Automation Partner',
    description: 'MOKI Systems is a Brickell, Miami technology partner bringing practical AI, automation, data, and digital systems to growing businesses worldwide.',
  },
  '/contact': {
    title: 'Contact MOKI Systems — Book a Free Discovery Call',
    description: 'Connect with MOKI Systems in Brickell, Miami. Book a free discovery call or send an enquiry about AI, automation, or web development.',
  },
  '/privacy': {
    title: 'Privacy Information | MOKI Systems',
    description: 'How MOKI Systems LLC handles contact enquiries, Calendly bookings, and MOKI AI chat conversations.',
  },
  '/type-study': {
    title: 'Typography Directions | MOKI Systems',
    description: 'Internal typography reference for MOKI Systems.',
    robots: 'noindex,nofollow',
  },
};

function setMetaTag(attr: 'name' | 'property', key: string, value: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

function RouteEffects() {
  const { pathname, hash, search } = useLocation();
  useEffect(() => {
    const cleanPath = pathname !== '/' && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
    const seo = ROUTE_SEO[cleanPath];
    const type = new URLSearchParams(search).get('type');
    if (type && ['a', 'b', 'c'].includes(type)) document.documentElement.dataset.type = type;

    const title = seo ? seo.title : 'Page Not Found | MOKI Systems';
    const description = seo ? seo.description : ROUTE_SEO['/'].description;
    const robots = seo ? (seo.robots || 'index,follow,max-image-preview:large,max-snippet:-1') : 'noindex,nofollow';
    const canonicalUrl = `https://www.mokisystems.us${cleanPath === '/' ? '/' : cleanPath}`;

    document.title = title;
    setMetaTag('name', 'description', description);
    setMetaTag('name', 'robots', robots);
    setMetaTag('property', 'og:title', title);
    setMetaTag('property', 'og:description', description);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('name', 'twitter:title', title);
    setMetaTag('name', 'twitter:description', description);

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (hash) {
      const timer = setTimeout(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth' }), 100);
      return () => clearTimeout(timer);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash, search]);
  return null;
}

function Navigation() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { setOpen(false); }, [location.pathname, location.hash]);
  useEffect(() => { if (!open) return; const previous = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = previous; }; }, [open]);
  useEffect(() => { const update = () => setScrolled(window.scrollY > 20); update(); window.addEventListener('scroll', update, { passive: true }); return () => window.removeEventListener('scroll', update); }, []);
  useEffect(() => { if (!open) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); menuButton.current?.focus(); } }; document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key); }, [open]);
  return <header className={`site-header ${scrolled ? 'header-scrolled' : ''} ${open ? 'menu-open' : ''}`}>
    <div className="nav-inner container">
      <a href="/" aria-label="MOKI Systems home" className="home-link"><Logo /></a>
      <nav className="desktop-nav" aria-label="Main navigation">{links.map(([to, name]) => <NavLink to={to} key={to}>{name}</NavLink>)}</nav>
      <div className="nav-actions"><ThemeToggle /><a className="button button-primary nav-cta" href={CALENDLY_URL}>Request a demo</a><button ref={menuButton} className="menu-toggle" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button></div>
    </div>
    <nav className="mobile-nav" id="mobile-nav" hidden={!open} aria-label="Mobile navigation">{links.map(([to, name], i) => <NavLink to={to} key={to}><span className="mono">0{i + 1}</span>{name}</NavLink>)}<Link to="/contact" className="mobile-contact"><span className="mono">05</span>Start a conversation</Link><a className="demo-menu-button" href={CALENDLY_URL} onClick={() => setOpen(false)}>Request a demo</a><p>Smarter Systems. Simpler Business.</p></nav>
  </header>;
}

function CinematicFilm() {
  const { film, poster } = useMokiArtwork({ responsive: true });
  const video = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const el = video.current; if (!el) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true;
    const update = () => { if (visible && !query.matches && document.visibilityState === 'visible') void el.play().catch(() => {}); else el.pause(); };
    const observer = new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); }); observer.observe(el);
    query.addEventListener('change', update); document.addEventListener('visibilitychange', update); update();
    return () => { observer.disconnect(); query.removeEventListener('change', update); document.removeEventListener('visibilitychange', update); el.pause(); };
  }, [film]);
  return <div className={`cinematic-scene ${loaded ? 'film-loaded' : ''}`}><img src={poster} alt="A sculptural blue Moki mark surrounded by connected business tools" fetchPriority="high" /><video ref={video} src={film} poster={poster} muted playsInline loop preload="metadata" onLoadStart={() => setLoaded(false)} onLoadedData={() => setLoaded(true)} onError={() => setLoaded(false)} aria-hidden="true" /></div>;
}

function Hero() {
  const hero = useRef<HTMLElement>(null);
  useHeroScroll(hero);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const context = gsap.context(() => {
      gsap.fromTo('.hero-title > span', { y: 24, opacity: .78 }, { y: 0, opacity: 1, stagger: .08, duration: .7, ease: 'power3.out' });
      gsap.fromTo('.hero-after', { y: 10, opacity: .85 }, { y: 0, opacity: 1, duration: .55, stagger: .04, delay: .08, ease: 'power2.out' });
    }, hero);
    return () => context.revert();
  }, []);
  return <section className="hero-scroll-track" ref={hero}><div className="hero hero-pin">
    <div className="hero-grid" aria-hidden="true" />
    <div className="hero-halo" aria-hidden="true" />
    <div className="container hero-layout">
      <div className="hero-copy">
        <h1 className="hero-title"><span>Less busywork.</span><span>More <em>business.</em></span></h1>
        <p className="hero-description hero-after"><span className="hero-description-full">We put AI to work, automate the repetitive,<br className="desktop-break" /> and connect your tools. So your business<br className="desktop-break" /> moves forward, together.</span><span className="hero-description-compact">We put AI to work and connect your tools, so your business moves forward.</span></p>
        <div className="hero-actions hero-after"><Button to={CALENDLY_URL}>Book a free discovery call</Button></div>
      </div>
      <div className="hero-art">
        <CinematicFilm />
      </div>
    </div>
    <div className="hero-next container"><h2>One connected<br /><em>business.</em></h2><p>From scattered tasks to a system that moves with you.</p></div>
  </div></section>;
}

function IndustryOverview() {
  return <section className="industry-overview section-space"><div className="container"><Reveal className="section-heading"><div><Eyebrow>Your world is our starting point</Eyebrow><h2>Different businesses.<br />Same <span className="serif-word">possibility.</span></h2></div><div className="section-heading-aside"><p>Your industry has its own rhythm.<br />Your systems should move with it.</p><ArrowLink to="/industries">Find your industry</ArrowLink></div></Reveal><div className="industry-index">{industries.map((industry, i) => { const Icon = industryIcons[i]; return <Reveal key={industry.name} delay={(i % 3) * 75}><Link to={`/industries#industry-${i}`} className="industry-index-item"><span className="mono">0{i + 1}</span><Icon size={28} strokeWidth={1.25} /><h3>{industry.name}</h3></Link></Reveal>; })}</div><div className="industry-note"><span>BUILT AROUND HOW YOU WORK.</span><span>Never a one-size-fits-all approach.</span></div></div></section>;
}

function FaqSection() {
  return <section className="faq-section section-space"><div className="container faq-layout"><Reveal><Eyebrow>A LITTLE CLARITY</Eyebrow><h2>Good questions.<br /><span className="text-muted">Straight answers.</span></h2><p className="faq-intro">Curious is a good place to start.</p><ArrowLink to="/contact">Let’s talk it through</ArrowLink></Reveal><Reveal delay={100}><Accordion items={faqs} /></Reveal></div></section>;
}

function ClosingCta() {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current; if (!el) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const update = () => { if (visible && !query.matches && document.visibilityState === 'visible') void el.play().catch(() => {}); else el.pause(); };
    const observer = new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); }); observer.observe(el);
    query.addEventListener('change', update); document.addEventListener('visibilitychange', update);
    return () => { observer.disconnect(); query.removeEventListener('change', update); document.removeEventListener('visibilitychange', update); el.pause(); };
  }, []);
  return <section className="closing-cta"><div className="cta-grid" aria-hidden="true" /><video ref={video} className="cta-video" src="/videos/moki-loop.mp4" poster="/images/moki-core.webp" muted loop playsInline preload="none" aria-hidden="true" /><div className="container closing-layout"><Reveal><Eyebrow light>YOUR NEXT CHAPTER</Eyebrow><h2>Less holding it together.<br />More moving <span className="serif-word">forward.</span></h2><p>Let’s find what a smarter system could do for your business.</p><Button to={CALENDLY_URL} variant="light">Book a free discovery call</Button><span className="cta-note">A real conversation. A practical first step.</span></Reveal></div></section>;
}

function Footer() {
  return <footer className="site-footer"><div className="container"><div className="footer-main"><div className="footer-brand"><a href="/" aria-label="MOKI Systems home"><Logo /></a><p>Smarter Systems.<br />Simpler Business.</p></div><div className="footer-links"><p className="mono">EXPLORE</p>{links.map(([to, name]) => <Link to={to} key={to}>{name}</Link>)}</div><div className="footer-contact"><p className="mono">A GOOD PLACE TO START</p><a href={`mailto:${EMAIL}`}>{EMAIL}</a><a className="footer-phone" href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a><span>Brickell, Miami, USA<br />Connected worldwide.</span><Link to="/contact" className="button button-primary footer-call">Let’s make work flow</Link><a className="demo-footer-button" href={CALENDLY_URL}>Request a demo</a><div className="footer-social"><a href={LINKEDIN_URL} target="_blank" rel="me noopener noreferrer">LinkedIn</a><a href={INSTAGRAM_URL} target="_blank" rel="me noopener noreferrer">Instagram</a></div></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} MOKI Systems LLC</span><span>BUSINESS FIRST. TECHNOLOGY WITH PURPOSE.</span><Link to="/privacy">Privacy</Link><button aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}><ArrowUp size={15} /></button></div></div></footer>;
}

function Home() {
  return <MotionPage><Hero /><Framework /><KineticStatement /><SolutionExplorer /><ConversationSection /><IndustryOverview /><FaqSection /><ClosingCta /></MotionPage>;
}

function PageIntro({ scene, eyebrow, title, accent, description }: { scene?: PageScene; eyebrow: string; title: string; accent: string; description: string }) {
  if (scene) return <CinematicIntro scene={scene} eyebrow={eyebrow} title={title} accent={accent} description={description} />;
  return <section className="page-intro"><div className="container"><Eyebrow>{eyebrow}</Eyebrow><h1>{title}<br /><span className="text-blue">{accent}</span></h1><div className="page-intro-bottom"><p>{description}</p><span className="page-symbol" aria-hidden="true">✳</span></div></div></section>;
}

function SolutionsPage() {
  const [filter, setFilter] = useState('All solutions');
  const [searchParams] = useSearchParams();
  useEffect(() => { if (searchParams.has('all')) setFilter('All solutions'); }, [searchParams]);
  return <><PageIntro scene="solutions" eyebrow="PRACTICAL TECHNOLOGY. PURPOSEFUL RESULTS." title="The right solution." accent="For your kind of business." description="Nine ways to make your business work better. We help you choose where to start, then build the connections that make it count." />
    <section id="solutions-content" className="service-directory section-space"><div className="container"><div className="service-filter" role="group" aria-label="Filter solutions">{['All solutions', 'Intelligence', 'Automation', 'Growth'].map(f => <button key={f} aria-pressed={filter === f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f}{f === 'All solutions' && <span>09</span>}</button>)}</div><div className="service-list">{services.filter(s => filter === 'All solutions' || s.group === filter).map(service => { const i = services.findIndex(s => s.id === service.id); const Icon = serviceIcons[i]; return <MotionBlock key={service.id}><article className="service-row" id={service.id}><div className="service-index mono">{String(i + 1).padStart(2, '0')}</div><div className="service-name"><div className="service-icon"><Icon size={25} strokeWidth={1.4} /></div><span className="mono">{service.group.toUpperCase()}</span><h2>{service.name}</h2><p>{service.short}</p></div><div className="service-details"><p>{service.description}</p><ul>{service.examples.map(e => <li key={e}><Check size={13} />{e}</li>)}</ul><ArrowLink to={`/contact?service=${service.id}`}>Let’s explore this</ArrowLink></div></article></MotionBlock>; })}</div><div className="custom-note"><Sparkles size={24} /><div><h3>Not sure where to start?</h3><p>That’s what the discovery call is for. Tell us what’s slowing you down.</p></div><Button to="/contact" variant="outline">Find your starting point</Button></div></div></section><ClosingCta /></>;
}

function MethodPage() {
  return <><PageIntro scene="method" eyebrow="BUSINESS FIRST. ALWAYS." title="A thoughtful method." accent="A connected business." description="We don’t start with a piece of software. We start with you. Map, Optimize, Kit, Integrate — the four steps behind every Moki solution." /><div id="method-content"><Framework /></div><section className="method-promises section-space"><div className="container"><Eyebrow>THROUGH EVERY STEP</Eyebrow><div className="promise-grid">{[{ Icon: MessageSquare, title: 'Plain language.', body: 'Clear conversations about what your business needs and what the technology will do.' }, { Icon: Layers3, title: 'A practical fit.', body: 'Tools and workflows chosen around your existing systems, team, and goals.' }, { Icon: ShieldCheck, title: 'A long-term partner.', body: 'Implementation is a beginning. We can keep supporting and improving your systems.' }].map(({ Icon, title, body }) => <MotionBlock key={title}><Icon size={25} strokeWidth={1.3} /><h2>{title}</h2><p>{body}</p></MotionBlock>)}</div></div></section><ClosingCta /></>;
}

function IndustriesPage() {
  return <><PageIntro scene="industries" eyebrow="YOUR WORLD. UNDERSTOOD." title="Your business is specific." accent="Your technology should be, too." description="Different industries have different pressure points. We take time to understand yours, then build systems around the work you actually do." /><section id="industries-content" className="industry-directory"><div className="container">{industries.map((industry, i) => { const Icon = industryIcons[i]; return <MotionBlock key={industry.name}><article className="industry-detail" id={`industry-${i}`}><div className="industry-detail-copy"><span className="mono industry-detail-number">0{i + 1} / BUILT AROUND YOUR WORK</span><Icon size={35} strokeWidth={1.2} /><h2>{industry.full}</h2><p className="industry-problem">{industry.challenge}</p><p>{industry.outcome}</p><ArrowLink to={`/contact?industry=${i}`}>Let’s talk about your workflow</ArrowLink></div><div className="industry-example"><span className="mono">WHAT THIS COULD LOOK LIKE</span><div>{industry.workflow.map((node, n) => <div className="industry-flow-node" key={node}><span className="industry-flow-count">0{n + 1}</span><p>{node}</p>{n === 2 ? <CheckCircle2 size={17} /> : <ArrowDown size={17} />}</div>)}</div><p>{industry.services}</p><span className="industry-example-note">Illustrative workflow · designed for your actual systems</span></div></article></MotionBlock>; })}</div></section><ClosingCta /></>;
}

function AboutPage() {
  return <><PageIntro scene="about" eyebrow="HELLO. WE’RE MOKI SYSTEMS." title="Business first." accent="Technology with purpose." description="We believe growing businesses should be able to benefit from AI and automation without needing an enormous technology budget or a dedicated engineering department." /><section id="about-content" className="about-story section-space"><div className="container about-story-grid"><MotionBlock className="about-art"><div className="about-art-grid" /><img src="/images/moki-core.webp" alt="The blue Moki M, a symbol of connected systems" loading="lazy" /><span className="mono">SMARTER SYSTEMS. SIMPLER BUSINESS.</span></MotionBlock><MotionBlock className="about-copy"><Eyebrow>WHY WE EXIST</Eyebrow><h2>There’s a better way<br />to make work <span className="serif-word">work.</span></h2><p>Too many good businesses spend their day holding things together. Moving details between tools. Chasing updates. Repeating the same tasks.</p><p>MOKI Systems exists to help change that. We bring business understanding, AI, automation, and data together to turn disconnected work into practical, connected systems.</p><p>Based in Brickell, Miami and working with businesses internationally, we aim to be the technology partner that understands your business before recommending a solution.</p><ArrowLink to="/how-it-works">Get to know our method</ArrowLink></MotionBlock></div></section><section className="about-beliefs section-space"><div className="container"><Eyebrow>WHAT GUIDES THE WORK</Eyebrow><div className="belief-list">{[['Understand first.', 'Your business is the starting point. We listen, ask questions, and look at how things really work.'], ['Make it useful.', 'Technology earns its place by helping your team do something better. We focus on practical improvements.'], ['Build together.', 'The best system is one your team understands and can use. We make the process clear and collaborative.'], ['Keep improving.', 'Your business keeps moving. We aim to be a partner who can keep moving with it.']].map(([title, body], i) => <MotionBlock key={title}><div className="belief"><span className="mono">0{i + 1}</span><h2>{title}</h2><p>{body}</p></div></MotionBlock>)}</div></div></section><section className="company-facts section-space"><div className="container"><Eyebrow>THE COMPANY</Eyebrow><h2>MOKI Systems at a glance</h2><dl>{[['Name', 'MOKI Systems (MOKI Systems LLC)'], ['Also written as', 'Moki Systems, Moki Systemz'], ['Founded', '2025'], ['Based in', 'Brickell, Miami, Florida, USA'], ['What we do', 'AI consulting, workflow automation, data and custom websites']].map(([term, detail]) => <div key={term}><dt>{term}</dt><dd>{detail}</dd></div>)}<div><dt>Website</dt><dd><a href="https://www.mokisystems.us/">www.mokisystems.us</a></dd></div></dl></div></section><FaqSection /><ClosingCta /></>;
}


function PrivacyPage() {
  return <><PageIntro eyebrow="CLEAR AND SIMPLE" title="Your information." accent="Your choice." description="How MOKI Systems LLC handles contact enquiries, bookings, and AI chat messages." /><section className="legal-copy section-space"><div className="container"><p className="mono">MOKI SYSTEMS LLC · PRIVACY INFORMATION</p><h2>Contacting MOKI</h2><p>When you submit the contact enquiry form, your name, email address, business name, selected services, and description are sent securely to the MOKI server and saved in MongoDB Atlas, along with the submission time and the page where you submitted. MOKI uses these details to respond to your enquiry and arrange a conversation. Submitting does not book a meeting or send an email automatically. You can also open or copy an email draft and choose whether to send it yourself. Your email provider’s privacy terms apply to that service. For appointments, the demo and discovery-call buttons open Mohak’s Calendly page, where you choose a time and enter your details under Calendly’s privacy terms. Please share general business information, not passwords or sensitive customer records. To ask about access to or removal of an enquiry, contact MOKI using the email below.</p><h2>MOKI AI guide</h2><p>When you send a chat message, your message and the recent conversation are sent through the MOKI server to Google Gemini to generate a reply. The website does not save chat transcripts to a database or browser storage. Form submissions are handled separately as described above. Please avoid sharing private customer information, passwords, or sensitive records. Google processes messages under the terms and data settings of the configured Gemini account. AI replies may be imperfect; confirm project details with the MOKI team.</p><h2>Analytics, cookies, and storage</h2><p>This website does not use third-party advertising trackers, marketing cookies, or a customer account system. Your light or dark appearance preference and motion preference may be saved in this browser so the site remembers your choice. Booking links open Calendly only when you choose them. Temporary request counts are kept on the server to prevent abuse; these do not include form or chat contents. Our hosting provider processes ordinary connection information to serve the site.</p><h2>Questions</h2><p>Contact MOKI Systems LLC at <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p></div></section></>;
}

function NotFound() {
  return <section className="not-found container"><span className="mono">404 / A LITTLE DISCONNECTED</span><h1>Let’s get you<br /><span className="text-blue">back in flow.</span></h1><p>We couldn’t find that page.</p><Button to="/">Back to Moki</Button></section>;
}

export default function App() {
  return <AssistantProvider><a href="#main-content" className="skip-link">Skip to content</a><RouteEffects /><Navigation /><main id="main-content" tabIndex={-1}><Routes><Route path="/" element={<Home />} /><Route path="/solutions" element={<SolutionsPage />} /><Route path="/how-it-works" element={<MethodPage />} /><Route path="/industries" element={<IndustriesPage />} /><Route path="/about" element={<AboutPage />} /><Route path="/contact" element={<ContactPage />} /><Route path="/privacy" element={<PrivacyPage />} /><Route path="/type-study" element={<TypeStudy />} /><Route path="*" element={<NotFound />} /></Routes></main><Footer /><AssistantWidget /></AssistantProvider>;
}
