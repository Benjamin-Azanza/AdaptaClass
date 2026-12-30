import { ConfigService } from '@nestjs/config';
import { PusherService } from './pusher.service';

const config = new ConfigService({
  PUSHER_APP_ID: '1',
  PUSHER_KEY: 'fake-key',
  PUSHER_SECRET: 'fake-secret',
  PUSHER_CLUSTER: 'mt1',
});

describe('PusherService.authorizeChannel', () => {
  // HMAC-SHA256 of "socket_id:channel" with the secret, computed with openssl.
  it('signs a private channel subscription', () => {
    expect(
      new PusherService(config).authorizeChannel('1234.1234', 'private-foobar'),
    ).toEqual({
      auth: 'fake-key:20b8faa3d7bf7a5d28e78d54156a25c7f169e42ee1eef5d65dec92b8292f3efa', // gitleaks:allow (signature of a fake secret)
    });
  });
});
