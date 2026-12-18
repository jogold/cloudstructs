import { handler } from '../../src/email-receiver/whitelist.lambda';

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

function withMail(
  mail: Partial<AWSLambda.SESMail>,
  receipt: Partial<AWSLambda.SESReceipt> = {},
): AWSLambda.SESEvent {
  const record = sesEvent.Records[0];
  return {
    Records: [{
      ...record,
      ses: {
        mail: { ...record.ses.mail, ...mail },
        receipt: { ...record.ses.receipt, ...receipt },
      },
    }],
  };
}

test('stops messages whose From does not satisfy the whitelist', async () => {
  process.env.SOURCE_WHITELIST = '@constructs.com$';

  const response = await handler(withMail({
    source: 'hello@constructs.com',
    commonHeaders: { ...sesEvent.Records[0].ses.mail.commonHeaders, from: ['Info <info@help.com>'] },
  }));

  expect(response).toEqual({ disposition: 'STOP_RULE' });
});

test('processes messages whose From satisfies the whitelist', async () => {
  process.env.SOURCE_WHITELIST = '@constructs.com$';

  const response = await handler(withMail({
    commonHeaders: { ...sesEvent.Records[0].ses.mail.commonHeaders, from: ['"Hello" <hello@constructs.com>'] },
  }));

  expect(response).toEqual({ disposition: 'CONTINUE' });
});

test('stops messages that do not pass DMARC', async () => {
  process.env.SOURCE_WHITELIST = '@constructs.com$';

  const response = await handler(withMail(
    { commonHeaders: { ...sesEvent.Records[0].ses.mail.commonHeaders, from: ['hello@constructs.com'] } },
    { dmarcVerdict: { status: 'GRAY' } },
  ));

  expect(response).toEqual({ disposition: 'STOP_RULE' });
});

test('stops messages when SOURCE_WHITELIST is not defined', async () => {
  delete process.env.SOURCE_WHITELIST;

  const response = await handler(sesEvent);

  expect(response).toEqual({ disposition: 'STOP_RULE' });
});
