import React, { useEffect, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog';

const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SENSITIVE_FIELD = /password|passcode|secret|token|api.?key|credential|authorization/i;
const PHONE_FIELD = /phone|mobile|telephone|whats\s*app/i;
const EMAIL_FIELD = /e-?mail/i;
const PHONE_PATTERN = /^\+?[0-9\s().-]+$/;

function isSensitive(element) {
  const identity = [element.name, element.id, element.autocomplete, element.getAttribute('aria-label'), fieldDescription(element)].join(' ');
  return element.type === 'password' || element.type === 'file' ||
    (element.type === 'hidden' && !element.hasAttribute('data-draft-include')) ||
    element.hasAttribute('data-draft-skip') || SENSITIVE_FIELD.test(identity);
}

function fieldIdentity(element, index) {
  const base = element.name || element.id || element.dataset.draftField ||
    element.getAttribute('aria-label') || element.placeholder ||
    fieldDescription(element).replace(/\s+/g, ' ').trim() || element.type || 'field';
  if (element.type === 'radio' && element.name) return `radio-group:${element.name}`;

  const peers = element.form ? formFields(element.form).filter((field) => {
    const peerBase = field.name || field.id || field.dataset.draftField ||
      field.getAttribute('aria-label') || field.placeholder ||
      fieldDescription(field).replace(/\s+/g, ' ').trim() || field.type || 'field';
    return peerBase === base;
  }) : [];
  const occurrence = peers.length ? peers.indexOf(element) : index;
  return `${base}#${Math.max(occurrence, 0)}`;
}

function formFields(form) {
  return Array.from(form.elements || []).filter((element) =>
    element instanceof HTMLElement &&
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(element.tagName) &&
    !['submit', 'button', 'reset', 'image'].includes(element.type) &&
    !isSensitive(element)
  );
}

function snapshot(form) {
  const result = {};
  formFields(form).forEach((element, index) => {
    const key = fieldIdentity(element, index);
    if (element.type === 'checkbox') result[key] = { checked: element.checked };
    else if (element.type === 'radio') {
      if (element.checked) result[key] = { value: element.value };
    } else if (element instanceof HTMLSelectElement && element.multiple) {
      result[key] = { values: Array.from(element.selectedOptions, (option) => option.value) };
    } else result[key] = { value: element.value };
  });
  return result;
}

function formStorageKey(form, userKey) {
  if (!form.dataset.draftKey) {
    const modal = form.closest('[role="dialog"], [aria-modal="true"], .fixed.inset-0');
    const title = modal?.querySelector('h1, h2, h3, h4')?.textContent?.trim() || '';
    const fields = formFields(form).map((field, index) => fieldIdentity(field, index)).join('|');
    const submit = form.querySelector('button[type="submit"], input[type="submit"]')?.textContent?.trim() || '';
    const identity = [title, submit, fields].filter(Boolean).join('::') || `form-${Array.from(document.forms).indexOf(form)}`;
    form.dataset.draftKey = identity.toLowerCase().replace(/[^a-z0-9|:_-]+/g, '-').slice(0, 180);
  }
  return `abc_form_draft_v1:${userKey}:${form.dataset.draftKey}`;
}

function writeDraft(form, userKey) {
  if (!form?.isConnected) return;
  const values = snapshot(form);
  if (!Object.keys(values).length) return;
  try {
    localStorage.setItem(formStorageKey(form, userKey), JSON.stringify({
      updatedAt: Date.now(),
      values,
    }));
  } catch { /* Browser storage can be disabled or full. */ }
}

function setControlValue(element, saved) {
  if (element.type === 'checkbox') {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')?.set;
    setter?.call(element, Boolean(saved.checked));
  } else if (element.type === 'radio') {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')?.set;
    setter?.call(element, Boolean(saved.checked || element.value === saved.value));
  } else if (element instanceof HTMLSelectElement && element.multiple) {
    const selected = new Set(saved.values || []);
    Array.from(element.options).forEach((option) => { option.selected = selected.has(option.value); });
  } else {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, saved.value ?? '');
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

function restoreDraft(form, userKey) {
  if (form.dataset.draftReady === 'true') return;
  form.dataset.draftReady = 'true';
  try {
    const raw = localStorage.getItem(formStorageKey(form, userKey));
    if (raw) {
      const draft = JSON.parse(raw);
      if (!draft?.updatedAt || Date.now() - draft.updatedAt > DRAFT_TTL_MS) {
        localStorage.removeItem(formStorageKey(form, userKey));
      } else {
        const fields = formFields(form);
        fields.forEach((element, index) => {
          const saved = draft.values?.[fieldIdentity(element, index)];
          if (saved) setControlValue(element, saved);
        });
      }
    }
  } catch { /* Ignore a malformed draft and keep the form usable. */ }
}

function fieldDescription(element) {
  const associatedLabel = element.id
    ? Array.from(document.querySelectorAll('label[for]')).find((label) => label.htmlFor === element.id)
    : null;
  const label = associatedLabel || element.closest('label') || element.parentElement?.querySelector('label') || element.previousElementSibling;
  return [element.name, element.id, element.placeholder, element.getAttribute('aria-label'), label?.textContent].join(' ');
}

function isPhoneField(element) {
  if (!(element instanceof HTMLInputElement)) return false;
  return element.type === 'tel' || PHONE_FIELD.test(fieldDescription(element));
}

function configureFieldValidation(element) {
  if (!(element instanceof HTMLInputElement)) return;
  const description = fieldDescription(element);
  if (element.type === 'text' && EMAIL_FIELD.test(description)) element.type = 'email';
  if (isPhoneField(element)) {
    if (element.type === 'text') element.type = 'tel';
    element.inputMode = 'tel';
    element.title = 'Enter a valid phone number with 7 to 15 digits.';
    const digits = (element.value || '').replace(/\D/g, '');
    const valid = !element.value.trim() || (PHONE_PATTERN.test(element.value.trim()) && digits.length >= 7 && digits.length <= 15);
    element.setCustomValidity(valid ? '' : 'Enter a valid phone number with 7 to 15 digits.');
  }
}

function isDirty(form, baselines) {
  const baseline = baselines.get(form);
  return baseline != null && JSON.stringify(snapshot(form)) !== JSON.stringify(baseline);
}

function findModalForm(target) {
  if (!(target instanceof Element)) return null;
  const modal = target.closest('[role="dialog"], [aria-modal="true"], .fixed.inset-0');
  return modal?.querySelector('form') || null;
}

function isExitAction(target, form = target instanceof Element ? target.closest('form') : null) {
  if (!(target instanceof Element)) return false;
  const button = target.closest('button, [role="button"], a');
  if (!button) return false;
  const label = [button.textContent, button.getAttribute('aria-label'), button.title, button.dataset.modalClose].join(' ');
  const hasCloseGlyph = !button.textContent.trim() && Boolean(button.querySelector('svg.lucide-x, svg.lucide-x-circle, svg.lucide-circle-x'));
  if (/\b(close|discard|back)\b|×|✕|\bexit\b/i.test(label) || button.hasAttribute('data-modal-close') || hasCloseGlyph) return true;
  if (!/\bcancel\b/i.test(label) || !form) return false;
  const buttonModal = button.closest('[role="dialog"], [aria-modal="true"], .fixed.inset-0');
  const formModal = form.closest('[role="dialog"], [aria-modal="true"], .fixed.inset-0');
  const footerLike = Boolean(button.closest('footer')) || /justify-end|border-t/.test(String(button.parentElement?.className || ''));
  return buttonModal === formModal && footerLike;
}

export default function FormDraftProtection({ currentUser, enabled = true }) {
  const [pending, setPending] = useState(null);
  const actionRef = useRef(null);

  useEffect(() => {
    if (!currentUser || !enabled) {
      setPending(null);
      actionRef.current = null;
      return undefined;
    }
    const userKey = String(currentUser.id || currentUser.email || currentUser.username || 'user').toLowerCase();
    const baselines = new WeakMap();
    const submitted = new WeakMap();
    let bypassClickTarget = null;
    let confirmedAppClose = false;

    const prepareForm = (form) => {
      restoreDraft(form, userKey);
      formFields(form).forEach(configureFieldValidation);
      const currentValues = snapshot(form);
      const baseline = baselines.get(form);
      baselines.set(form, baseline ? { ...currentValues, ...baseline } : currentValues);
    };
    const prepareAll = (root = document) => {
      root.querySelectorAll?.('form').forEach(prepareForm);
      if (root instanceof HTMLFormElement) prepareForm(root);
    };
    prepareAll();

    const onFieldChange = (event) => {
      const element = event.target;
      if (!(element instanceof HTMLElement)) return;
      configureFieldValidation(element);
      const form = element.closest('form');
      if (form) writeDraft(form, userKey);
    };

    const onSubmit = (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const invalidPhone = formFields(form).find((field) => {
        if (!isPhoneField(field) || !field.value.trim()) return false;
        const digits = field.value.replace(/\D/g, '');
        return !PHONE_PATTERN.test(field.value.trim()) || digits.length < 7 || digits.length > 15;
      });
      if (invalidPhone) {
        configureFieldValidation(invalidPhone);
        event.preventDefault();
        event.stopImmediatePropagation();
        invalidPhone.reportValidity();
        invalidPhone.focus();
        return;
      }
      writeDraft(form, userKey);
      submitted.set(form, true);
      window.setTimeout(() => {
        if (!form.isConnected) clearFormDraft(form, userKey);
        else if (formFields(form).every((field) => !field.value && !field.checked)) clearFormDraft(form, userKey);
      }, 1800);
    };

    const onClick = (event) => {
      if (bypassClickTarget === event.target || (bypassClickTarget && bypassClickTarget.contains?.(event.target))) {
        bypassClickTarget = null;
        return;
      }
      const dirtyForms = Array.from(document.forms).filter((form) => isDirty(form, baselines));
      if (!dirtyForms.length) return;
      const clickedElement = event.target instanceof Element ? event.target : null;
      if (!clickedElement) return;
      const target = clickedElement.closest('button, [role="button"], a') || clickedElement;
      const inForm = dirtyForms.find((form) => form.contains(clickedElement));
      const backdropExit = clickedElement.matches('.fixed.inset-0') && clickedElement.querySelector('form');
      const modalForm = findModalForm(clickedElement);
      const exitForm = inForm && isExitAction(clickedElement, inForm)
        ? inForm
        : modalForm && isExitAction(clickedElement, modalForm)
          ? modalForm
          : backdropExit ? modalForm : null;
      const clickedOutside = !inForm && !clickedElement.closest('[role="dialog"], [aria-modal="true"], .fixed.inset-0') && dirtyForms[0];
      const guardedForm = (exitForm && isDirty(exitForm, baselines)) || clickedOutside;
      if (!guardedForm) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      writeDraft(guardedForm, userKey);
      const replay = () => {
        if (target.isConnected) {
          bypassClickTarget = target;
          target.click();
          bypassClickTarget = null;
        }
      };
      actionRef.current = replay;
      setPending({ title: 'Save a draft before leaving?', message: 'Save your current changes as a draft on this device and leave the form? You can restore them when you reopen it.' });
    };

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      const dirtyForm = Array.from(document.forms).find((form) => isDirty(form, baselines));
      if (!dirtyForm) return;
      const modal = dirtyForm.closest('[role="dialog"], [aria-modal="true"], .fixed.inset-0');
      if (!modal) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      writeDraft(dirtyForm, userKey);
      actionRef.current = () => {
        const closeButton = modal.querySelector('[data-modal-close], button[aria-label*="close" i], button[title*="close" i]');
        closeButton?.click();
      };
      setPending({ title: 'Save a draft before leaving?', message: 'Save your current changes as a draft on this device and close the form? You can restore them later.' });
    };

    const onMobileBack = (event) => {
      if (event.detail?.draftBypass) return;
      const dirtyForm = Array.from(document.forms).find((form) => isDirty(form, baselines));
      if (!dirtyForm) return;
      event.preventDefault();
      writeDraft(dirtyForm, userKey);
      actionRef.current = () => window.dispatchEvent(new CustomEvent('abc_mobile_back', { cancelable: true, detail: { draftBypass: true } }));
      setPending({ title: 'Save a draft before leaving?', message: 'Save your current changes as a draft on this device and go back? You can restore them when you return.' });
    };

    const onAppClose = (event) => {
      if (event.detail?.draftBypass) return;
      const dirtyForms = Array.from(document.forms).filter((form) => isDirty(form, baselines));
      if (!dirtyForms.length) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dirtyForms.forEach((form) => writeDraft(form, userKey));
      actionRef.current = () => {
        confirmedAppClose = true;
        window.dispatchEvent(new CustomEvent('abc_app_close', { cancelable: true, detail: { draftBypass: true } }));
      };
      setPending({ title: 'Save drafts before closing?', message: 'Save your current form changes as drafts on this device and close the application? You can restore them when you reopen it.' });
    };

    const onBeforeUnload = (event) => {
      const dirty = Array.from(document.forms).filter((form) => isDirty(form, baselines));
      if (!dirty.length) return;
      dirty.forEach((form) => writeDraft(form, userKey));
      if (confirmedAppClose) return;
      event.preventDefault();
      event.returnValue = '';
    };

    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node instanceof Element) {
            prepareAll(node);
            const containingForm = node.closest('form');
            if (containingForm) prepareForm(containingForm);
          }
        });
        record.removedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          const removedForms = [];
          if (node instanceof HTMLFormElement) removedForms.push(node);
          removedForms.push(...node.querySelectorAll('form'));
          removedForms.forEach((form) => {
            if (submitted.has(form)) clearFormDraft(form, userKey);
          });
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('input', onFieldChange, true);
    document.addEventListener('change', onFieldChange, true);
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('abc_mobile_back', onMobileBack, true);
    window.addEventListener('abc_app_close', onAppClose, true);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      observer.disconnect();
      document.removeEventListener('input', onFieldChange, true);
      document.removeEventListener('change', onFieldChange, true);
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('abc_mobile_back', onMobileBack, true);
      window.removeEventListener('abc_app_close', onAppClose, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [currentUser, enabled]);

  const settle = (leave) => {
    const action = actionRef.current;
    actionRef.current = null;
    setPending(null);
    if (leave) action?.();
  };

  return (
    <ConfirmDialog
      isOpen={Boolean(pending)}
      title={pending?.title || 'Save a draft before leaving?'}
      message={pending?.message || ''}
      confirmText="Save Draft"
      cancelText="Cancel"
      icon="alert"
      variant="warning"
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );
}

function clearFormDraft(form, userKey) {
  try { localStorage.removeItem(formStorageKey(form, userKey)); } catch { /* ignore */ }
}
