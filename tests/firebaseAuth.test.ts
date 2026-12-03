import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatFirebaseAuthError, getAuthEnvironmentInfo } from '../src/firebase.js';

describe('Firebase Auth Multi-Environment Diagnostics & Error Handling', () => {
  it('identifies Google AI Studio, GitHub Pages, Vercel, and Localhost origins accurately', () => {
    const aiStudio = getAuthEnvironmentInfo(
      'ais-dev-o5b7brhaq7dv7xmkl4w5ug-904010591384.asia-southeast1.run.app'
    );
    assert.equal(aiStudio.environmentLabel, 'Google AI Studio');
    assert.equal(aiStudio.projectId, 'model-hook-zlcf1');
    assert.equal(aiStudio.authDomain, 'model-hook-zlcf1.firebaseapp.com');

    const ghPages = getAuthEnvironmentInfo('tanujsekhar18.github.io');
    assert.equal(ghPages.environmentLabel, 'GitHub Pages');

    const vercel = getAuthEnvironmentInfo('edumate-ai.vercel.app');
    assert.equal(vercel.environmentLabel, 'Vercel');

    const local = getAuthEnvironmentInfo('localhost');
    assert.equal(local.environmentLabel, 'Localhost');
  });

  it('formats auth/unauthorized-domain with the exact hostname and Firebase Console guidance', () => {
    const err = Object.assign(new Error('Firebase: Error (auth/unauthorized-domain).'), {
      code: 'auth/unauthorized-domain',
    });
    const msg = formatFirebaseAuthError(
      err,
      'ais-dev-o5b7brhaq7dv7xmkl4w5ug-904010591384.asia-southeast1.run.app'
    );
    assert.ok(msg.includes('Google AI Studio'));
    assert.ok(msg.includes('ais-dev-o5b7brhaq7dv7xmkl4w5ug-904010591384.asia-southeast1.run.app'));
    assert.ok(msg.includes('Authorized domains'));
    assert.ok(msg.includes('model-hook-zlcf1'));
  });

  it('produces friendly error messages for popup-closed, popup-blocked, network, and storage errors', () => {
    assert.ok(
      formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' }).includes('Sign-in popup was closed')
    );
    assert.ok(
      formatFirebaseAuthError({ code: 'auth/popup-blocked' }, 'edumate.vercel.app').includes(
        'Allow popups'
      )
    );
    assert.ok(
      formatFirebaseAuthError({ code: 'auth/network-request-failed' }).includes('Network error')
    );
    assert.ok(
      formatFirebaseAuthError({ code: 'auth/web-storage-unsupported' }).includes('storage')
    );
  });
});
