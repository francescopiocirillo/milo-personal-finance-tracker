const randomBytes = () => crypto.getRandomValues(new Uint8Array(32));
const digest = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const encoded = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export async function registerPasskey() {
  const credential = await navigator.credentials.create({ publicKey: {
    challenge: randomBytes(),
    rp: { name: 'Milo', id: location.hostname },
    user: { id: randomBytes(), name: 'Milo app lock', displayName: 'Milo app lock' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'required' },
    attestation: 'none'
  } });
  const publicKey = credential.response.getPublicKey?.();
  if (!publicKey || credential.response.getPublicKeyAlgorithm() !== -7) throw new Error('Unsupported passkey.');
  return { id: credential.rawId, publicKey };
}

// WebAuthn returns DER-encoded ECDSA integers. Web Crypto expects two fixed-width fields.
function rawSignature(signature) {
  const bytes = new Uint8Array(signature);
  const raw = new Uint8Array(64);
  if (bytes[0] !== 0x30 || bytes[1] !== bytes.length - 2) throw new Error('Invalid signature.');
  let position = 2;
  for (const end of [32, 64]) {
    if (bytes[position++] !== 2) throw new Error('Invalid integer.');
    const length = bytes[position++];
    let part = bytes.subarray(position, position + length);
    position += length;
    if (part[0] === 0) part = part.subarray(1);
    if (!part.length || part.length > 32) throw new Error('Invalid length.');
    raw.set(part, end - part.length);
  }
  if (position !== bytes.length) throw new Error('Invalid signature.');
  return raw;
}

export async function verifyPasskey(key) {
  const challenge = randomBytes();
  const rpId = location.hostname;
  const assertion = await navigator.credentials.get({ publicKey: {
    challenge, rpId, userVerification: 'required',
    allowCredentials: [{ type: 'public-key', id: key.id, transports: ['internal'] }]
  } });
  const { clientDataJSON, authenticatorData, signature } = assertion.response;
  const client = JSON.parse(new TextDecoder().decode(clientDataJSON));
  if (assertion.id !== encoded(new Uint8Array(key.id)) || client.type !== 'webauthn.get' ||
      client.challenge !== encoded(challenge) || client.origin !== location.origin || client.crossOrigin) return false;

  const auth = new Uint8Array(authenticatorData);
  const rpHash = await digest(new TextEncoder().encode(rpId));
  // Require both user presence and verification on this relying party.
  if (auth.length < 37 || (auth[32] & 5) !== 5 || !rpHash.every((byte, i) => auth[i] === byte)) return false;
  const signed = new Uint8Array(auth.length + 32);
  signed.set(auth);
  signed.set(await digest(clientDataJSON), auth.length);
  const publicKey = await crypto.subtle.importKey('spki', key.publicKey,
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, rawSignature(signature), signed);
}
