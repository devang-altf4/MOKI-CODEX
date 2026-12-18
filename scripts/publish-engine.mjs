import { cp, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Single source of truth: the React site and these pre-rendered pages share src/content.ts.
// (Node 22.18+/24 loads .ts directly; Vercel builds on Node 24.)
import {
  CALENDLY_URL,
  EMAIL,
  framework,
  GOOGLE_BUSINESS_URL,
  industries,
  INSTAGRAM_URL,
  LINKEDIN_URL,
  PHONE_DISPLAY,
  PHONE_TEL,
  services,
} from '../src/content.ts';

const ORIGIN = 'https://www.mokisystems.us';
const PUBLIC_ROBOTS = 'index,follow,max-image-preview:large,max-snippet:-1';

const SAME_AS = [LINKEDIN_URL, INSTAGRAM_URL, GOOGLE_BUSINESS_URL];

const ORGANIZATION_SCHEMA = {
  '@type': 'Organization',
  '@id': `${ORIGIN}/#organization`,
  name: 'MOKI Systems',
  legalName: 'MOKI Systems LLC',
  alternateName: ['MOKI', 'Moki', 'Moki Systems'],
  url: `${ORIGIN}/`,
  logo: `${ORIGIN}/assets/logo.svg`,
  image: `${ORIGIN}/film/share.jpg`,
  email: `mailto:${EMAIL}`,
  telephone: '+1-561-719-2966',
  description:
    'MOKI Systems brings practical AI consulting, workflow automation, AI agents, data analytics, custom websites, and connected business systems to growing businesses.',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Miami',
    addressRegion: 'FL',
    addressCountry: 'US',
  },
  areaServed: ['Brickell, Miami', 'United States', 'Worldwide'],
  sameAs: SAME_AS,
};

const WEBSITE_SCHEMA = {
  '@type': 'WebSite',
  '@id': `${ORIGIN}/#website`,
  url: `${ORIGIN}/`,
  name: 'MOKI Systems',
  alternateName: ['MOKI', 'Moki Systems LLC'],
  description: 'AI, workflow automation, and connected systems built around your business.',
  inLanguage: 'en-US',
  publisher: { '@id': `${ORIGIN}/#organization` },
};

