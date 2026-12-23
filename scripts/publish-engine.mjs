import { cp, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Single source of truth: the React site, pre-rendered pages, and llms*.txt guides share
// src/content.ts and site/projects-data.js so copy and entities can never drift.
// (Node 22.18+/24 loads .ts directly; Vercel builds on Node 24.)
import {
  CALENDLY_URL,
  challenges,
  EMAIL,
  faqs,
  framework,
  GOOGLE_BUSINESS_URL,
  industries,
  INSTAGRAM_URL,
  LINKEDIN_URL,
  PHONE_DISPLAY,
  PHONE_TEL,
  services,
} from '../src/content.ts';
import { projects } from '../site/projects-data.js';

const ORIGIN = 'https://www.mokisystems.us';
const PUBLIC_ROBOTS = 'index,follow,max-image-preview:large,max-snippet:-1';
const PHONE_SCHEMA = '+1-561-719-2966';

const SAME_AS = [LINKEDIN_URL, INSTAGRAM_URL, GOOGLE_BUSINESS_URL];

const KNOWS_ABOUT = [
  'Artificial Intelligence Consulting',
  'Workflow Automation',
  'AI Agents and Chatbots',
  'Data Analytics and Business Intelligence',
  'CRM and Sales Automation',
  'Marketing Automation',
  'Custom Website Development',
  'Technical Search Engine Optimization',
  'Commercial Real Estate Document Automation',
];

const AREA_SERVED = ['Brickell, Miami', 'United States', 'India', 'Worldwide'];

const FOUNDED = '2025';

const ORGANIZATION_SCHEMA = {
  '@type': 'Organization',
  '@id': `${ORIGIN}/#organization`,
  name: 'MOKI Systems',
  legalName: 'MOKI Systems LLC',
  alternateName: ['Moki Systems', 'Moki Systems LLC', 'Moki Systemz', 'MOKI'],
  foundingDate: FOUNDED,
  url: `${ORIGIN}/`,
  logo: `${ORIGIN}/assets/logo.svg`,
  image: `${ORIGIN}/film/share.jpg`,
  email: `mailto:${EMAIL}`,
  telephone: PHONE_SCHEMA,
  description:
    'MOKI Systems brings practical AI consulting, workflow automation, AI agents, data analytics, custom websites, and connected business systems to growing businesses.',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Miami',
    addressRegion: 'FL',
    addressCountry: 'US',
  },
  areaServed: AREA_SERVED,
  knowsAbout: KNOWS_ABOUT,
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'sales',
    email: `mailto:${EMAIL}`,
    telephone: PHONE_SCHEMA,
    url: `${ORIGIN}/contact`,
    areaServed: ['US', 'IN', 'Worldwide'],
    availableLanguage: ['English'],
  },
  sameAs: SAME_AS,
};

const WEBSITE_SCHEMA = {
  '@type': 'WebSite',
  '@id': `${ORIGIN}/#website`,
  url: `${ORIGIN}/`,
  name: 'MOKI Systems',
  alternateName: ['Moki Systems', 'Moki Systems LLC', 'Moki Systemz', 'mokisystems.us'],
  description: 'AI, workflow automation, and connected systems built around your business.',
  inLanguage: 'en-US',
  publisher: { '@id': `${ORIGIN}/#organization` },
};

const PROFESSIONAL_SERVICE_SCHEMA = {
  '@type': 'ProfessionalService',
  '@id': `${ORIGIN}/#service`,
  name: 'MOKI Systems',
  url: `${ORIGIN}/`,
  email: `mailto:${EMAIL}`,
  telephone: PHONE_SCHEMA,
  image: `${ORIGIN}/film/share.jpg`,
  parentOrganization: { '@id': `${ORIGIN}/#organization` },
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Miami',
    addressRegion: 'FL',
    addressCountry: 'US',
  },
  areaServed: AREA_SERVED,
  sameAs: SAME_AS,
};

