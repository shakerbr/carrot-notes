function resetCustomDialogInput() {
  const inputWrap = document.getElementById('custom-dialog-input-wrap');
  const input = document.getElementById('custom-dialog-input');
  const okBtn = document.getElementById('custom-dialog-ok');
  if (inputWrap) inputWrap.classList.remove('show');
  if (input) {
    input.value = '';
    input.oninput = null;
    input.onkeydown = null;
  }
  if (okBtn) {
    okBtn.className = 'btn-dialog-primary';
    okBtn.textContent = 'OK';
    okBtn.disabled = false;
  }
}

export function showCustomAlert(message, title = 'Alert') {
  return new Promise((resolve) => {
    const overlay = document.getElementById('custom-dialog-overlay');
    const titleEl = document.getElementById('custom-dialog-title');
    const msgEl = document.getElementById('custom-dialog-message');
    const okBtn = document.getElementById('custom-dialog-ok');
    const cancelBtn = document.getElementById('custom-dialog-cancel');

    resetCustomDialogInput();
    titleEl.innerText = title;
    msgEl.innerText = message;
    cancelBtn.style.display = 'none';
    overlay.style.display = 'flex';

    const onOk = () => {
      okBtn.removeEventListener('click', onOk);
      overlay.style.display = 'none';
      resetCustomDialogInput();
      resolve();
    };

    okBtn.addEventListener('click', onOk);
  });
}

export function showCustomConfirm(message, title = 'Confirm') {
  return new Promise((resolve) => {
    const overlay = document.getElementById('custom-dialog-overlay');
    const titleEl = document.getElementById('custom-dialog-title');
    const msgEl = document.getElementById('custom-dialog-message');
    const okBtn = document.getElementById('custom-dialog-ok');
    const cancelBtn = document.getElementById('custom-dialog-cancel');

    resetCustomDialogInput();
    titleEl.innerText = title;
    msgEl.innerText = message;
    cancelBtn.style.display = 'inline-block';
    overlay.style.display = 'flex';

    const onOk = () => {
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      overlay.style.display = 'none';
      resetCustomDialogInput();
      resolve(true);
    };

    const onCancel = () => {
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      overlay.style.display = 'none';
      resetCustomDialogInput();
      resolve(false);
    };

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
  });
}

export function showTypedConfirm(message, title, requiredWord) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('custom-dialog-overlay');
    const titleEl = document.getElementById('custom-dialog-title');
    const msgEl = document.getElementById('custom-dialog-message');
    const okBtn = document.getElementById('custom-dialog-ok');
    const cancelBtn = document.getElementById('custom-dialog-cancel');
    const inputWrap = document.getElementById('custom-dialog-input-wrap');
    const inputLabel = document.getElementById('custom-dialog-input-label');
    const input = document.getElementById('custom-dialog-input');

    resetCustomDialogInput();
    titleEl.innerText = title;
    msgEl.innerText = message;
    cancelBtn.style.display = 'inline-block';
    inputWrap.classList.add('show');
    inputLabel.textContent = `Type "${requiredWord}" to confirm`;
    input.value = '';
    okBtn.textContent = 'Confirm';
    okBtn.className = 'btn-dialog-danger';
    okBtn.disabled = true;
    overlay.style.display = 'flex';

    const cleanup = () => {
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      input.removeEventListener('input', checkInput);
      input.removeEventListener('keydown', onKeydown);
      overlay.style.display = 'none';
      resetCustomDialogInput();
    };

    const checkInput = () => {
      okBtn.disabled = input.value.trim() !== requiredWord;
    };

    const onKeydown = (e) => {
      if (e.key === 'Enter' && !okBtn.disabled) {
        e.preventDefault();
        onOk();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };

    const onOk = () => {
      if (input.value.trim() !== requiredWord) return;
      cleanup();
      resolve(true);
    };

    const onCancel = () => {
      cleanup();
      resolve(false);
    };

    input.addEventListener('input', checkInput);
    input.addEventListener('keydown', onKeydown);
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    setTimeout(() => input.focus(), 0);
  });
}

let customSelectDocListenerAttached = false;

export function initCustomSelects() {
  if (!customSelectDocListenerAttached) {
    customSelectDocListenerAttached = true;
    document.addEventListener('click', () => {
      document.querySelectorAll('.custom-select-options.show').forEach((el) => el.classList.remove('show'));
      document.querySelectorAll('.custom-select-container.active').forEach((el) => el.classList.remove('active'));
    });
  }

  const selects = document.querySelectorAll('.form-group select');
  selects.forEach((select) => {
    let container = select.nextElementSibling;
    if (!container || !container.classList.contains('custom-select-container')) {
      container = document.createElement('div');
      container.className = 'custom-select-container';
      select.parentNode.insertBefore(container, select.nextSibling);
    }

    container.innerHTML = '';

    const trigger = document.createElement('div');
    trigger.className = 'custom-select-trigger';

    const selectedOpt = select.options[select.selectedIndex];
    trigger.textContent = selectedOpt ? selectedOpt.textContent : '';
    if (selectedOpt && selectedOpt.disabled) {
      trigger.classList.add('is-placeholder');
    }

    const optionsList = document.createElement('div');
    optionsList.className = 'custom-select-options';

    Array.from(select.options).forEach((opt) => {
      const customOpt = document.createElement('div');
      customOpt.className = 'custom-select-option';
      if (opt.disabled) {
        customOpt.classList.add('disabled');
        customOpt.setAttribute('aria-disabled', 'true');
      }
      if (opt.value === select.value && !opt.disabled) {
        customOpt.classList.add('selected');
      }
      customOpt.textContent = opt.textContent;
      customOpt.setAttribute('data-value', opt.value);

      customOpt.addEventListener('click', (e) => {
        e.stopPropagation();
        if (select.disabled || opt.disabled) return;
        select.value = opt.value;
        trigger.textContent = opt.textContent;
        trigger.classList.remove('is-placeholder');
        optionsList.querySelectorAll('.custom-select-option').forEach((el) => {
          el.classList.toggle('selected', el === customOpt);
        });
        optionsList.classList.remove('show');
        container.classList.remove('active');
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });

      optionsList.appendChild(customOpt);
    });

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (select.disabled) return;

      const isShow = optionsList.classList.contains('show');

      document.querySelectorAll('.custom-select-options').forEach((el) => {
        if (el !== optionsList) el.classList.remove('show');
      });
      document.querySelectorAll('.custom-select-container').forEach((el) => {
        if (el !== container) el.classList.remove('active');
      });

      if (!isShow) {
        optionsList.classList.add('show');
        container.classList.add('active');
      } else {
        optionsList.classList.remove('show');
        container.classList.remove('active');
      }
    });

    container.appendChild(trigger);
    container.appendChild(optionsList);

    if (select.disabled) {
      container.classList.add('disabled');
    } else {
      container.classList.remove('disabled');
    }
  });
}
