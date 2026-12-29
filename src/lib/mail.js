// The site's e-mail address opens a new mail wherever it is clicked:
// on a phone in the mail app, on a computer in Gmail's compose window.
import { useEffect } from 'react';

export function useMailLinks(address) {
  useEffect(() => {
    const open = (e) => {
      const link = e.target.closest?.('a[href^="mailto:"], a[href^="https://mail.google.com/mail/?view=cm"]');
      // the address written as plain text (not inside a link or button) works too
      const plain = !link && address && !e.target.closest?.('a, button, input, textarea, label, select')
        && [...(e.target.childNodes || [])].some((n) => n.nodeType === 3 && n.textContent.includes(address));
      if (!link && !plain) return;
      const url = new URL(link ? link.href : `mailto:${address}`);
      const gmail = url.protocol !== 'mailto:';
      const to = gmail ? url.searchParams.get('to') : decodeURIComponent(url.pathname);
      const subject = url.searchParams.get(gmail ? 'su' : 'subject') || '';
      e.preventDefault();
      if (window.matchMedia('(pointer: coarse)').matches) {
        window.location.href = `mailto:${to}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
      } else {
        window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}`, '_blank', 'noopener');
      }
    };
    document.addEventListener('click', open);
    return () => document.removeEventListener('click', open);
  }, [address]);
}
