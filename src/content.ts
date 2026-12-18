export const EMAIL = 'mohak@mokisystems.us';
export const CALENDLY_URL = 'https://calendly.com/mohak-mokisystems/30min';
export const LINKEDIN_URL = 'https://www.linkedin.com/company/moki-systems-llc/';
export const INSTAGRAM_URL = 'https://www.instagram.com/mokisystems/';
// Must match the Google Business Profile exactly (name, address, phone consistency).
// Google Business Profile, by its permanent Knowledge Graph ID.
export const GOOGLE_BUSINESS_URL = 'https://www.google.com/search?kgmid=/g/11_2gbmvqn';
export const PHONE_DISPLAY = '+1 561-719-2966';
export const PHONE_TEL = '+15617192966';

export const services = [
  { id: 'ai-strategy', name: 'AI consulting & strategy', short: 'A clear place to start.', description: 'Find where AI can actually help your business. We assess your workflows, choose practical opportunities, and build a plan around your goals.', examples: ['AI readiness assessments', 'Technology recommendations', 'Implementation roadmaps'], group: 'Intelligence' },
  { id: 'workflow-automation', name: 'Workflow automation', short: 'Give busywork its notice.', description: 'Connect the tools you already use and take repetitive tasks off your team’s plate. From document processing to follow-ups, let the right work happen automatically.', examples: ['Document processing', 'Connected business tools', 'Administrative workflows'], group: 'Automation' },
  { id: 'ai-agents', name: 'AI agents & chatbots', short: 'A helpful new teammate.', description: 'Purpose-built assistants for customer questions, lead qualification, scheduling, and finding internal knowledge. Designed around your business and its boundaries.', examples: ['Customer support assistants', 'Lead qualification', 'Internal knowledge tools'], group: 'Intelligence' },
  { id: 'data-bi', name: 'Data analytics & BI', short: 'Your numbers, making sense.', description: 'Bring scattered business data into useful dashboards and reports. See what’s happening, spot what matters, and make decisions with a clearer picture.', examples: ['Business dashboards', 'KPI monitoring', 'Automated reporting'], group: 'Intelligence' },
  { id: 'crm-sales', name: 'CRM & sales automation', short: 'Keep the conversation going.', description: 'Organize your customer data, capture enquiries, and build a sales process that follows through. Give every lead a clear next step.', examples: ['CRM setup and optimization', 'Sales pipelines', 'Automated follow-ups'], group: 'Growth' },
  { id: 'marketing-automation', name: 'Marketing automation', short: 'More momentum. Less admin.', description: 'Connect content scheduling, distribution, lead nurturing, and campaign reporting so your marketing team can spend more time on the ideas.', examples: ['Content scheduling', 'Lead nurturing', 'Campaign reporting'], group: 'Growth' },
  { id: 'industry-solutions', name: 'Industry-specific solutions', short: 'Built for your kind of work.', description: 'Some workflows need a closer fit. We build tailored tools for real estate, manufacturing, professional services, and other specialized businesses.', examples: ['Lease document workflows', 'Manufacturing data management', 'Custom operational tools'], group: 'Automation' },
  { id: 'web-development', name: 'Website development', short: 'Make your first impression work.', description: 'Distinctive, responsive websites that make your business easy to understand and easy to contact. Connect your digital presence to the rest of your business.', examples: ['Business websites', 'Landing pages', 'Enquiry and booking journeys'], group: 'Growth' },
  { id: 'seo', name: 'Search engine optimization', short: 'Be there when they look.', description: 'Build a clearer path from search to your business with sound technical foundations, useful content, and local visibility.', examples: ['Technical SEO', 'Local search visibility', 'Content and keyword planning'], group: 'Growth' },
] as const;

export const challenges = [
  { id: 'busywork', label: 'Too much busywork', title: 'Let the work flow.', description: 'A form arrives. The details go where they belong. The right people get notified. The follow-up happens. Your team gets on with their day.', service: 'workflow-automation', nodes: ['Enquiry received', 'Details organized', 'Team notified', 'Next step ready'], tag: 'WORKFLOW AUTOMATION' },
  { id: 'leads', label: 'Leads slipping away', title: 'Give every lead a next step.', description: 'Turn a new enquiry into a qualified conversation. Capture the details, organize them in your CRM, and prepare a timely follow-up.', service: 'crm-sales', nodes: ['Lead captured', 'Needs understood', 'CRM updated', 'Follow-up prepared'], tag: 'CRM + AI AGENTS' },
  { id: 'data', label: 'Data everywhere', title: 'See the bigger picture.', description: 'Connect your data sources and replace the weekly spreadsheet shuffle with a dashboard that helps you understand what matters.', service: 'data-bi', nodes: ['Sources connected', 'Data organized', 'KPIs calculated', 'Report prepared'], tag: 'DATA + BUSINESS INTELLIGENCE' },
  { id: 'digital', label: 'An invisible website', title: 'Make your presence count.', description: 'A website that explains your business, a search strategy that helps people find it, and a clear path from visitor to conversation.', service: 'web-development', nodes: ['Business understood', 'Experience designed', 'Search foundations set', 'Enquiry path connected'], tag: 'WEB DEVELOPMENT + SEO' },
] as const;