const ROUTES = [
  {
    slug: 'solutions',
    crumb: 'Solutions',
    title: 'AI, Automation & Digital Solutions | MOKI Systems',
    description:
      'Explore nine practical AI consulting, workflow automation, AI agent, data BI, CRM, web development, and SEO solutions built by MOKI Systems in Brickell, Miami.',
    robots: PUBLIC_ROBOTS,
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>PRACTICAL TECHNOLOGY. PURPOSEFUL RESULTS.</p>
          <h1>The right solution. For your kind of business.</h1>
          <p>Nine ways to make your business work better. We help you choose where to start, then build the connections that make it count.</p>
        </section>
        <section>
          ${services
            .map(service => `<article id="${service.id}"><h2>${escapeHtml(service.name)}</h2><p>${escapeHtml(service.description)}</p></article>`)
            .join('\n          ')}
        </section>
        <section>
          <h2>Not sure where to start?</h2>
          <p>That’s what the discovery call is for. Tell us what’s slowing you down.</p>
          <p><a href="${CALENDLY_URL}">Book a free discovery call</a> · <a href="/contact">Find your starting point</a></p>
        </section>
      </main>`,
  },
  {
    slug: 'how-it-works',
    crumb: 'Our method',
    title: 'The MOKI Method — Map, Optimize, Kit, Integrate | MOKI Systems',
    description:
      'Discover how MOKI Systems turns scattered workflows into one connected business system through Map, Optimize, Kit, and Integrate.',
    robots: PUBLIC_ROBOTS,
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>BUSINESS FIRST. ALWAYS.</p>
          <h1>A thoughtful method. A connected business.</h1>
          <p>We don’t start with a piece of software. We start with you. Map, Optimize, Kit, Integrate — the four steps behind every MOKI solution.</p>
        </section>
        <section>
          ${framework
            .map((step, index) => `<article><h2>0${index + 1} ${escapeHtml(step.name)} — ${escapeHtml(step.headline)}</h2><p>${escapeHtml(step.body)} ${escapeHtml(step.detail)}</p></article>`)
            .join('\n          ')}
        </section>
        <section>
          <h2>Through every step</h2>
          <ul>
            <li><strong>Plain language.</strong> Clear conversations about what your business needs and what the technology will do.</li>
            <li><strong>A practical fit.</strong> Tools and workflows chosen around your existing systems, team, and goals.</li>
            <li><strong>A long-term partner.</strong> Implementation is a beginning. We can keep supporting and improving your systems.</li>
          </ul>
          <p><a href="${CALENDLY_URL}">Book a free discovery call</a></p>
        </section>
      </main>`,
  },
  {
    slug: 'industries',
    crumb: 'Industries',
    title: 'Industry AI & Automation Solutions | MOKI Systems',
    description:
      'Tailored AI, automation, and analytics systems for commercial real estate, professional services, manufacturing, agencies, home services, and growing businesses.',
    robots: PUBLIC_ROBOTS,
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>YOUR WORLD. UNDERSTOOD.</p>
          <h1>Your business is specific. Your technology should be, too.</h1>
          <p>Different industries have different pressure points. We take time to understand yours, then build systems around the work you actually do.</p>
        </section>
        <section>
          ${industries
            .map((industry, index) => `<article id="industry-${index}"><h2>${escapeHtml(industry.full)}</h2><p>${escapeHtml(industry.challenge)} ${escapeHtml(industry.outcome)}</p><p>${escapeHtml(industry.services)}</p></article>`)
            .join('\n          ')}
        </section>
        <section>
          <p><a href="/contact">Let’s talk about your workflow</a> · <a href="${CALENDLY_URL}">Book a free discovery call</a></p>
        </section>
      </main>`,
  },
  {
    slug: 'about',
    crumb: 'About',
    title: 'About MOKI Systems — Brickell, Miami AI & Automation Partner',
    description:
      'MOKI Systems is a Brickell, Miami technology partner bringing practical AI, automation, data, and digital systems to growing businesses worldwide.',
    robots: PUBLIC_ROBOTS,
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>HELLO. WE’RE MOKI SYSTEMS.</p>
          <h1>Business first. Technology with purpose.</h1>
          <p>We believe growing businesses should be able to benefit from AI and automation without needing an enormous technology budget or a dedicated engineering department.</p>
        </section>
        <section>
          <h2>There’s a better way to make work work.</h2>
          <p>Too many good businesses spend their day holding things together. Moving details between tools. Chasing updates. Repeating the same tasks.</p>
          <p>MOKI Systems exists to help change that. We bring business understanding, AI, automation, and data together to turn disconnected work into practical, connected systems.</p>
          <p>Based in Brickell, Miami and working with businesses internationally, we aim to be the technology partner that understands your business before recommending a solution.</p>
          <p><a href="/how-it-works">Get to know our method</a></p>
        </section>
        <section>
          <h2>What guides the work</h2>
          <ul>
            <li><strong>Understand first.</strong> Your business is the starting point. We listen, ask questions, and look at how things really work.</li>
            <li><strong>Make it useful.</strong> Technology earns its place by helping your team do something better. We focus on practical improvements.</li>
            <li><strong>Build together.</strong> The best system is one your team understands and can use. We make the process clear and collaborative.</li>
            <li><strong>Keep improving.</strong> Your business keeps moving. We aim to be a partner who can keep moving with it.</li>
          </ul>
        </section>
      </main>`,
  },
  {
    slug: 'contact',
    crumb: 'Contact',
    title: 'Contact MOKI Systems — Book a Free Discovery Call',
    description:
      'Connect with MOKI Systems in Brickell, Miami. Book a free discovery call or send an enquiry about AI, automation, or web development.',
    robots: PUBLIC_ROBOTS,
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>LET’S FIND YOUR STARTING POINT</p>
          <h1>A better system starts with a conversation.</h1>
          <p>Tell us a little about your business and what’s getting in the way. We’ll explore a practical next step together.</p>
        </section>
        <section>
          <h2>Your free discovery call</h2>
          <ul>
            <li>Talk through how your business works.</li>
            <li>Explore where AI or automation could help.</li>
            <li>Find a sensible place to start.</li>
          </ul>
          <p>Email: <a href="mailto:${EMAIL}">${EMAIL}</a></p>
          <p>Phone: <a href="tel:${PHONE_TEL}">${PHONE_DISPLAY}</a></p>
          <p>Location: Brickell, Miami, USA — working with businesses worldwide.</p>
          <p><a href="${CALENDLY_URL}">Book a free discovery call</a></p>
        </section>
      </main>`,
  },
  {
    slug: 'privacy',
    crumb: 'Privacy',
    title: 'Privacy Information | MOKI Systems',
    description:
      'How MOKI Systems LLC handles contact enquiries, Calendly bookings, and MOKI AI chat conversations.',
    robots: PUBLIC_ROBOTS,
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>CLEAR AND SIMPLE</p>
          <h1>Your information. Your choice.</h1>
          <p>How MOKI Systems LLC handles contact enquiries, bookings, and AI chat messages.</p>
        </section>
        <section>
          <h2>Contacting MOKI</h2>
          <p>When you submit the contact enquiry form, your name, email address, business name, selected services, and description are sent securely to the MOKI server and saved in MongoDB Atlas, along with the submission time and the page where you submitted. MOKI uses these details to respond to your enquiry and arrange a conversation.</p>
          <h2>MOKI AI guide</h2>
          <p>When you send a chat message, your message and the recent conversation are sent through the MOKI server to Google Gemini to generate a reply. The website does not save chat transcripts to a database or browser storage.</p>
          <h2>Analytics, cookies, and storage</h2>
          <p>This website does not use third-party advertising trackers, marketing cookies, or a customer account system. Your light or dark appearance preference and motion preference may be saved in this browser.</p>
          <h2>Questions</h2>
          <p>Contact MOKI Systems LLC at <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>
        </section>
      </main>`,
  },
  {
    slug: 'type-study',
    crumb: 'Typography Directions',
    title: 'Typography Directions | MOKI Systems',
    description: 'Internal typography reference for MOKI Systems.',
    robots: 'noindex,nofollow',
    bodyHtml: `
      <main id="main-content">
        <section>
          <h1>Typography Directions</h1>
          <p>Internal typography reference for MOKI Systems.</p>
        </section>
      </main>`,
  },
];

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceOnce(html, pattern, replacement, label) {
  const matches = html.match(pattern);
  if (!matches || matches.length !== 1) {
    throw new Error(`Expected exactly 1 match for ${label}, found ${matches ? matches.length : 0}`);
  }
  return html.replace(pattern, () => replacement);
}

