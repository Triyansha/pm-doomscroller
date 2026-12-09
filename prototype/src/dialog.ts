import { useEffect, useRef, type RefObject } from 'react';

// Modal behaviour for every sheet and the company page (WCAG 2.1.2 no keyboard trap, 2.4.3 focus order):
// focus moves into the dialog, Tab and Shift+Tab cycle inside it, Esc asks it to close, and closing
// puts focus back on whatever opened it. Only the top-most open dialog answers keys, so a reader sheet
// over the company page closes first.
const stack: object[] = [];

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]'));
}

/** `escape` runs on Esc (usually the close handler); it may be a new function every render. */
export function useDialog(ref: RefObject<HTMLElement>, escape: () => void) {
  const latest = useRef(escape);
  latest.current = escape;
  useEffect(() => {
    const token = {};
    stack.push(token);
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== token) return;
      if (e.key === 'Escape') {
        latest.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const root = ref.current;
      if (!root) return;
      const items = focusables(root);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        e.preventDefault();
        root.focus();
        return;
      }
      const at = document.activeElement;
      if (!root.contains(at) || at === root) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && at === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = stack.indexOf(token);
      if (i >= 0) stack.splice(i, 1);
      if (opener && opener !== document.body && opener.isConnected) opener.focus();
    };
  }, [ref]);
}
