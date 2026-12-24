// The site also works without these, so they aren't among the required secrets
// in wrangler.jsonc, from which the other types are made.
declare namespace Cloudflare {
  interface Env {
    SITE_KEY?: string;
    SITE_URL?: string;
    RESEND_API_KEY?: string;
    EMAIL_FROM?: string;
    ADMIN_EMAIL?: string;
    EMAIL_API_URL?: string;
    /** `on` if organisers can sign in; anything else means that they can't. */
    ORGANISER_ACCOUNTS?: string;
    /** `on` if search engines may list the site. */
    SITE_LISTED?: string;
  }
}
