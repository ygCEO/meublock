// Runs in the page's own JavaScript world (MAIN) at document_start.
// Rejects passive FedCM requests — the API behind Google One Tap and other
// "sign in automatically" prompts — before the browser shows anything.
// Requests in "active" mode come from a real click on a sign-in button
// (the browser itself requires a user gesture for them), so they pass through.
(() => {
  if (!('credentials' in navigator) || !window.CredentialsContainer) return;

  const proto = CredentialsContainer.prototype;
  const originalGet = proto.get;

  proto.get = function get(options) {
    const identity = options && options.identity;
    if (identity) {
      const mode = identity.mode;
      const userClickedSignIn = mode === 'active' || mode === 'button';
      if (!userClickedSignIn) {
        document.dispatchEvent(new CustomEvent('meublock:blocked', { detail: 'fedcm' }));
        return Promise.reject(
          new DOMException('Automatic sign-in prompt blocked by MeuBlock.', 'NotAllowedError')
        );
      }
    }
    return originalGet.apply(this, arguments);
  };
})();