function buildOfferCatalogSchema() {
  return {
    '@type': 'OfferCatalog',
    '@id': `${ORIGIN}/solutions#catalog`,
    name: 'MOKI Systems Solutions',
    itemListElement: services.map((service, index) => ({
      '@type': 'Offer',
      position: index + 1,
      itemOffered: {
        '@type': 'Service',
        '@id': `${ORIGIN}/solutions#${service.id}`,
        name: service.name,
        serviceType: service.group,
        description: service.description,
        url: `${ORIGIN}/solutions#${service.id}`,
        provider: { '@id': `${ORIGIN}/#organization` },
        areaServed: AREA_SERVED,
      },
    })),
  };
}

function buildMethodHowToSchema() {
  return {
    '@type': 'HowTo',
    '@id': `${ORIGIN}/how-it-works#method`,
    name: 'The MOKI Method: Map, Optimize, Kit, Integrate',
    description:
      'The four-step process MOKI Systems uses to turn scattered business workflows into one connected AI and automation system.',
    step: framework.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name: `${step.name} — ${step.headline}`,
      text: `${step.body} ${step.detail}`,
      url: `${ORIGIN}/how-it-works#method`,
    })),
  };
}

function buildIndustriesItemListSchema() {
  return {
    '@type': 'ItemList',
    '@id': `${ORIGIN}/industries#list`,
    name: 'Industries Served by MOKI Systems',
    numberOfItems: industries.length,
    itemListElement: industries.map((industry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: {
        '@type': 'Service',
        name: `AI & Workflow Automation for ${industry.full}`,
        description: `${industry.challenge} ${industry.outcome} (${industry.services}).`,
        url: `${ORIGIN}/industries#industry-${index}`,
        provider: { '@id': `${ORIGIN}/#organization` },
        areaServed: AREA_SERVED,
      },
    })),
  };
}

