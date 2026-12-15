(() => {
  'use strict';
  const key = 'maderarte-security-notice-2026-09';
  if (document.getElementById('maderarte-security-notice')) return;

  const style = document.createElement('style');
  style.textContent = `
    html.maderarte-notice-open { overflow: hidden; }
    #maderarte-security-notice {
      position:fixed; inset:0; margin:auto; padding:0; border:0;
      width:min(480px, calc(100% - 24px)); max-width:none;
      max-height:calc(100vh - 24px); max-height:calc(100dvh - 24px);
      overflow:auto; overscroll-behavior:contain; background:#fff;
      color:#111; border-radius:8px; box-shadow:0 24px 80px #0005;
    }
    #maderarte-security-notice::backdrop { background:rgba(0,0,0,.54); }
    .maderarte-notice-bar {
      position:sticky; top:0; z-index:1; display:flex; align-items:center;
      justify-content:space-between; gap:12px; padding:4px 10px 4px 20px;
      background:#fff; border-bottom:1px solid #24232116;
      font:400 14px/1.4 var(--sans, sans-serif);
    }
    .maderarte-notice-close {
      flex:none; width:44px; height:44px; display:grid; place-items:center;
      padding:0; border:0; background:transparent; color:#111;
      border-radius:50%; cursor:pointer;
    }
    .maderarte-notice-close:hover { background:#2423210d; }
    .maderarte-notice-close:focus-visible,
    .maderarte-notice-actions a:focus-visible,
    .maderarte-notice-reopen:focus-visible { outline:2px solid #d94f0d; outline-offset:2px; }
    .maderarte-notice-transcript { padding:24px 28px 8px; font:400 16px/1.5 var(--sans, sans-serif); }
  #notice-title { font:550 clamp(1.85rem,6vw,2.25rem)/1.05 var(--display-sans,sans-serif); letter-spacing:-.035em; margin:0 0 18px; }
  .maderarte-notice-transcript p + p { margin-top:14px; }
  .maderarte-notice-official { display:block; width:fit-content; color:#111; font-weight:650; text-decoration:underline; text-decoration-color:#ff7819; text-underline-offset:4px; }
  .maderarte-notice-actions {
    display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between;
    gap:8px 14px; padding:12px 28px 24px;
    font:500 15px/1.4 var(--sans, sans-serif);
  }
  .maderarte-notice-actions a {display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:4px;color:#111}
  .maderarte-notice-actions button {background:#fff;color:#111;font:inherit;font-weight:550;height:46px;padding:0 20px;border:1px solid #ff7819;border-radius:13px;cursor:pointer}
  .maderarte-notice-reopen { font:inherit; color:inherit; text-decoration:underline; text-underline-offset:4px; padding:12px 0; background:transparent; border:0; cursor:pointer; }
    @media (max-width:420px) { .maderarte-notice-transcript {padding:20px 18px 0;font-size:15px} .maderarte-notice-actions { padding:16px 18px; gap:4px 12px; font-size:14px } }
  `;
  document.head.append(style);

  const dialog = document.createElement('dialog');
  dialog.id = 'maderarte-security-notice';
  dialog.setAttribute('aria-labelledby', 'notice-title');
  dialog.innerHTML = `
    <div class="maderarte-notice-bar">
      <span>Maderarte · Comunicado oficial</span>
      <button type="button" class="maderarte-notice-close" aria-label="Cerrar aviso" autofocus>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
      </button>
    </div>
    <div class="maderarte-notice-transcript">
      <h2 id="notice-title">Aviso de suplantación</h2>
      <p>Antes de pagar, verifica tu cotización en nuestro WhatsApp oficial.
        <a class="maderarte-notice-official" href="https://wa.me/573117476465?text=Hola%2C%20quiero%20verificar%20una%20cotizaci%C3%B3n%20con%20Maderarte." target="_blank" rel="noopener">+57 311 747 6465</a>
      </p>
      <p>Terceros están utilizando nuestro nombre y nuestra dirección sin autorización para estafar.</p>
      <p>El perfil Distribuidora MadeArte S.A.S, con el número +57 321 7613587, no tiene vínculo con Maderarte. <strong>No realices pagos a este contacto.</strong></p>
    </div>
    <div class="maderarte-notice-actions">
      <a href="/images/comunicado-suplantacion-2026-09.webp" target="_blank" rel="noopener">Ver comunicado</a>
      <button type="button">Continuar</button>
    </div>
  `;
  document.body.append(dialog);
  const closeButton = dialog.querySelector('button');
  let returnFocus = null;

  function openNotice() {
    if (dialog.open || typeof dialog.showModal !== 'function') return;
    returnFocus = document.activeElement;
    dialog.showModal();
    dialog.scrollTop = 0;
    document.documentElement.classList.add('maderarte-notice-open');
    closeButton.focus({ preventScroll:true });
  }
  function dismiss() {
    dialog.close();
    document.documentElement.classList.remove('maderarte-notice-open');
    try { sessionStorage.setItem(key, 'dismissed'); } catch { /* Storage may be disabled. */ }
    if (returnFocus instanceof HTMLElement && returnFocus !== document.body) returnFocus.focus({ preventScroll:true });
  }
  closeButton.addEventListener('click', dismiss);
  dialog.querySelector('.maderarte-notice-actions button').addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  // Escape must close only this notice, not an underlying product or image viewer.
  window.addEventListener('keydown', event => {
    if (dialog.open && event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      dismiss();
    }
  }, true);
  const reopen = document.createElement('button');
  reopen.type = 'button';
  reopen.className = 'maderarte-notice-reopen';
  reopen.textContent = 'Aviso de suplantación';
  reopen.addEventListener('click', openNotice);
  (document.querySelector('.footer-inner') || document.body).append(reopen);
  let dismissed = false;
  try { dismissed = sessionStorage.getItem(key) === 'dismissed'; } catch { /* Show the notice without storage. */ }
  if (!dismissed) openNotice();
})();