export const framework = [
  { letter: 'M', name: 'Map', headline: 'First, we get your business.', body: 'We look at how work actually moves through your business: the people, the tools, the handoffs, and the things that slow everyone down.', detail: 'Understand the work before choosing the technology.', range: [0, 48] },
  { letter: 'O', name: 'Optimize', headline: 'Make room for a better way.', body: 'We find the repeated steps, unnecessary detours, and missed connections. Then we reshape the workflow around what your business needs.', detail: 'Simplify the process. Keep what works.', range: [48, 96] },
  { letter: 'K', name: 'Kit', headline: 'The right tools. Your kind of work.', body: 'We choose and build the AI tools, automations, and dashboards that fit your goals. Practical technology with a specific job to do.', detail: 'Choose for the problem, not the trend.', range: [96, 144] },
  { letter: 'I', name: 'Integrate', headline: 'Bring it all together.', body: 'We connect the solution to your existing systems, help your team put it to work, and keep improving it as your business grows.', detail: 'One connected system. A long-term partner.', range: [144, 192] },
] as const;

export const industries = [
  { name: 'Real estate', full: 'Commercial real estate', icon: 'building', challenge: 'Important details buried in long lease documents.', outcome: 'Turn lease documents into organized terms, key dates, and useful reminders.', workflow: ['Lease document', 'Key terms extracted', 'Renewal reminder'], services: 'Document automation · Data analytics' },
  { name: 'Professional services', full: 'Professional services & consulting', icon: 'briefcase', challenge: 'Every new client starts the same manual onboarding.', outcome: 'Connect intake, documents, and onboarding tasks into one consistent process.', workflow: ['Client intake', 'Engagement created', 'Onboarding ready'], services: 'Workflow automation · CRM' },
  { name: 'Manufacturing', full: 'Manufacturing, essential oils & fragrance', icon: 'factory', challenge: 'Batch, formula, and inventory data spread across spreadsheets.', outcome: 'Bring operational data together with useful alerts and automatic reporting.', workflow: ['Batch data', 'Inventory updated', 'Production report'], services: 'Business intelligence · Custom tools' },
  { name: 'Marketing agencies', full: 'Marketing agencies', icon: 'megaphone', challenge: 'Client reports rebuilt by hand from disconnected platforms.', outcome: 'Connect campaign data, simplify reporting, and organize content distribution.', workflow: ['Campaign sources', 'Data combined', 'Client report'], services: 'Marketing automation · Analytics' },
  { name: 'Home services', full: 'Contractors & home service businesses', icon: 'wrench', challenge: 'Quote requests come from everywhere. Follow-ups slip.', outcome: 'Capture the enquiry, prepare the next step, and keep the conversation moving.', workflow: ['Quote requested', 'Lead organized', 'Follow-up ready'], services: 'AI agents · Sales automation' },
  { name: 'Growing businesses', full: 'Startups & growing businesses', icon: 'rocket', challenge: 'Growth moves faster than the processes behind it.', outcome: 'Build a connected foundation for your customers, your team, and your next stage.', workflow: ['New customer', 'Systems connected', 'Team ready'], services: 'CRM · Workflows · Digital experiences' },
] as const;

export const faqs = [
  ['Is my business ready for AI?', 'You don’t need to have it all figured out. If your team spends time repeating tasks, moving information between tools, or chasing follow-ups, there may be a useful place to start. Our discovery call helps identify it.'],
  ['Will this work with the tools we already use?', 'That’s where we start. We review your existing software and its integration options, then recommend a practical approach that builds on what you have wherever possible.'],
  ['Do we need a technical team?', 'No. You bring the knowledge of your business. We explain the options in plain language, handle the implementation, and help your team get comfortable with the result.'],
  ['What does a project cost?', 'Every business and workflow is different. After understanding the scope, integrations, and support you need, we provide a custom quote. The discovery call is free.'],
  ['How long does implementation take?', 'It depends on the work involved. We agree on a clear scope and timeline with you after the discovery stage, before implementation starts.'],
  ['Do you offer support after launch?', 'Yes. We aim to be a long-term technology partner. Ongoing maintenance, support, and improvements can be part of your engagement.'],
  ['Can we work together outside Florida?', 'Yes. Moki Systems is based in Brickell, Miami and works remotely with businesses in India and internationally.'],
] as const;
