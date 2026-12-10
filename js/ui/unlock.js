import { decryptTags } from '../tags.js';

export function createUnlockScreen({ store, onDone }) {
  const $ = (sel) => document.querySelector(sel);
  const input = $('#tagPassword');
  const msg = $('#unlockMsg');
  const btn = $('#unlockBtn');

  async function unlock() {
    msg.textContent = '解锁中…';
    btn.disabled = true;
    try {
      const res = await fetch('artist_tags.enc', { cache: 'no-store' });
      if (!res.ok) throw new Error('还没有风格文件');
      await store.setKv('tags', await decryptTags(await res.json(), input.value));
      input.value = '';
      msg.textContent = '';
      onDone('风格已解锁');
    } catch (e) {
      msg.textContent = e.name === 'WrongPassword' ? '密码不对' : e.message;
    } finally {
      btn.disabled = false;
    }
  }

  btn.addEventListener('click', unlock);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') unlock(); });
  $('#unlockSkip').addEventListener('click', () => onDone());

  return { onShow: () => { msg.textContent = ''; } };
}
