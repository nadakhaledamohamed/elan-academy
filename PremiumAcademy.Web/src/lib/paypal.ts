/**
 * Loads PayPal's own checkout script, which draws the PayPal buttons and its card form.
 * Card details are typed into PayPal's frame and never reach this site or its server.
 * The client ID is public by design; the secret stays on the server.
 */
export type PayPalButtons = { render: (target: HTMLElement) => Promise<void>; close?: () => Promise<void> };
export type PayPalNamespace = {
  Buttons: (options: {
    style?: Record<string, string | number | boolean>;
    createOrder: () => Promise<string>;
    onApprove: (data: { orderID: string }) => Promise<void>;
    onCancel?: () => void;
    onError?: (error: unknown) => void;
  }) => PayPalButtons;
};

declare global {
  interface Window {
    paypal?: PayPalNamespace;
  }
}

let loading: Promise<PayPalNamespace> | null = null;
let loadedFor = '';

export function loadPayPal(clientId: string): Promise<PayPalNamespace> {
  if (loading && loadedFor === clientId) return loading;
  loadedFor = clientId;
  loading = new Promise<PayPalNamespace>((resolve, reject) => {
    document.querySelectorAll('script[data-elan-paypal]').forEach((s) => s.remove());
    window.paypal = undefined;
    const script = document.createElement('script');
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=USD&intent=capture&components=buttons`;
    script.async = true;
    script.dataset.elanPaypal = 'true';
    script.onload = () => (window.paypal ? resolve(window.paypal) : reject(new Error('PayPal did not start')));
    script.onerror = () => reject(new Error('PayPal could not be loaded'));
    document.head.appendChild(script);
  }).catch((error) => {
    loading = null; // Let a retry load it again.
    throw error;
  });
  return loading;
}
