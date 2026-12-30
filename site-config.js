// Public runtime configuration for Lanah Jewels.
// Never place secret/service-role keys or API tokens in this file.
// In production, Cloudflare Worker overrides /site-config.js with runtime vars.
window.LANAH_CONFIG = Object.freeze({
  brandName: 'Lanah Jewels',
  instagramHandle: '@lanah.jewels',
  instagramUrl: 'https://www.instagram.com/lanah.jewels/',
  city: 'Calicut, Kerala',
  whatsappNumber: '',
  businessEmail: 'hello@lanahjewels.in',
  supabaseUrl: '',
  supabasePublishableKey: '',
  catalogSource: 'local', // 'local' | 'supabase'
  catalogEndpoint: '/api/catalog',
  requestsEndpoint: '/api/requests',
  reviewsEndpoint: '/api/reviews',
  feedbackEndpoint: '/api/feedback'
});