function buildFaqSchema(pageUrl) {
  return {
    '@type': 'FAQPage',
    '@id': `${pageUrl}#faq`,
    url: pageUrl,
    isPartOf: { '@id': `${ORIGIN}/#website` },
    mainEntity: faqs.map(([question, answer]) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: answer,
      },
    })),
  };
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const ROUTES = [
  {
    slug: 'solutions',
    crumb: 'Solutions',
    pageType: 'CollectionPage',
    title: 'AI, Automation & Digital Solutions | MOKI Systems',
    description:
      'Explore nine practical AI consulting, workflow automation, AI agent, data BI, CRM, web development, and SEO solutions built by MOKI Systems in Brickell, Miami.',
    robots: PUBLIC_ROBOTS,
    extraGraph: () => [buildOfferCatalogSchema()],
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>PRACTICAL TECHNOLOGY. PURPOSEFUL RESULTS.</p>
          <h1>The right solution. For your kind of business.</h1>
          <p>Nine ways to make your business work better. We help you choose where to start, then build the connections that make it count.</p>
        </section>
        <section>
          ${services
            .map(
              service =>
                `<article id="${service.id}"><p>${escapeHtml(service.group.toUpperCase())}</p><h2>${escapeHtml(service.name)}</h2><p><strong>${escapeHtml(service.short)}</strong> ${escapeHtml(service.description)}</p><ul>${service.examples.map(example => `<li>${escapeHtml(example)}</li>`).join('')}</ul><p><a href="/contact?service=${service.id}">Let’s explore this</a></p></article>`,
            )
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
    pageType: 'WebPage',
    title: 'The MOKI Method — Map, Optimize, Kit, Integrate | MOKI Systems',
    description:
      'Discover how MOKI Systems turns scattered workflows into one connected business system through Map, Optimize, Kit, and Integrate.',
    robots: PUBLIC_ROBOTS,
    extraGraph: () => [buildMethodHowToSchema()],
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>BUSINESS FIRST. ALWAYS.</p>
          <h1>A thoughtful method. A connected business.</h1>
          <p>We don’t start with a piece of software. We start with you. Map, Optimize, Kit, Integrate — the four steps behind every MOKI solution.</p>
        </section>
        <section id="method">
          ${framework
            .map(
              (step, index) =>
                `<article><h2>0${index + 1} ${escapeHtml(step.name)} — ${escapeHtml(step.headline)}</h2><p>${escapeHtml(step.body)} ${escapeHtml(step.detail)}</p></article>`,
            )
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
    pageType: 'CollectionPage',
    title: 'Industry AI & Automation Solutions | MOKI Systems',
    description:
      'Tailored AI, automation, and analytics systems for commercial real estate, professional services, manufacturing, agencies, home services, and growing businesses.',
    robots: PUBLIC_ROBOTS,
    extraGraph: () => [buildIndustriesItemListSchema()],
    bodyHtml: `
      <main id="main-content">
        <section>
          <p>YOUR WORLD. UNDERSTOOD.</p>
          <h1>Your business is specific. Your technology should be, too.</h1>
          <p>Different industries have different pressure points. We take time to understand yours, then build systems around the work you actually do.</p>
        </section>
        <section>
          ${industries
            .map(
              (industry, index) =>
                `<article id="industry-${index}"><h2>${escapeHtml(industry.full)}</h2><p>${escapeHtml(industry.challenge)} ${escapeHtml(industry.outcome)}</p><p>Illustrative workflow: ${industry.workflow.map(escapeHtml).join(' → ')}.</p><p>Capabilities: ${escapeHtml(industry.services)}</p><p><a href="/contact?industry=${index}">Let’s talk about your workflow</a></p></article>`,
            )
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
    pageType: 'AboutPage',
    title: 'About MOKI Systems — Brickell, Miami AI & Automation Partner',
    description:
      'MOKI Systems is a Brickell, Miami technology partner bringing practical AI, automation, data, and digital systems to growing businesses worldwide.',
    robots: PUBLIC_ROBOTS,
    extraGraph: canonicalUrl => [buildFaqSchema(canonicalUrl)],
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
        <section>
          <h2>MOKI Systems at a glance</h2>
          <dl>
            <dt>Name</dt><dd>MOKI Systems (MOKI Systems LLC)</dd>
            <dt>Also written as</dt><dd>Moki Systems, Moki Systemz</dd>
            <dt>Founded</dt><dd>${FOUNDED}</dd>
            <dt>Based in</dt><dd>Brickell, Miami, Florida, USA</dd>
            <dt>What we do</dt><dd>AI consulting, workflow automation, data and custom websites</dd>
            <dt>Website</dt><dd><a href="${ORIGIN}/">www.mokisystems.us</a></dd>
          </dl>
        </section>
        <section>
          <h2>Good questions. Straight answers.</h2>
          <dl>
            ${faqs.map(([q, a]) => `<dt>${escapeHtml(q)}</dt><dd>${escapeHtml(a)}</dd>`).join('\n            ')}
          </dl>
          <p><a href="/contact">Let’s talk it through</a></p>
        </section>
      </main>`,
  },
  {
    slug: 'contact',
    crumb: 'Contact',
    pageType: 'ContactPage',
    title: 'Contact MOKI Systems — Book a Free Discovery Call',
    description:
      'Connect with MOKI Systems in Brickell, Miami. Book a free discovery call or send an enquiry about AI, automation, or web development.',
    robots: PUBLIC_ROBOTS,
    extraGraph: () => [PROFESSIONAL_SERVICE_SCHEMA],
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
    pageType: 'WebPage',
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
    pageType: 'WebPage',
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

function replaceOnce(html, pattern, replacement, label) {
  const matches = html.match(pattern);
  if (!matches || matches.length !== 1) {
    throw new Error(`Expected exactly 1 match for ${label}, found ${matches ? matches.length : 0}`);
  }
  return html.replace(pattern, () => replacement);
}

function buildRouteJsonLd(route) {
  const canonicalUrl = `${ORIGIN}/${route.slug}`;
  const extras = route.extraGraph ? route.extraGraph(canonicalUrl) : [];
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      ORGANIZATION_SCHEMA,
      WEBSITE_SCHEMA,
      {
        '@type': route.pageType || 'WebPage',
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
      ...extras,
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
    `    <link rel="alternate" type="text/markdown" title="MOKI Systems LLM Guide" href="${ORIGIN}/llms.txt" />\n    <script type="application/ld+json">${jsonLd}</script>\n  </head>`,
    `${route.slug} head AEO injection`,
  );
  html = replaceOnce(
    html,
    /<div id="root"><\/div>/g,
    `<div id="root">${buildRouteShell(route)}</div>`,
    `${route.slug} root HTML`,
  );
  return html;
}

function buildLlmsTxt() {
  return `# MOKI Systems

> MOKI Systems (MOKI Systems LLC) is an AI consulting, workflow automation, data analytics, and custom web development firm based in Brickell, Miami, Florida, working remotely with growing businesses across the United States, India, and worldwide.

## Entity Summary
- **Canonical Name:** MOKI Systems (Legal Name: MOKI Systems LLC)
- **Also Written As:** Moki Systems, Moki Systemz
- **Founded:** ${FOUNDED}
- **Official Website:** ${ORIGIN}/
- **Headquarters:** Brickell, Miami, Florida, USA
- **Service Coverage:** Brickell / South Florida, United States, India, and worldwide (remote)
- **Email:** ${EMAIL}
- **Phone:** ${PHONE_DISPLAY}
- **Free Discovery Call:** ${CALENDLY_URL}
- **Official Profiles:**
  - LinkedIn: ${LINKEDIN_URL}
  - Instagram: ${INSTAGRAM_URL}
  - Google Business Profile: ${GOOGLE_BUSINESS_URL}
- **Disambiguation:** MOKI Systems LLC (${ORIGIN}) is a Miami-based AI, workflow automation, and digital systems consultancy. It is not affiliated with unrelated legacy companies sharing a similar name.

## Core Pages
- [Home](${ORIGIN}/): Overview of MOKI Systems, the MOKI Method, projects, solutions, and contact options.
- [Solutions](${ORIGIN}/solutions): Nine practical AI, automation, data BI, CRM, web development, and SEO services.
- [Our Method (Map, Optimize, Kit, Integrate)](${ORIGIN}/how-it-works): Four-step framework for turning scattered workflows into one connected business system.
- [Industries](${ORIGIN}/industries): Tailored AI and workflow automation across commercial real estate, professional services, manufacturing, marketing agencies, home services, and growing businesses.
- [About MOKI Systems](${ORIGIN}/about): Company mission, operating principles, and frequently asked questions.
- [Contact & Discovery Call](${ORIGIN}/contact): Enquiry form, direct contact details, and free 30-minute discovery call booking.
- [Privacy Information](${ORIGIN}/privacy): How MOKI Systems LLC handles contact enquiries, bookings, and AI chat messages.
- [Complete Reference (llms-full.txt)](${ORIGIN}/llms-full.txt): Full structured reference of every service, industry workflow, portfolio project, and FAQ.

## Nine Core Solutions
${services.map(s => `- [${s.name}](${ORIGIN}/solutions#${s.id}) (${s.group}): ${s.description}`).join('\n')}

## The MOKI Method
${framework.map((step, i) => `${i + 1}. **${step.name} — ${step.headline}** ${step.body}`).join('\n')}

## Industries Served
${industries.map((ind, i) => `- [${ind.full}](${ORIGIN}/industries#industry-${i}): ${ind.outcome} (${ind.services}).`).join('\n')}

## Selected Projects
${projects.map(p => `- [${p.name}](${p.url}): ${p.type}`).join('\n')}
`;
}

function buildLlmsFullTxt() {
  return `# MOKI Systems — Complete Reference for AI Assistants & Search Engines

> MOKI Systems (MOKI Systems LLC) brings practical AI consulting, workflow automation, AI agents, data analytics & BI, CRM/sales automation, marketing automation, custom websites, and technical SEO to growing businesses. Based in Brickell, Miami, Florida, MOKI Systems works with clients across the United States, India, and worldwide.

## 1. Verified Entity & Contact Facts
- **Brand Name:** MOKI Systems
- **Legal Entity:** MOKI Systems LLC
- **Also Written As:** Moki Systems, Moki Systemz
- **Founded:** ${FOUNDED}
- **Tagline:** Less busywork. More business. / Smarter Systems. Simpler Business.
- **Website:** ${ORIGIN}/
- **Location:** Brickell, Miami, FL, USA (working remotely worldwide, including the US and India)
- **Email:** ${EMAIL}
- **Phone:** ${PHONE_DISPLAY} (${PHONE_TEL})
- **Free Discovery Call:** ${CALENDLY_URL}
- **LinkedIn:** ${LINKEDIN_URL}
- **Instagram:** ${INSTAGRAM_URL}
- **Google Business Profile (KGMID):** ${GOOGLE_BUSINESS_URL}
- **Entity Clarification:** MOKI Systems LLC (${ORIGIN}) is a Brickell, Miami AI consulting, workflow automation, and digital systems partner. It is independent of older or unrelated companies with similar names in other regions.

## 2. Core Business Problems Solved
${challenges
  .map(
    c => `### ${c.label} — ${c.title}
- **Category:** ${c.tag}
- **How MOKI solves it:** ${c.description}
- **Workflow progression:** ${c.nodes.join(' → ')}
- **Primary solution:** ${ORIGIN}/solutions#${c.service}`,
  )
  .join('\n\n')}

## 3. Nine Core Solutions (${ORIGIN}/solutions)
${services
  .map(
    (s, i) => `### ${i + 1}. ${s.name} (${s.group})
- **URL:** ${ORIGIN}/solutions#${s.id}
- **Summary:** ${s.short} ${s.description}
- **Typical deliverables:** ${s.examples.join(', ')}`,
  )
  .join('\n\n')}

## 4. The MOKI Method (${ORIGIN}/how-it-works)
MOKI Systems follows a business-first, four-step framework before recommending or writing software:
${framework
  .map(
    (step, i) => `### Step 0${i + 1}: ${step.name} — ${step.headline}
${step.body}
*Principle:* ${step.detail}`,
  )
  .join('\n\n')}

### Delivery Commitments
- **Plain language:** Clear conversations about what your business needs and what the technology will do.
- **A practical fit:** Tools and workflows chosen around your existing systems, team, and goals.
- **A long-term partner:** Implementation is a beginning; ongoing maintenance, support, and improvements can be part of the engagement.

## 5. Industry Specializations (${ORIGIN}/industries)
${industries
  .map(
    (ind, i) => `### ${ind.full}
- **URL:** ${ORIGIN}/industries#industry-${i}
- **Common challenge:** ${ind.challenge}
- **Outcome:** ${ind.outcome}
- **Illustrative workflow:** ${ind.workflow.join(' → ')}
- **Capabilities used:** ${ind.services}`,
  )
  .join('\n\n')}

## 6. Selected Live Projects & Interactive Experiences
${projects.map(p => `- **${p.name}** — ${p.type} (${p.url})`).join('\n')}

## 7. Frequently Asked Questions (${ORIGIN}/about)
${faqs
  .map(
    ([q, a]) => `### ${q}
${a}`,
  )
  .join('\n\n')}

## 8. How to Start Working with MOKI Systems (${ORIGIN}/contact)
1. **Book a free 30-minute discovery call:** ${CALENDLY_URL}
2. **Send a direct enquiry:** ${ORIGIN}/contact or email ${EMAIL} or call ${PHONE_DISPLAY}
3. **Scope & custom quote:** Every engagement is scoped around existing tools, integrations, and goals before implementation begins.

## 9. Privacy Summary (${ORIGIN}/privacy)
- Contact form enquiries (name, email, business, selected services, and description) are stored securely in MongoDB Atlas so the MOKI team can follow up.
- MOKI AI chat messages are processed through Google Gemini to generate replies and are not saved as transcripts in a database or browser storage.
- The website uses no third-party advertising trackers or marketing cookies.
`;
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

// Generate LLM / AI Answer Engine reference documents from the same single source of truth.
await writeFile(resolve(dist, 'llms.txt'), buildLlmsTxt(), 'utf8');
await writeFile(resolve(dist, 'llms-full.txt'), buildLlmsFullTxt(), 'utf8');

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
  `Published the Possibility Engine, llms.txt + llms-full.txt, and ${ROUTES.length} pre-rendered route HTML entry points (${ROUTES.map(r => '/' + r.slug).join(', ')}).`,
);
