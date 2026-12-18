/* eslint-disable no-console */
export async function handler(event: AWSLambda.SESEvent): Promise<{ disposition: string }> {
  console.log('Event: %j', event);

  const { mail, receipt } = event.Records[0].ses;

  if (!process.env.FROM_ALLOWLIST) {
    console.log('Missing FROM_ALLOWLIST');
    return { disposition: 'STOP_RULE' };
  }

  // The envelope sender (`mail.source`) can be set to anything by the sending
  // server. Only a DMARC pass proves that the domain of the From header is
  // genuine, so the allowlist is matched against the From header.
  if (receipt.dmarcVerdict.status !== 'PASS') {
    console.log(`DMARC verdict is ${receipt.dmarcVerdict.status}`);
    return { disposition: 'STOP_RULE' };
  }

  // A malformed From header can be read differently by the DMARC check of SES
  // and by `extractAddress`. Requiring every From address to be in the domain
  // that SES reports DMARC passed for removes that ambiguity.
  const dmarcDomain = sesDmarcDomain(mail);
  const fromAddresses = (mail.commonHeaders.from ?? []).map(extractAddress);
  if (!dmarcDomain || fromAddresses.some((address) => domainOf(address) !== dmarcDomain)) {
    console.log(`From ${fromAddresses.join(', ')} is not in the DMARC domain ${dmarcDomain}`);
    return { disposition: 'STOP_RULE' };
  }

  const allowlist = new RegExp(process.env.FROM_ALLOWLIST);
  if (fromAddresses.length === 0 || !fromAddresses.every((address) => allowlist.test(address))) {
    console.log(`From ${fromAddresses.join(', ')} does not match /${process.env.FROM_ALLOWLIST}/`);
    return { disposition: 'STOP_RULE' };
  }

  return { disposition: 'CONTINUE' };
}

// SES adds its headers above those of the message, so the first
// Authentication-Results header is the one written by SES, not one forged by
// the sender.
function sesDmarcDomain(mail: AWSLambda.SESMail): string | undefined {
  const header = mail.headers.find((h) => h.name.toLowerCase() === 'authentication-results');
  const from = /\bdmarc=pass header\.from=([^;\s]+)/i.exec(header?.value ?? '')?.[1];
  return from && domainOf(from);
}

// SES gives From as `Display Name <address>` or as a bare address.
function extractAddress(from: string): string {
  return /<([^<>]+)>\s*$/.exec(from)?.[1] ?? from.trim();
}

function domainOf(addressOrDomain: string): string {
  return addressOrDomain.slice(addressOrDomain.lastIndexOf('@') + 1).toLowerCase();
}
