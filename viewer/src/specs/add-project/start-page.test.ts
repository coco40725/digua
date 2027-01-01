import { describe, expect, it } from 'vitest';
import { parseUntrustedRepository } from '../../start/start-page';

describe('功能：加入專案', () => {
  describe('規則：git 不信任的 repo 要按下「信任並加入」才會加進來', () => {
    it('伺服器回的是其他錯誤，不會當成信任問題', () => {
      expect(parseUntrustedRepository('{"message":"x"}')).toBeNull();
    });
  });
});
