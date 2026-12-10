import { translate } from '../i18n/translate';

export function describeSourceLink(url: string): string {
  const host = URL.canParse(url) ? new URL(url).hostname.toLowerCase() : '';

  if (host.includes('github')) {
    return translate('details.sourceLink.github');
  }

  return host.includes('gitlab') ? translate('details.sourceLink.gitlab') : translate('details.sourceLink.other');
}
