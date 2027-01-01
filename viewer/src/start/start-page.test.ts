import { describe, expect, it } from 'vitest';
import { parseMergeRequestLookup, parseUntrustedRepository } from './start-page';

const lookup = parseMergeRequestLookup(
  JSON.stringify({
    repository: '/home/me/api',
    name: 'api',
    number: 7,
    title: '!7',
    base: null,
    base_note: '這台電腦沒有裝 glab',
    remote_ref: 'refs/merge-requests/7/head',
    head: 'refs/digua/merge-requests/7/head',
  }),
);

describe('不是規則：格式契約', () => {
  it('伺服器回的 repo 根目錄和原因都留著', () => {
    const body = JSON.stringify({ untrusted_repository: '/mnt/d/shop', message: '擁有者不是你' });

    expect(parseUntrustedRepository(body)).toEqual({ path: '/mnt/d/shop', message: '擁有者不是你' });
  });

  it('伺服器回的欄位換成畫面用的名字，沒查到的 base 是 null', () => {
    expect(lookup.base).toBeNull();
    expect(lookup.baseNote).toBe('這台電腦沒有裝 glab');
    expect(lookup.remoteRef).toBe('refs/merge-requests/7/head');
  });
});