function buildRouteJsonLd(route) {
  const canonicalUrl = `${ORIGIN}/${route.slug}`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      ORGANIZATION_SCHEMA,
      WEBSITE_SCHEMA,
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: route.title,
        description: route.description,
        inLanguage: 'en-US',
        isPartOf: { '@id': `${ORIGIN}/#website` },
        about: { '@id': `${ORIGIN}/#organization` },
        breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'MOKI Systems',
            item: `${ORIGIN}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: route.crumb,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };
  return JSON.stringify(schema).replace(/</g, '\\u003c');
}

function buildRouteShell(route) {
  return `<div class="ssr-shell" style="max-width:960px;margin:0 auto;padding:108px 24px 64px">
      <header>
        <nav aria-label="Main navigation">
          <a href="/">MOKI Systems</a> ·
          <a href="/solutions">Solutions</a> ·
          <a href="/how-it-works">Our method</a> ·
          <a href="/industries">Industries</a> ·
          <a href="/about">About</a> ·
          <a href="/contact">Contact</a>
        </nav>
      </header>
      ${route.bodyHtml.trim()}
      <footer>
        <p>© 2026 MOKI Systems LLC · Brickell, Miami, USA · Working worldwide</p>
        <p>
          <a href="mailto:${EMAIL}">${EMAIL}</a> ·
          <a href="tel:${PHONE_TEL}">${PHONE_DISPLAY}</a> ·
          <a href="${LINKEDIN_URL}" target="_blank" rel="me noopener noreferrer">LinkedIn</a> ·
          <a href="${INSTAGRAM_URL}" target="_blank" rel="me noopener noreferrer">Instagram</a> ·
          <a href="/privacy">Privacy</a>
        </p>
      </footer>
    </div>`;
}

function renderRouteHtml(template, route) {
  const canonicalUrl = `${ORIGIN}/${route.slug}`;
  const safeTitle = escapeHtml(route.title);
  const safeDescription = escapeHtml(route.description);
  const safeRobots = escapeHtml(route.robots);
  const safeUrl = escapeHtml(canonicalUrl);
  const jsonLd = buildRouteJsonLd(route);

  let html = template;
  html = replaceOnce(html, /<title>[^<]*<\/title>/g, `<title>${safeTitle}</title>`, `${route.slug} title`);
  html = replaceOnce(
    html,
    /<meta name="description" content="[^"]*"\s*\/?>/g,
    `<meta name="description" content="${safeDescription}" />`,
    `${route.slug} meta description`,
  );
  html = replaceOnce(
    html,
    /<meta name="robots" content="[^"]*"\s*\/?>/g,
    `<meta name="robots" content="${safeRobots}" />`,
    `${route.slug} meta robots`,
  );
  html = replaceOnce(
    html,
    /<link rel="canonical" href="[^"]*"\s*\/?>/g,
    `<link rel="canonical" href="${safeUrl}" />`,
    `${route.slug} canonical`,
  );
  html = replaceOnce(
    html,
    /<meta property="og:title" content="[^"]*"\s*\/?>/g,
    `<meta property="og:title" content="${safeTitle}" />`,
    `${route.slug} og:title`,
  );
  html = replaceOnce(
    html,
    /<meta property="og:description" content="[^"]*"\s*\/?>/g,
    `<meta property="og:description" content="${safeDescription}" />`,
    `${route.slug} og:description`,
  );
  html = replaceOnce(
    html,
    /<meta property="og:url" content="[^"]*"\s*\/?>/g,
    `<meta property="og:url" content="${safeUrl}" />`,
    `${route.slug} og:url`,
  );
  html = replaceOnce(
    html,
    /<meta name="twitter:title" content="[^"]*"\s*\/?>/g,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `${route.slug} twitter:title`,
  );
  html = replaceOnce(
    html,
    /<meta name="twitter:description" content="[^"]*"\s*\/?>/g,
    `<meta name="twitter:description" content="${safeDescription}" />`,
    `${route.slug} twitter:description`,
  );
  html = replaceOnce(
    html,
    /<\/head>/g,
    `    <script type="application/ld+json">${jsonLd}</script>\n  </head>`,
    `${route.slug} JSON-LD injection`,
  );
  html = replaceOnce(
    html,
    /<div id="root"><\/div>/g,
    `<div id="root">${buildRouteShell(route)}</div>`,
    `${route.slug} root HTML`,
  );
  return html;
}

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');

// Vite has just built the React routes. Keep their exact HTML entry as legacy.html.
await copyFile(resolve(dist, 'index.html'), resolve(dist, 'legacy.html'));
const legacyTemplate = await readFile(resolve(dist, 'legacy.html'), 'utf8');

// Pre-render dedicated static HTML entry points for every secondary route.
for (const route of ROUTES) {
  const outDir = resolve(dist, route.slug);
  await mkdir(outDir, { recursive: true });
  const rendered = renderRouteHtml(legacyTemplate, route);
  await writeFile(resolve(outDir, 'index.html'), rendered, 'utf8');
}

// Publish the Possibility Engine homepage and assets to dist/.
for (const item of await readdir(resolve(root, 'site'), { withFileTypes: true })) {
  if (['README.md', 'ENGINE-ART.md'].includes(item.name)) continue;
  await cp(resolve(root, 'site', item.name), resolve(dist, item.name), { recursive: item.isDirectory() });
}

// Validate every relative asset referenced by the homepage exists in dist/.
const html = await readFile(resolve(dist, 'index.html'), 'utf8');
for (const match of html.matchAll(/(?:src|href)="(\.\/[^"?#]+)"/g)) {
  const file = resolve(dist, match[1]);
  await readFile(file);
}

console.log(
  `Published the Possibility Engine and pre-rendered ${ROUTES.length} static route HTML entry points (${ROUTES.map(r => '/' + r.slug).join(', ')}).`,
);
