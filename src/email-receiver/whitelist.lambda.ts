/* eslint-disable no-console */
export async function handler(event: AWSLambda.SESEvent): Promise<{ disposition: string }> {
  console.log('Event: %j', event);

  const { mail, receipt } = event.Records[0].ses;

  if (!process.env.SOURCE_WHITELIST) {
    console.log('Missing SOURCE_WHITELIST');
    return { disposition: 'STOP_RULE' };
  }

  // The envelope sender (`mail.source`) can be set to anything by the sending
  // server. Only a DMARC pass proves that the domain of the From header is
  // genuine, so the whitelist is matched against the From header.
  if (receipt.dmarcVerdict.status !== 'PASS') {
    console.log(`DMARC verdict is ${receipt.dmarcVerdict.status}`);
    return { disposition: 'STOP_RULE' };
  }

  const fromAddresses = (mail.commonHeaders.from ?? []).map(extractAddress);
  const whitelist = new RegExp(process.env.SOURCE_WHITELIST);
  if (fromAddresses.length === 0 || !fromAddresses.every((address) => whitelist.test(address))) {
    console.log(`From ${fromAddresses.join(', ')} does not match /${process.env.SOURCE_WHITELIST}/`);
    return { disposition: 'STOP_RULE' };
  }

  return { disposition: 'CONTINUE' };
}

// SES gives From as `Display Name <address>` or as a bare address.
function extractAddress(from: string): string {
  return /<([^<>]+)>\s*$/.exec(from)?.[1] ?? from.trim();
}
