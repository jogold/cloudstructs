import { handler } from '../../src/email-receiver/allowlist.lambda';

const sesEvent: AWSLambda.SESEvent = {
  Records: [
    {
      eventSource: 'ses',
      eventVersion: '1.0',
      ses: {
        mail: {
          commonHeaders: {
            date: 'date',
            messageId: 'id',
            returnPath: 'path',
          },
          destination: ['a', 'b'],
          headers: [],
          headersTruncated: false,
          messageId: 'id',
          source: 'info@help.com',
          timestamp: 'timestamp',
        },
        receipt: {
          action: {
            type: 'Lambda',
            functionArn: 'arn',
            invocationType: 'RequestResponse',
          },
          timestamp: 'timestamp',
          dkimVerdict: {
            status: 'PASS',
          },
          dmarcVerdict: {
            status: 'PASS',
          },
          processingTimeMillis: 123,
          recipients: [
            'hello@abc.com',
          ],
          spamVerdict: {
            status: 'PASS',
          },
          spfVerdict: {
            status: 'PASS',
          },
          virusVerdict: {
            status: 'PASS',
          },
          dmarcPolicy: 'none',
        },
      },
    },
  ],
};

function withFrom(
  from: string,
  dmarcDomain: string,
  receipt: Partial<AWSLambda.SESReceipt> = {},
): AWSLambda.SESEvent {
  const record = sesEvent.Records[0];
  return {
    Records: [{
      ...record,
      ses: {
        mail: {
          ...record.ses.mail,
          headers: [
            {
              name: 'Authentication-Results',
              value: `amazonses.com; spf=pass; dkim=pass header.i=@${dmarcDomain}; dmarc=pass header.from=${dmarcDomain};`,
            },
            { name: 'From', value: from },
          ],
          commonHeaders: { ...record.ses.mail.commonHeaders, from: [from] },
        },
        receipt: { ...record.ses.receipt, ...receipt },
      },
    }],
  };
}

test('stops messages whose From does not match the allowlist', async () => {
  process.env.FROM_ALLOWLIST = '@constructs.com$';

  const response = await handler(withFrom('Info <info@help.com>', 'help.com'));

  expect(response).toEqual({ disposition: 'STOP_RULE' });
});

test('processes messages whose From matches the allowlist', async () => {
  process.env.FROM_ALLOWLIST = '@constructs.com$';

  const response = await handler(withFrom('"Hello" <hello@constructs.com>', 'constructs.com'));

  expect(response).toEqual({ disposition: 'CONTINUE' });
});

test('stops messages whose From is not in the domain that passed DMARC', async () => {
  process.env.FROM_ALLOWLIST = '@constructs.com$';

  const response = await handler(withFrom('me@evil.com <hello@constructs.com>', 'evil.com'));

  expect(response).toEqual({ disposition: 'STOP_RULE' });
});

test('stops messages that do not pass DMARC', async () => {
  process.env.FROM_ALLOWLIST = '@constructs.com$';

  const response = await handler(withFrom('hello@constructs.com', 'constructs.com', { dmarcVerdict: { status: 'GRAY' } }));

  expect(response).toEqual({ disposition: 'STOP_RULE' });
});

test('stops messages when FROM_ALLOWLIST is not defined', async () => {
  delete process.env.FROM_ALLOWLIST;

  const response = await handler(sesEvent);

  expect(response).toEqual({ disposition: 'STOP_RULE' });
});
