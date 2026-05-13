/**
 * PGP/GPG minimal client-side helper.
 *
 * Uses OpenPGP.js loaded on-demand from a CDN. All key material is stored in
 * localStorage (per-user device). NOT a substitute for proper key management —
 * for serious use, pair with a hardware token or a dedicated keyring app.
 */
const PGP = {
  _loaded: null,

  async ensureLoaded() {
    if (window.openpgp) return window.openpgp;
    if (this._loaded) return this._loaded;
    this._loaded = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/openpgp@5.11.2/dist/openpgp.min.js';
      s.onload = () => resolve(window.openpgp);
      s.onerror = () => reject(new Error('OpenPGP.js konnte nicht geladen werden (offline?)'));
      document.head.appendChild(s);
    });
    return this._loaded;
  },

  hasKey() {
    return !!localStorage.getItem('neomail_pgp_priv');
  },

  getStored() {
    return {
      priv: localStorage.getItem('neomail_pgp_priv') || '',
      pub: localStorage.getItem('neomail_pgp_pub') || ''
    };
  },

  setStored({ priv, pub }) {
    if (priv) localStorage.setItem('neomail_pgp_priv', priv);
    if (pub) localStorage.setItem('neomail_pgp_pub', pub);
  },

  clear() {
    localStorage.removeItem('neomail_pgp_priv');
    localStorage.removeItem('neomail_pgp_pub');
  },

  async generateKey({ name, email, passphrase }) {
    const op = await this.ensureLoaded();
    const { privateKey, publicKey } = await op.generateKey({
      type: 'ecc', curve: 'curve25519',
      userIDs: [{ name, email }], passphrase
    });
    this.setStored({ priv: privateKey, pub: publicKey });
    return { priv: privateKey, pub: publicKey };
  },

  async encryptAndSign(plainText, recipientPubArmored, passphrase) {
    const op = await this.ensureLoaded();
    const pubKey = await op.readKey({ armoredKey: recipientPubArmored });
    const privKey = await op.decryptKey({
      privateKey: await op.readPrivateKey({ armoredKey: this.getStored().priv }),
      passphrase
    });
    return await op.encrypt({
      message: await op.createMessage({ text: plainText }),
      encryptionKeys: pubKey,
      signingKeys: privKey
    });
  },

  async decrypt(armored, passphrase) {
    const op = await this.ensureLoaded();
    const privKey = await op.decryptKey({
      privateKey: await op.readPrivateKey({ armoredKey: this.getStored().priv }),
      passphrase
    });
    const message = await op.readMessage({ armoredMessage: armored });
    const { data } = await op.decrypt({ message, decryptionKeys: privKey });
    return data;
  },

  // UI: open key management modal
  showManager() {
    const stored = this.getStored();
    const container = document.createElement('div');
    container.innerHTML = `
      <div class="pgp-manager">
        <div class="pgp-status">${this.hasKey() ? `${Icon('shield', { size: 14 })} Schlüssel hinterlegt` : `${Icon('shield', { size: 14 })} Kein Schlüssel`}</div>
        <details>
          <summary>Neuen Schlüssel generieren</summary>
          <div class="form-grid" style="margin-top:var(--space-3)">
            <label>Name<input type="text" name="kname" required></label>
            <label>E-Mail<input type="email" name="kemail" required></label>
            <label>Passphrase<input type="password" name="kpass" required></label>
            <button class="btn btn-primary" type="button" id="pgp-generate">${Icon('key', { size: 14 })} Erzeugen</button>
          </div>
        </details>
        <details>
          <summary>Öffentlichen Schlüssel</summary>
          <textarea readonly rows="8" style="width:100%;font-family:monospace;font-size:11px">${this.escAttr(stored.pub)}</textarea>
          <button class="btn btn-sm" type="button" id="pgp-copy">${Icon('copy', { size: 12 })} Kopieren</button>
        </details>
        <details>
          <summary>Privaten Schlüssel importieren</summary>
          <textarea name="import-priv" rows="6" style="width:100%;font-family:monospace;font-size:11px" placeholder="-----BEGIN PGP PRIVATE KEY BLOCK-----"></textarea>
          <textarea name="import-pub" rows="6" style="width:100%;font-family:monospace;font-size:11px;margin-top:8px" placeholder="-----BEGIN PGP PUBLIC KEY BLOCK-----"></textarea>
          <button class="btn btn-sm" type="button" id="pgp-import">Importieren</button>
        </details>
        <details>
          <summary style="color:var(--error)">Lokalen Schlüssel löschen</summary>
          <p style="font-size:var(--text-sm);color:var(--text-secondary)">Achtung: löscht den Schlüssel im Browser. Backup anfertigen!</p>
          <button class="btn btn-sm btn-danger" type="button" id="pgp-clear">${Icon('trash', { size: 12 })} Löschen</button>
        </details>
      </div>
    `;

    container.querySelector('#pgp-generate').onclick = async () => {
      const n = container.querySelector('input[name=kname]').value.trim();
      const e = container.querySelector('input[name=kemail]').value.trim();
      const p = container.querySelector('input[name=kpass]').value;
      if (!n || !e || !p) { Toast.warning('Felder fehlen'); return; }
      try { await this.generateKey({ name: n, email: e, passphrase: p }); Toast.success('Schlüssel erzeugt'); this.showManager(); }
      catch (err) { Toast.error(err.message); }
    };
    container.querySelector('#pgp-import').onclick = () => {
      const priv = container.querySelector('textarea[name="import-priv"]').value.trim();
      const pub = container.querySelector('textarea[name="import-pub"]').value.trim();
      if (!priv || !pub) { Toast.warning('Beide Schlüssel benötigt'); return; }
      this.setStored({ priv, pub });
      Toast.success('Schlüssel importiert');
    };
    container.querySelector('#pgp-copy').onclick = () => {
      const t = container.querySelector('textarea[readonly]');
      t.select(); document.execCommand('copy');
      Toast.success('Kopiert');
    };
    container.querySelector('#pgp-clear').onclick = () => {
      this.clear(); Toast.success('Schlüssel entfernt');
    };

    Modal.show({
      title: 'PGP-Schlüssel', content: container,
      hideCancel: true, confirmText: 'Schließen', onConfirm: () => {}
    });
  },

  escAttr(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
};
